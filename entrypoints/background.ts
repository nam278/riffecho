/**
 * Background service worker: thin chrome wiring around the pure router
 * (design spec §4, §4.2, §6.1).
 *
 * It owns no durable state and no timers/keepalive. `lib/background-router`
 * re-resolves the tab for every command and `lib/background-transcript` owns
 * the Android fallback request.
 *
 * Event path: the content script broadcasts `LoopEvent`/`VIDEO_CHANGED` with
 * `chrome.runtime.sendMessage` and the side panel listens directly. Only
 * messages that actually match a `LoopEvent` shape and carry `sender.tab` are
 * skipped here; commands or unknown tab messages still route, so nothing is
 * silently dropped.
 */

import { fetchAndroidTranscript } from '../lib/background-transcript';
import {
  isContentEvent,
  isMicPermissionMessage,
  readTranscriptResult,
  routeMessage,
  type RouterPorts,
} from '../lib/background-router';
import {
  clampInPagePanelWidth,
  isInPagePanelSettingsRequest,
  isInPagePanelWidthRequest,
  pickInPagePanelSettings,
  sameInPagePanelSettings,
  type InPagePanelSettings,
  type InPagePanelSettingsMessage,
} from '../lib/in-page-panel';
import {
  LookupError,
  LookupGlossError,
  isLookupAiGlossRequest,
  isLookupDictionaryRequest,
  isLookupTtsRequest,
  lookupDictionary,
  type LookupAiGlossResponse,
  type LookupDictionaryResponse,
} from '../lib/lookup';
import {
  isLookupSettingsRequest,
  lookupAiSignature,
  pickPageLookupSettings,
  samePageLookupSettings,
  type LookupSettingsMessage,
  type PageLookupSettings,
} from '../lib/lookup-settings';
import type { Msg, RouteError } from '../lib/messages';
import {
  isLiveTranscribeTokenRequest,
  type LiveTranscribeTokenResponse,
} from '../lib/live-transcribe';
import {
  isPageSubtitleAiBatchRequest,
  isPageSubtitleAiRequest,
  isPageSubtitleSettingsRequest,
  isPageSubtitleTranscriptRequest,
  pickPageSubtitleSettings,
  samePageSubtitleSettings,
  type PageSubtitleSettings,
  type PageSubtitleSettingsMessage,
} from '../lib/page-subtitle';
import {
  isExternalSubtitleSavedClearRequest,
  isExternalSubtitleSavedDeleteRequest,
  isExternalSubtitleSavedLoadRequest,
  isExternalSubtitleSavedSaveRequest,
} from '../lib/external-subtitle-saved';
import {
  isClearExternalSubtitleKeyRequest,
  isExternalSubtitleAiCatalogRequest,
  isExternalSubtitleSettingsRequest,
  isSetExternalSubtitleAiRequest,
  isSetExternalSubtitleBottomPercentRequest,
  isSetExternalSubtitleEnabledRequest,
  isSetExternalSubtitleKeyRequest,
  isSetExternalSubtitleStyleRequest,
  pickExternalSubtitleAiSettings,
  pickExternalSubtitleSettings,
  sameExternalSubtitleSettings,
  type ExternalSubtitleAiCatalogResponse,
  type ExternalSubtitleSettings,
  type ExternalSubtitleSettingsMessage,
  type ExternalSubtitleUpdateResponse,
} from '../lib/external-subtitle-settings';
import {
  isExternalSubtitleAiBatchRequest,
  isExternalSubtitleAiRequest,
} from '../lib/external-subtitle-ai';
import {
  isExternalSubtitleDownloadRequest,
  isExternalSubtitleKeyStorageKey,
  isExternalSubtitleSearchRequest,
} from '../lib/external-subtitle-providers';
import {
  StorageValidationError,
  getRiffStorage,
  isAiKeyStorageKey,
} from '../lib/storage';
import {
  clearSentenceExplanationCache,
  isSentenceExplainRequest,
  type SentenceExplainResponse,
} from '../lib/sentence-explain';
import { invalidateAiTranslationCacheMemory } from '../features/translation/ai-translation-cache';
import {
  lookupGlossWithAi,
  translatePageSubtitleBatchWithAi,
  translatePageSubtitleWithAi,
} from './background/ai-translation';
import { aiCacheInvalidation } from './background/cache-invalidation';
import { mintLiveTranscribeToken } from './background/live-transcribe';
import { synthesizeLookupTts } from './background/lookup-tts';
import {
  loadBackgroundExternalSubtitleAiCatalog,
  probeBackgroundAiConfigured,
} from './background/ai-request-config';
import { resolveAiExternalSubtitleProvider } from '../lib/ai';
import { explainSentenceWithAi } from './background/sentence-explain';
import {
  createExternalSubtitleSavedHandlers,
  type ExternalSubtitleSavedHandlers,
} from './background/external-subtitle-saved';
import { createIndexedDbExternalSubtitleSavedStore } from './background/external-subtitle-saved-store';
import {
  createBackgroundExternalSubtitleAiHandlers,
  type ExternalSubtitleAiHandlers,
} from './background/external-subtitle-ai';
import {
  createBackgroundExternalSubtitleProviderHandlers,
  type ExternalSubtitleProviderHandlers,
} from './background/external-subtitle-providers';

let lastLookupSettings: PageLookupSettings | null = null;
let lastPageSubtitleSettings: PageSubtitleSettings | null = null;
let lastExternalSubtitleSettings: ExternalSubtitleSettings | null = null;
let lastInPagePanelSettings: InPagePanelSettings | null = null;
let settingsBroadcastChain: Promise<void> = Promise.resolve();
let externalSubtitleSavedHandlers: ExternalSubtitleSavedHandlers | null = null;
let externalSubtitleAiHandlers: ExternalSubtitleAiHandlers | null = null;
let externalSubtitleProviderHandlers: ExternalSubtitleProviderHandlers | null =
  null;

// Created lazily so importing the worker never touches IndexedDB until an
// external-subtitle message actually arrives.
function externalSubtitleSaved(): ExternalSubtitleSavedHandlers {
  externalSubtitleSavedHandlers ??= createExternalSubtitleSavedHandlers(
    createIndexedDbExternalSubtitleSavedStore(),
  );
  return externalSubtitleSavedHandlers;
}

// One worker-lifetime handler keeps the in-flight dedup map across messages.
function externalSubtitleAi(): ExternalSubtitleAiHandlers {
  externalSubtitleAiHandlers ??= createBackgroundExternalSubtitleAiHandlers();
  return externalSubtitleAiHandlers;
}

function externalSubtitleProviders(): ExternalSubtitleProviderHandlers {
  externalSubtitleProviderHandlers ??=
    createBackgroundExternalSubtitleProviderHandlers();
  return externalSubtitleProviderHandlers;
}

export default defineBackground(() => {
  // The toolbar icon owns the settings popup (v1.22), so it must not also
  // toggle the side panel. Keep the behavior explicitly off so a value stored
  // by an older build cannot steal the action click.
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: false })
    .catch((error: unknown) =>
      console.error('Failed to set side panel behavior', error),
    );

  chrome.runtime.onMessage.addListener(handleMessage);

  // Page lookup and the standalone page-subtitle strip cannot read the trusted
  // storage area. Relay the slices they need whenever the index changes, and
  // skip broadcasts that do not touch those settings (video saves also rewrite
  // the index).
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') {
      return;
    }
    // The panel owns the clear/delete actions; drop this worker's session
    // caches so an in-flight response cannot re-seed a cleared document
    // (translations) and a cleared explanation is not served from the
    // worker's in-memory LRU until restart.
    const invalidated = aiCacheInvalidation(changes);
    if (invalidated.translations) {
      invalidateAiTranslationCacheMemory();
    }
    if (invalidated.answers) {
      clearSentenceExplanationCache();
    }
    // An AI key changes the page lookup gloss/cache signature without
    // rewriting the index, so it must relay the settings slices too.
    const changedAiKey = Object.keys(changes).some((key) =>
      isAiKeyStorageKey(key),
    );
    // An online-subtitle provider key changes the content script's
    // `providers` flags (never the key value), so it relays the slice too.
    const changedSubtitleKey = Object.keys(changes).some((key) =>
      isExternalSubtitleKeyStorageKey(key),
    );
    if (!changes.index && !changedAiKey && !changedSubtitleKey) {
      return;
    }
    settingsBroadcastChain = settingsBroadcastChain.then(
      broadcastSettings,
      broadcastSettings,
    );
  });
});

async function broadcastSettings(): Promise<void> {
  await Promise.all([
    broadcastLookupSettings(),
    broadcastPageSubtitleSettings(),
    broadcastExternalSubtitleSettings(),
    broadcastInPagePanelSettings(),
  ]);
}

const ports: RouterPorts = {
  getTab: (tabId) => chrome.tabs.get(tabId),
  queryActiveTab: async (windowId) => {
    const [tab] = await chrome.tabs.query(
      windowId === undefined
        ? { active: true, lastFocusedWindow: true }
        : { active: true, windowId },
    );
    return tab ? { id: tab.id, url: tab.url } : undefined;
  },
  sendToTab,
  fetchFallback: fetchAndroidTranscript,
};

/**
 * The in-page panel drives the page it is docked on, whatever tab or window has
 * the focus. Its own host tab outranks anything the message names.
 */
function pinToHostTab(
  message: unknown,
  sender: chrome.runtime.MessageSender,
): unknown {
  const tabId = sender.url?.startsWith(chrome.runtime.getURL('sidepanel.html'))
    ? sender.tab?.id
    : undefined;
  return tabId === undefined || typeof message !== 'object' || message === null
    ? message
    : { ...message, tabId };
}

function handleMessage(
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void,
): boolean | undefined {
  // Page lookups fetch the dictionary from here: a content script's fetch
  // inherits the host page's CSP, which can block the API host on strict sites.
  if (isLookupDictionaryRequest(message)) {
    void lookupDictionary(message.text).then(
      (dictionary) =>
        sendResponse({
          ok: true,
          dictionary,
        } satisfies LookupDictionaryResponse),
      (error: unknown) =>
        sendResponse({
          ok: false,
          error: error instanceof LookupError ? error.code : 'failed',
        } satisfies LookupDictionaryResponse),
    );
    return true;
  }

  // AI gloss runs in the background because the key must never enter a page
  // content script. The content script already checked on-device availability
  // and only asks for AI when the explicit/preferred source chose it.
  if (isLookupAiGlossRequest(message)) {
    void lookupGlossWithAi(message.text).then(
      (translation) =>
        sendResponse({
          ok: true,
          translation,
        } satisfies LookupAiGlossResponse),
      (error: unknown) =>
        sendResponse({
          ok: false,
          error:
            error instanceof LookupGlossError ? error.kind : 'failed',
        } satisfies LookupAiGlossResponse),
    );
    return true;
  }

  // Sentence explanation from a page surface (#236): the content script
  // cannot read the key and the host CSP can block the provider, so the
  // background owns this one-shot request too. Only the selected sentence
  // crosses the message boundary.
  if (isSentenceExplainRequest(message)) {
    void explainSentenceWithAi(message.text, message.again === true).then(
      (outcome) =>
        sendResponse(
          (outcome.status === 'done'
            ? { ok: true, text: outcome.text }
            : { ok: false, reason: outcome.reason }) satisfies SentenceExplainResponse,
        ),
    );
    return true;
  }

  // Native Google TTS for the lookup speaker. Every surface routes here so
  // the AI key never enters a page content script; the card owns playback and
  // the on-device fallback.
  if (isLookupTtsRequest(message)) {
    void synthesizeLookupTts(message.text).then(
      (response) => sendResponse(response),
      () => sendResponse({ ok: false, reason: 'failed' }),
    );
    return true;
  }

  // Live Luyện transcription needs an ephemeral token because the panel must
  // never see the Gemini key. Provisioning is background-owned and happens
  // before any tab routing; the panel opens the constrained WSS itself.
  if (isLiveTranscribeTokenRequest(message)) {
    void mintLiveTranscribeToken().then(
      (response) => sendResponse(response),
      () =>
        sendResponse({
          ok: false,
          reason: 'failed',
        } satisfies LiveTranscribeTokenResponse),
    );
    return true;
  }

  // The page-wide lookup content script asks for the settings slice it cannot
  // read directly; this is a background concern, not a tab command.
  if (isLookupSettingsRequest(message)) {
    void readLookupSettings().then(
      (settings) => sendResponse({ ok: true, settings }),
      () => sendResponse({ ok: false, error: 'unavailable' }),
    );
    return true;
  }

  // The in-page panel host cannot read the trusted storage area. It asks for
  // the surface/width slice on an explicit open and follows the broadcast
  // fired by the worker's storage.onChanged listener.
  if (isInPagePanelSettingsRequest(message)) {
    void readInPagePanelSettings().then(
      (settings) => sendResponse({ ok: true, settings }),
      () => sendResponse({ ok: false, error: 'unavailable' }),
    );
    return true;
  }

  // The host clamps before sending; this boundary clamps again so a malformed
  // content script can never persist an out-of-range width.
  if (isInPagePanelWidthRequest(message)) {
    void getRiffStorage()
      .updateSettings({
        inPagePanelWidth: clampInPagePanelWidth(message.width),
      })
      .then(
        () => sendResponse({ ok: true }),
        () => sendResponse({ ok: false, error: 'unavailable' }),
      );
    return true;
  }

  // The standalone page-subtitle strip owns its own transcript/translation
  // loop. It asks for the same settings slice and routes caption fetches
  // through the background so the sender tab and Android fallback are kept.
  if (isPageSubtitleSettingsRequest(message)) {
    void readPageSubtitleSettings().then(
      (settings) => sendResponse({ ok: true, settings }),
      () => sendResponse({ ok: false, error: 'unavailable' }),
    );
    return true;
  }

  // The external-subtitle content script runs in every non-YouTube frame and
  // reads only this slice, relayed from the trusted storage area.
  if (isExternalSubtitleSettingsRequest(message)) {
    void readExternalSubtitleSettings().then(
      (settings) => sendResponse({ ok: true, settings }),
      () => sendResponse({ ok: false, error: 'unavailable' }),
    );
    return true;
  }

  // External-subtitle settings live in the main index but are edited from the
  // content-script popover (content scripts cannot write chrome.storage.local).
  // Each write is validated, persisted and broadcast back as a fresh slice.
  if (isSetExternalSubtitleEnabledRequest(message)) {
    void getRiffStorage()
      .updateSettings({ externalSubtitle: message.enabled })
      .then(
        async () => {
          await broadcastExternalSubtitleSettings();
          sendResponse({ ok: true } satisfies ExternalSubtitleUpdateResponse);
        },
        () =>
          sendResponse({
            ok: false,
            error: 'unavailable',
          } satisfies ExternalSubtitleUpdateResponse),
      );
    return true;
  }
  if (isSetExternalSubtitleStyleRequest(message)) {
    void getRiffStorage()
      .updateSettings({ externalSubtitleStyle: message.style })
      .then(
        async () => {
          await broadcastExternalSubtitleSettings();
          sendResponse({ ok: true } satisfies ExternalSubtitleUpdateResponse);
        },
        (error: unknown) =>
          sendResponse({
            ok: false,
            error:
              error instanceof StorageValidationError
                ? 'invalid'
                : 'unavailable',
          } satisfies ExternalSubtitleUpdateResponse),
      );
    return true;
  }
  if (isSetExternalSubtitleBottomPercentRequest(message)) {
    void getRiffStorage()
      .updateSettings({
        externalSubtitleBottomPercent: message.bottomPercent,
      })
      .then(
        async () => {
          await broadcastExternalSubtitleSettings();
          sendResponse({ ok: true } satisfies ExternalSubtitleUpdateResponse);
        },
        (error: unknown) =>
          sendResponse({
            ok: false,
            error:
              error instanceof StorageValidationError
                ? 'invalid'
                : 'unavailable',
          } satisfies ExternalSubtitleUpdateResponse),
      );
    return true;
  }
  if (isSetExternalSubtitleKeyRequest(message)) {
    const provider = message.provider;
    void getRiffStorage()
      .setExternalSubtitleKey(provider, message.key.trim())
      .then(
        async () => {
          await broadcastExternalSubtitleSettings();
          sendResponse({ ok: true } satisfies ExternalSubtitleUpdateResponse);
        },
        () =>
          sendResponse({
            ok: false,
            error: 'unavailable',
          } satisfies ExternalSubtitleUpdateResponse),
      );
    return true;
  }
  if (isClearExternalSubtitleKeyRequest(message)) {
    void getRiffStorage()
      .setExternalSubtitleKey(message.provider, null)
      .then(
        async () => {
          await broadcastExternalSubtitleSettings();
          sendResponse({ ok: true } satisfies ExternalSubtitleUpdateResponse);
        },
        () =>
          sendResponse({
            ok: false,
            error: 'unavailable',
          } satisfies ExternalSubtitleUpdateResponse),
      );
    return true;
  }
  if (isSetExternalSubtitleAiRequest(message)) {
    void getRiffStorage()
      .updateSettings({
        aiExternalSubtitleProvider: message.provider,
        aiExternalSubtitleModel: message.model.trim(),
        aiExternalSubtitleEffort: message.effort,
      })
      .then(
        async () => {
          await broadcastExternalSubtitleSettings();
          sendResponse({ ok: true } satisfies ExternalSubtitleUpdateResponse);
        },
        (error: unknown) =>
          sendResponse({
            ok: false,
            error:
              error instanceof StorageValidationError
                ? 'invalid'
                : 'unavailable',
          } satisfies ExternalSubtitleUpdateResponse),
      );
    return true;
  }
  if (isExternalSubtitleAiCatalogRequest(message)) {
    void loadBackgroundExternalSubtitleAiCatalog(message.provider).then(
      (result) =>
        sendResponse(
          result.error === null
            ? ({ ok: true, models: result.models } satisfies ExternalSubtitleAiCatalogResponse)
            : ({ ok: false, error: result.error } satisfies ExternalSubtitleAiCatalogResponse),
        ),
      () =>
        sendResponse({
          ok: false,
          error: 'unavailable',
        } satisfies ExternalSubtitleAiCatalogResponse),
    );
    return true;
  }

  // Saved external subtitles live in the extension-owned IndexedDB. Content
  // scripts and the popover settings reach it only through these background
  // handlers, which validate and LRU-evict the store.
  if (isExternalSubtitleSavedLoadRequest(message)) {
    void externalSubtitleSaved()
      .load(message.pageKey)
      .then(sendResponse, () => sendResponse({ ok: false, error: 'unavailable' }));
    return true;
  }
  if (isExternalSubtitleSavedSaveRequest(message)) {
    void externalSubtitleSaved()
      .save(message)
      .then(sendResponse, () => sendResponse({ ok: false, error: 'unavailable' }));
    return true;
  }
  if (isExternalSubtitleSavedDeleteRequest(message)) {
    void externalSubtitleSaved()
      .remove(message.pageKey)
      .then(sendResponse, () => sendResponse({ ok: false, error: 'unavailable' }));
    return true;
  }
  if (isExternalSubtitleSavedClearRequest(message)) {
    void externalSubtitleSaved()
      .clear()
      .then(sendResponse, () => sendResponse({ ok: false, error: 'unavailable' }));
    return true;
  }

  // Online subtitle search/download (SubDL, OpenSubtitles, MySubs keyless,
  // OpenSubtitles v3 keyless). Keys and host fetches stay in the background;
  // the content script only sends the query text and the chosen result.
  if (isExternalSubtitleSearchRequest(message)) {
    void externalSubtitleProviders().search(message).then(
      (response) => sendResponse(response),
      () => sendResponse({ ok: false, error: 'invalid-query' }),
    );
    return true;
  }
  if (isExternalSubtitleDownloadRequest(message)) {
    void externalSubtitleProviders().download(message).then(
      (response) => sendResponse(response),
      () => sendResponse({ ok: false, error: 'download-failed' }),
    );
    return true;
  }

  // AI translation for the external subtitle second line. The content script
  // never sees the AI key; the background resolves the dedicated external
  // provider/model/effort config (#288) and reuses the ai-answer cache (cleared
  // with the rest of the AI cache).
  if (isExternalSubtitleAiBatchRequest(message)) {
    void externalSubtitleAi().translateBatch(message).then(
      (response) => sendResponse(response),
      () => sendResponse({ ok: false, error: 'failed' }),
    );
    return true;
  }
  if (isExternalSubtitleAiRequest(message)) {
    void externalSubtitleAi().translate(message).then(
      (response) => sendResponse(response),
      () => sendResponse({ ok: false, error: 'failed' }),
    );
    return true;
  }

  if (isPageSubtitleTranscriptRequest(message)) {
    const tabId = sender.tab?.id;
    if (tabId === undefined) {
      sendResponse({ ok: false, error: 'no-tab' });
      return undefined;
    }
    const request: Msg = {
      type: 'FETCH_TRANSCRIPT',
      tabId,
      videoId: message.videoId,
      ...(message.translateTo === 'vi'
        ? { translateTo: 'vi' as const }
        : {}),
      ...(message.preferNativeVi === true
        ? { preferNativeVi: true as const }
        : {}),
    };
    void routeMessage(request, ports).then(
      (response) => {
        const result = readTranscriptResult(response);
        if (result !== null) {
          sendResponse({ ok: true, result });
        } else {
          sendResponse({ ok: false, error: 'transcript-unavailable' });
        }
      },
      () => sendResponse({ ok: false, error: 'route-failed' }),
    );
    return true;
  }

  // AI translation lives here because the content script cannot read the key
  // and YouTube's CSP can block the provider request.
  if (isPageSubtitleAiBatchRequest(message)) {
    void translatePageSubtitleBatchWithAi(
      message.videoId,
      message.targets,
    ).then(
      (translations) =>
        translations === null
          ? sendResponse({ ok: false, error: 'ai-failed' })
          : sendResponse({ ok: true, translations }),
      () => sendResponse({ ok: false, error: 'ai-failed' }),
    );
    return true;
  }

  if (isPageSubtitleAiRequest(message)) {
    void translatePageSubtitleWithAi(
      message.videoId,
      message.text,
      message.context,
      message.contextAfter,
    ).then(
      (translation) => sendResponse({ ok: true, translation }),
      () => sendResponse({ ok: false, error: 'ai-failed' }),
    );
    return true;
  }

  // Extension pages (mic-permission) broadcast results the side panel listens
  // for directly; there is nothing for the router to route or reject.
  if (isMicPermissionMessage(message)) {
    return undefined;
  }

  // Content-origin events go straight to the side panel (see file header).
  if (isContentEvent(Boolean(sender.tab), message)) {
    return undefined;
  }

  void routeMessage(pinToHostTab(message, sender), ports).then(
    (response) => sendResponse(response),
    () =>
      sendResponse({ ok: false, error: 'route-failed' } satisfies RouteError),
  );
  return true;
}

function sendToTab(tabId: number, message: Msg): Promise<unknown> {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, (response?: unknown) => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message));
        return;
      }
      if (typeof response === 'undefined') {
        reject(new Error('empty-response'));
        return;
      }
      resolve(response);
    });
  });
}

async function readAiSignature(
  settings: Parameters<typeof lookupAiSignature>[0],
): Promise<string> {
  let keyConfigured = false;
  try {
    keyConfigured =
      (await getRiffStorage().getAiKey(settings.aiProvider)) !== null;
  } catch {
    // Treat an unreadable key as absent; lookup reports the actionable hint.
  }
  return lookupAiSignature(settings, keyConfigured);
}

async function readLookupSettings(): Promise<PageLookupSettings> {
  const index = await getRiffStorage().getIndex();
  return pickPageLookupSettings(
    index.settings,
    await readAiSignature(index.settings),
    await probeBackgroundAiConfigured(),
  );
}

async function readPageSubtitleSettings(): Promise<PageSubtitleSettings> {
  const index = await getRiffStorage().getIndex();
  return pickPageSubtitleSettings(
    index.settings,
    await readAiSignature(index.settings),
    await probeBackgroundAiConfigured(),
  );
}

async function readExternalSubtitleSettings(): Promise<ExternalSubtitleSettings> {
  const storage = getRiffStorage();
  const index = await storage.getIndex();
  const externalProvider = resolveAiExternalSubtitleProvider(index.settings);
  const [subdlKey, opensubtitlesKey, externalAiKey] = await Promise.all([
    storage.getExternalSubtitleKey('subdl').catch(() => null),
    storage.getExternalSubtitleKey('opensubtitles').catch(() => null),
    storage.getAiKey(externalProvider.id).catch(() => null),
  ]);
  return pickExternalSubtitleSettings(
    index.settings,
    await readAiSignature(index.settings),
    await probeBackgroundAiConfigured(),
    {
      subdl: subdlKey !== null,
      opensubtitles: opensubtitlesKey !== null,
    },
    pickExternalSubtitleAiSettings(index.settings, externalAiKey !== null),
  );
}

async function readInPagePanelSettings(): Promise<InPagePanelSettings> {
  const index = await getRiffStorage().getIndex();
  return pickInPagePanelSettings(index.settings);
}

async function broadcastInPagePanelSettings(): Promise<void> {
  try {
    const settings = await readInPagePanelSettings();
    if (
      lastInPagePanelSettings !== null &&
      sameInPagePanelSettings(lastInPagePanelSettings, settings)
    ) {
      return;
    }
    lastInPagePanelSettings = settings;

    const message: InPagePanelSettingsMessage = {
      type: 'IN_PAGE_PANEL_SETTINGS_CHANGED',
      settings,
    };
    const tabs = await chrome.tabs.query({});
    await Promise.all(
      tabs.map(async (tab) => {
        if (typeof tab.id !== 'number' || !isYouTubeUrl(tab.url)) {
          return;
        }
        try {
          await chrome.tabs.sendMessage(tab.id, message);
        } catch {
          // The tab has no in-page host or is already gone.
        }
      }),
    );
  } catch {
    // A transient storage/tab error must not break the next index change.
  }
}

async function broadcastPageSubtitleSettings(): Promise<void> {
  try {
    const settings = await readPageSubtitleSettings();
    if (
      lastPageSubtitleSettings !== null &&
      samePageSubtitleSettings(lastPageSubtitleSettings, settings)
    ) {
      return;
    }
    lastPageSubtitleSettings = settings;

    const message: PageSubtitleSettingsMessage = {
      type: 'PAGE_SUBTITLE_SETTINGS_CHANGED',
      settings,
    };
    const tabs = await chrome.tabs.query({});
    await Promise.all(
      tabs.map(async (tab) => {
        if (typeof tab.id !== 'number' || !isYouTubeUrl(tab.url)) {
          return;
        }
        try {
          await chrome.tabs.sendMessage(tab.id, message);
        } catch {
          // The tab has no page-subtitle content script or is already gone.
        }
      }),
    );
  } catch {
    // A transient storage/tab error must not break the next index change.
  }
}

function isYouTubeUrl(url: string | undefined): boolean {
  return typeof url === 'string' && /^https?:\/\/(?:[^/]+\.)?youtube\.com\//.test(url);
}

async function broadcastExternalSubtitleSettings(): Promise<void> {
  try {
    const settings = await readExternalSubtitleSettings();
    if (
      lastExternalSubtitleSettings !== null &&
      sameExternalSubtitleSettings(lastExternalSubtitleSettings, settings)
    ) {
      return;
    }
    lastExternalSubtitleSettings = settings;

    const message: ExternalSubtitleSettingsMessage = {
      type: 'EXTERNAL_SUBTITLE_SETTINGS_CHANGED',
      settings,
    };
    const tabs = await chrome.tabs.query({});
    await Promise.all(
      tabs.map(async (tab) => {
        if (typeof tab.id !== 'number') {
          return;
        }
        try {
          await chrome.tabs.sendMessage(tab.id, message);
        } catch {
          // The tab has no external-subtitle content script or is gone.
        }
      }),
    );
  } catch {
    // A transient storage/tab error must not break the next index change.
  }
}

async function broadcastLookupSettings(): Promise<void> {
  try {
    const settings = await readLookupSettings();
    if (
      lastLookupSettings !== null &&
      samePageLookupSettings(lastLookupSettings, settings)
    ) {
      return;
    }
    lastLookupSettings = settings;

    const message: LookupSettingsMessage = {
      type: 'LOOKUP_SETTINGS_CHANGED',
      settings,
    };
    const tabs = await chrome.tabs.query({});
    await Promise.all(
      tabs.map(async (tab) => {
        if (typeof tab.id !== 'number') {
          return;
        }
        try {
          await chrome.tabs.sendMessage(tab.id, message);
        } catch {
          // The tab has no lookup content script or is already gone.
        }
      }),
    );
  } catch {
    // A transient storage/tab error must not break the next index change.
  }
}
