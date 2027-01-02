/**
 * External subtitles on every non-YouTube HTML5 video page (v1.50, #282).
 *
 * Each frame (including cross-origin iframes) finds the best visible `<video>`
 * in its own document, mounts one fixed Shadow DOM surface over the frame
 * viewport and follows the video's rect/fullscreen state. The surface renders
 * the floating "Phụ đề" button, the local-file loader popover and the
 * in-video subtitle overlay (primary on top, secondary track or Dịch AI line
 * below, never a third line); the parsed tracks stay in frame memory until the
 * page URL changes. Dịch AI is off on every page load and never saved, and
 * talks only to the background so the AI key stays out of the page. Settings
 * arrive as a background slice (content scripts cannot read storage) and
 * updates are broadcast live.
 */

import { createRoot, type Root } from 'react-dom/client';
import {
  createShadowRootUi,
  type ShadowRootContentScriptUi,
} from 'wxt/utils/content-script-ui/shadow-root';

import { ExternalSubtitleSurface } from '@/features/external-subtitle/components/ExternalSubtitleSurface';
import {
  EXTERNAL_SUBTITLE_SETTINGS_REQUEST,
  isExternalSubtitleSettingsMessage,
  isExternalSubtitleSettingsResponse,
  pickExternalSubtitleSettings,
  type ExternalSubtitleSettings,
} from '@/lib/external-subtitle-settings';
import {
  clampExternalSubtitleOffset,
  externalSubtitlePageKey,
  type ExternalSubtitleSlot,
  type ExternalSubtitleTrack,
} from '@/lib/external-subtitle';
import {
  EXTERNAL_SUBTITLE_SAVE_DEBOUNCE_MS,
  externalSubtitleDeleteErrorCopy,
  externalSubtitleSaveErrorCopy,
  isExternalSubtitleSavedDeleteResponse,
  isExternalSubtitleSavedLoadResponse,
  isExternalSubtitleSavedSaveResponse,
  nextExternalSubtitleSavedLoadRetryDelay,
  parseExternalSubtitleSavedRecord,
} from '@/lib/external-subtitle-saved';
import {
  EXTERNAL_SUBTITLE_MIN_VIDEO_HEIGHT,
  EXTERNAL_SUBTITLE_MIN_VIDEO_WIDTH,
  externalSubtitlePopoverLayout,
  pickExternalSubtitleVideo,
  type ExternalSubtitleVideoCandidate,
} from '@/lib/external-subtitle-video';
import { PAGE_SUBTITLE_HOST_MOVED_EVENT } from '@/lib/page-subtitle';
import { DEFAULT_SETTINGS } from '@/lib/storage';

import '@/styles/external-subtitle.css';

const TICK_MS = 300;
const SETTINGS_ATTEMPTS = 3;
const SETTINGS_RETRY_MS = 300;

export default defineContentScript({
  matches: ['<all_urls>'],
  excludeMatches: [
    '*://youtube.com/*',
    '*://*.youtube.com/*',
    '*://youtube-nocookie.com/*',
    '*://*.youtube-nocookie.com/*',
  ],
  allFrames: true,
  cssInjectionMode: 'ui',
  runAt: 'document_idle',
  async main(ctx) {
    let settings: ExternalSubtitleSettings | null = null;
    let settingsLoaded = false;
    let settingsReceived = false;

    let primaryTrack: ExternalSubtitleTrack | null = null;
    let secondaryTrack: ExternalSubtitleTrack | null = null;
    // Ephemeral: Dịch AI is off on every page load/reload and never saved.
    let aiMode = false;
    let offsetSeconds = 0;
    let secondaryOffsetSeconds = 0;
    let storageError: string | null = null;
    let restoredFromSaved = false;
    let lastPageKey: string | null = null;
    let savedLoadDonePageKey: string | null = null;
    let savedLoadInFlightPageKey: string | null = null;
    let savedLoadFailures = 0;
    let savedLoadRetryTimer: number | null = null;
    let savedLoadRetryGeneration = 0;
    let lastSavedLoadVideo: HTMLVideoElement | null = null;
    let pageEditToken = 0;
    let saveSeq = 0;
    let saveTimer: number | null = null;
    let storageChain: Promise<void> = Promise.resolve();
    let targetVideo: HTMLVideoElement | null = null;

    let ui: ShadowRootContentScriptUi<Root> | null = null;
    let uiPromise: Promise<ShadowRootContentScriptUi<Root>> | null = null;
    let uiEpoch = 0;
    let root: Root | null = null;
    let shadowRoot: ShadowRoot | null = null;
    let active = false;
    let rectFrame: number | null = null;

    const defaultHome = (): HTMLElement =>
      document.body ?? document.documentElement;

    const render = (): void => {
      if (
        root === null ||
        settings === null ||
        targetVideo === null ||
        !active
      ) {
        return;
      }
      root.render(
        <ExternalSubtitleSurface
          aiConfigured={settings.ai.configured}
          aiMode={aiMode && settings.ai.configured && primaryTrack !== null}
          aiSignature={settings.ai.signature}
          offsetSeconds={offsetSeconds}
          secondaryOffsetSeconds={secondaryOffsetSeconds}
          onAiModeChange={handleAiModeChange}
          onOffsetChange={handleOffsetChange}
          onRemoveTrack={handleRemoveTrack}
          onTrackChange={handleTrackChange}
          restoredFromSaved={restoredFromSaved}
          saveError={storageError}
          secondaryTrack={secondaryTrack}
          settings={settings}
          shadowRoot={shadowRoot}
          track={primaryTrack}
          video={targetVideo}
        />,
      );
    };

    const cancelSaveTimer = (): void => {
      if (saveTimer !== null) {
        window.clearTimeout(saveTimer);
        saveTimer = null;
      }
    };

    // Storage mutations run one after another so a delete cannot overtake a
    // save (or the reverse) for the same page.
    const queueStorageTask = (task: () => Promise<void>): void => {
      storageChain = storageChain.then(task, task);
    };

    const setStorageError = (message: string | null): void => {
      if (storageError === message) {
        return;
      }
      storageError = message;
      if (active) {
        render();
      }
    };

    const persistSavedSubtitle = (): void => {
      cancelSaveTimer();
      const pageKey = lastPageKey;
      const track = primaryTrack;
      const secondary = secondaryTrack;
      if (pageKey === null || track === null) {
        return;
      }
      const offset = offsetSeconds;
      const secondaryOffset = secondaryOffsetSeconds;
      const seq = ++saveSeq;
      queueStorageTask(async () => {
        let response: unknown;
        try {
          response = await chrome.runtime.sendMessage({
            type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
            pageKey,
            primary: track,
            ...(secondary === null ? {} : { secondary }),
            offsetSeconds: offset,
            secondaryOffsetSeconds: secondaryOffset,
          });
        } catch {
          if (seq === saveSeq && lastPageKey === pageKey) {
            setStorageError(externalSubtitleSaveErrorCopy(null));
          }
          return;
        }
        if (seq !== saveSeq || lastPageKey !== pageKey) {
          return;
        }
        if (isExternalSubtitleSavedSaveResponse(response) && response.ok) {
          setStorageError(null);
          return;
        }
        const code =
          isExternalSubtitleSavedSaveResponse(response) && !response.ok
            ? response.error
            : null;
        setStorageError(externalSubtitleSaveErrorCopy(code));
      });
    };

    const scheduleSavedSubtitleWrite = (): void => {
      cancelSaveTimer();
      saveTimer = window.setTimeout(() => {
        saveTimer = null;
        persistSavedSubtitle();
      }, EXTERNAL_SUBTITLE_SAVE_DEBOUNCE_MS);
    };

    const cancelSavedLoadRetry = (): void => {
      savedLoadRetryGeneration += 1;
      if (savedLoadRetryTimer !== null) {
        window.clearTimeout(savedLoadRetryTimer);
        savedLoadRetryTimer = null;
      }
    };

    // A user edit (track change/remove) or page change settles the saved
    // load: late responses and pending retries must not overwrite it.
    const markSavedLoadSettled = (): void => {
      if (lastPageKey !== null) {
        savedLoadDonePageKey = lastPageKey;
      }
      savedLoadInFlightPageKey = null;
      savedLoadFailures = 0;
      cancelSavedLoadRetry();
    };

    const scheduleSavedLoadRetry = (
      pageKey: string,
      failures: number,
    ): void => {
      const delay = nextExternalSubtitleSavedLoadRetryDelay(failures);
      if (delay === null) {
        return;
      }
      cancelSavedLoadRetry();
      const generation = savedLoadRetryGeneration;
      const pageToken = pageEditToken;
      savedLoadRetryTimer = window.setTimeout(() => {
        savedLoadRetryTimer = null;
        if (generation !== savedLoadRetryGeneration) {
          return;
        }
        if (pageToken !== pageEditToken || lastPageKey !== pageKey) {
          return;
        }
        attemptSavedLoad(pageKey, 'retry');
      }, delay);
    };

    const attemptSavedLoad = (
      pageKey: string,
      trigger: 'auto' | 'retry' | 'event',
    ): void => {
      if (savedLoadDonePageKey === pageKey) {
        return;
      }
      if (savedLoadInFlightPageKey === pageKey) {
        return;
      }
      if (trigger === 'event') {
        cancelSavedLoadRetry();
        savedLoadFailures = 0;
      } else if (trigger === 'auto') {
        if (savedLoadRetryTimer !== null || savedLoadFailures > 0) {
          return;
        }
      }
      const token = pageEditToken;
      savedLoadInFlightPageKey = pageKey;
      queueStorageTask(async () => {
        if (token !== pageEditToken || lastPageKey !== pageKey) {
          if (savedLoadInFlightPageKey === pageKey) {
            savedLoadInFlightPageKey = null;
          }
          return;
        }
        let response: unknown;
        let unavailable = false;
        try {
          response = await chrome.runtime.sendMessage({
            type: 'LOAD_EXTERNAL_SUBTITLE_SAVED',
            pageKey,
          });
        } catch {
          unavailable = true;
        }
        if (savedLoadInFlightPageKey === pageKey) {
          savedLoadInFlightPageKey = null;
        }
        if (token !== pageEditToken || lastPageKey !== pageKey) {
          // Page changed or the learner edited while the request was in
          // flight: ignore the late response.
          return;
        }
        if (
          !unavailable &&
          isExternalSubtitleSavedLoadResponse(response) &&
          response.ok
        ) {
          const record =
            response.record === null
              ? null
              : parseExternalSubtitleSavedRecord(response.record);
          if (response.record !== null && record === null) {
            // Unreadable record: treat as absent instead of retrying forever.
            savedLoadDonePageKey = pageKey;
            savedLoadFailures = 0;
            cancelSavedLoadRetry();
            return;
          }
          savedLoadDonePageKey = pageKey;
          savedLoadFailures = 0;
          cancelSavedLoadRetry();
          if (record === null || record.pageKey !== pageKey) {
            return;
          }
          primaryTrack = record.primary;
          secondaryTrack = record.secondary ?? null;
          offsetSeconds = record.offsetSeconds;
          secondaryOffsetSeconds = record.secondaryOffsetSeconds;
          aiMode = false;
          restoredFromSaved = true;
          saveSeq += 1;
          setStorageError(null);
          if (active) {
            render();
          }
          return;
        }
        // Transient failure (worker waking, store unavailable): keep the page
        // state and retry on a backoff schedule.
        savedLoadFailures += 1;
        scheduleSavedLoadRetry(pageKey, savedLoadFailures);
      });
    };

    const kickSavedLoadForCurrentPage = (): void => {
      if (lastPageKey === null || targetVideo === null) {
        return;
      }
      const pageKey = lastPageKey;
      if (
        savedLoadDonePageKey === pageKey ||
        savedLoadInFlightPageKey === pageKey
      ) {
        return;
      }
      attemptSavedLoad(pageKey, 'event');
    };

    const handleTrackChange = (
      slot: ExternalSubtitleSlot,
      next: ExternalSubtitleTrack,
    ): void => {
      pageEditToken += 1;
      cancelSaveTimer();
      restoredFromSaved = false;
      markSavedLoadSettled();
      if (slot === 'primary') {
        primaryTrack = next;
      } else {
        secondaryTrack = next;
      }
      setStorageError(null);
      if (primaryTrack !== null) {
        saveSeq += 1;
        persistSavedSubtitle();
      }
      if (active) {
        render();
      }
    };

    const handleAiModeChange = (next: boolean): void => {
      const enabled =
        next &&
        settings !== null &&
        settings.ai.configured &&
        primaryTrack !== null;
      if (enabled === aiMode) {
        return;
      }
      aiMode = enabled;
      if (active) {
        render();
      }
    };

    const handleRemoveTrack = (slot: ExternalSubtitleSlot): void => {
      if (slot === 'primary') {
        removeCurrentSubtitle();
        return;
      }
      pageEditToken += 1;
      cancelSaveTimer();
      restoredFromSaved = false;
      markSavedLoadSettled();
      // Deleting the secondary track leaves Dịch AI untouched; its own action
      // turns AI off without touching the saved track. Its offset resets so a
      // newly loaded secondary track starts aligned.
      secondaryTrack = null;
      secondaryOffsetSeconds = 0;
      setStorageError(null);
      if (primaryTrack !== null && lastPageKey !== null) {
        saveSeq += 1;
        persistSavedSubtitle();
      }
      if (active) {
        render();
      }
    };

    const handleOffsetChange = (
      slot: ExternalSubtitleSlot,
      next: number,
    ): void => {
      const clamped = clampExternalSubtitleOffset(next);
      pageEditToken += 1;
      // Editing either offset is a user change, so the restore hint clears.
      restoredFromSaved = false;
      if (slot === 'primary') {
        offsetSeconds = clamped;
      } else {
        secondaryOffsetSeconds = clamped;
      }
      if (primaryTrack !== null && lastPageKey !== null) {
        // Invalidate an in-flight save so its outcome cannot overwrite the
        // newer offset's error/success state.
        saveSeq += 1;
        scheduleSavedSubtitleWrite();
      }
      if (active) {
        render();
      }
    };

    const removeCurrentSubtitle = (): void => {
      pageEditToken += 1;
      const token = pageEditToken;
      saveSeq += 1;
      cancelSaveTimer();
      restoredFromSaved = false;
      markSavedLoadSettled();
      primaryTrack = null;
      secondaryTrack = null;
      aiMode = false;
      offsetSeconds = 0;
      secondaryOffsetSeconds = 0;
      storageError = null;
      const pageKey = lastPageKey;
      if (pageKey !== null) {
        queueStorageTask(async () => {
          let response: unknown;
          try {
            response = await chrome.runtime.sendMessage({
              type: 'DELETE_EXTERNAL_SUBTITLE_SAVED',
              pageKey,
            });
          } catch {
            if (token === pageEditToken && lastPageKey === pageKey) {
              setStorageError(externalSubtitleDeleteErrorCopy());
            }
            return;
          }
          if (token !== pageEditToken || lastPageKey !== pageKey) {
            return;
          }
          if (
            !(isExternalSubtitleSavedDeleteResponse(response) && response.ok)
          ) {
            setStorageError(externalSubtitleDeleteErrorCopy());
          }
        });
      }
      if (active) {
        render();
      }
    };

    const resetPageSubtitle = (): void => {
      // Flush a pending debounced offset save for the page being left before
      // clearing its state.
      if (saveTimer !== null) {
        persistSavedSubtitle();
      }
      pageEditToken += 1;
      saveSeq += 1;
      cancelSaveTimer();
      primaryTrack = null;
      secondaryTrack = null;
      aiMode = false;
      offsetSeconds = 0;
      secondaryOffsetSeconds = 0;
      storageError = null;
      restoredFromSaved = false;
      savedLoadDonePageKey = null;
      savedLoadInFlightPageKey = null;
      savedLoadFailures = 0;
      lastSavedLoadVideo = null;
      cancelSavedLoadRetry();
    };

    const setHostRect = (): void => {
      const host = ui?.shadowHost;
      const video = targetVideo;
      if (!host || !video) {
        return;
      }
      const rect = video.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      host.style.setProperty('--riff-es-left', `${rect.left}px`);
      host.style.setProperty('--riff-es-top', `${rect.top}px`);
      host.style.setProperty('--riff-es-width', `${rect.width}px`);
      host.style.setProperty('--riff-es-height', `${rect.height}px`);
      const centerX = rect.left + rect.width / 2;
      host.style.setProperty('--riff-es-center-x', `${centerX}px`);
      const popover = externalSubtitlePopoverLayout({
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        centerX,
        videoTop: rect.top,
      });
      host.style.setProperty('--riff-es-popover-left', `${popover.left}px`);
      host.style.setProperty('--riff-es-popover-top', `${popover.top}px`);
      host.style.setProperty('--riff-es-popover-width', `${popover.width}px`);
      host.style.setProperty(
        '--riff-es-popover-max-height',
        `${popover.maxHeight}px`,
      );
    };

    const updateRectNow = (): void => {
      rectFrame = null;
      setHostRect();
    };

    const scheduleRectUpdate = (): void => {
      if (rectFrame !== null) {
        return;
      }
      rectFrame = requestAnimationFrame(updateRectNow);
    };

    const moveHostTo = (parent: HTMLElement): void => {
      const host = ui?.shadowHost;
      if (!host || host.parentElement === parent) {
        return;
      }
      parent.append(host);
      window.dispatchEvent(new CustomEvent(PAGE_SUBTITLE_HOST_MOVED_EVENT));
    };

    const syncHostParent = (): void => {
      const host = ui?.shadowHost;
      if (!host) {
        return;
      }
      const fullscreen = document.fullscreenElement;
      const video = targetVideo;
      if (video === null) {
        moveHostTo(defaultHome());
        return;
      }
      // A site that fullscreens a player container lets the host live inside
      // that container and stay visible. A raw `<video>` fullscreen is left
      // untouched: without a wrapper there is nowhere the host can render
      // inside it, so simply keep it at home instead of disturbing fullscreen.
      if (
        fullscreen instanceof HTMLElement &&
        fullscreen !== video &&
        fullscreen !== document.documentElement &&
        fullscreen !== document.body &&
        fullscreen.contains(video)
      ) {
        moveHostTo(fullscreen);
        return;
      }
      moveHostTo(defaultHome());
    };

    const ensureUi = async (): Promise<ShadowRootContentScriptUi<Root>> => {
      if (ui !== null) {
        return ui;
      }
      const epoch = uiEpoch;
      if (uiPromise === null) {
        uiPromise = createShadowRootUi<Root>(ctx, {
          name: 'riff-external-subtitle',
          position: 'inline',
          anchor: () => document.body ?? document.documentElement,
          append: (anchor, host) => {
            anchor.append(host);
          },
          onMount(container, shadow, shadowHost) {
            shadowHost.setAttribute('data-riff-external-subtitle', '');
            const mountedRoot = createRoot(container);
            if (epoch === uiEpoch) {
              shadowRoot = shadow;
              root = mountedRoot;
              render();
            }
            return mountedRoot;
          },
          onRemove(mountedRoot) {
            mountedRoot?.unmount();
            if (root === mountedRoot) {
              root = null;
              shadowRoot = null;
            }
          },
        });
      }

      try {
        const mounted = await uiPromise;
        if (epoch !== uiEpoch) {
          mounted.remove();
          throw new Error('stale-external-subtitle-ui');
        }
        ui = mounted;
        return mounted;
      } catch (error) {
        if (epoch === uiEpoch) {
          uiPromise = null;
        }
        throw error;
      }
    };

    const start = async (video: HTMLVideoElement): Promise<void> => {
      if (active) {
        return;
      }
      active = true;
      try {
        const mounted = await ensureUi();
        if (!active || settings === null || targetVideo === null) {
          return;
        }
        if (mounted.mounted === undefined) {
          mounted.mount();
        }
        syncHostParent();
        setHostRect();
        render();
      } catch {
        active = false;
      }
    };

    const stop = (): void => {
      if (!active && ui === null) {
        targetVideo = null;
        return;
      }
      active = false;
      uiEpoch += 1;
      if (rectFrame !== null) {
        cancelAnimationFrame(rectFrame);
        rectFrame = null;
      }
      ui?.remove();
      ui = null;
      uiPromise = null;
      root = null;
      shadowRoot = null;
      targetVideo = null;
    };

    const findTargetVideo = (): HTMLVideoElement | null => {
      const videos = document.querySelectorAll('video');
      if (videos.length === 0) {
        return null;
      }
      const candidates: ExternalSubtitleVideoCandidate<HTMLVideoElement>[] =
        [];
      for (const video of videos) {
        if (!(video instanceof HTMLVideoElement)) {
          continue;
        }
        // Cheap rect gate first: display:none/tiny/offscreen videos never
        // reach getComputedStyle, so idle pages stay cheap every tick.
        const rect = video.getBoundingClientRect();
        if (
          rect.width < EXTERNAL_SUBTITLE_MIN_VIDEO_WIDTH ||
          rect.height < EXTERNAL_SUBTITLE_MIN_VIDEO_HEIGHT ||
          rect.right <= 0 ||
          rect.bottom <= 0 ||
          rect.left >= window.innerWidth ||
          rect.top >= window.innerHeight
        ) {
          continue;
        }
        const style = window.getComputedStyle(video);
        if (
          style.display === 'none' ||
          style.visibility === 'hidden' ||
          style.visibility === 'collapse'
        ) {
          continue;
        }
        const opacity = Number.parseFloat(style.opacity);
        if (Number.isFinite(opacity) && opacity <= 0) {
          continue;
        }
        candidates.push({
          video,
          width: rect.width,
          height: rect.height,
          display: style.display,
          visibility: style.visibility,
          opacity: Number.isFinite(opacity) ? opacity : 1,
          intersectsViewport: true,
          playing: !video.paused && !video.ended,
        });
      }
      return pickExternalSubtitleVideo(candidates);
    };

    const tick = (): void => {
      if (!settingsLoaded || settings === null || document.hidden) {
        return;
      }
      const pageKey = externalSubtitlePageKey(location.href);
      if (pageKey !== lastPageKey) {
        resetPageSubtitle();
        lastPageKey = pageKey;
        if (active) {
          render();
        }
      }
      if (!settings.enabled) {
        if (active || ui !== null) {
          stop();
        }
        return;
      }
      const video = findTargetVideo();
      if (video === null) {
        lastSavedLoadVideo = null;
        if (active || ui !== null) {
          stop();
        }
        return;
      }
      if (pageKey !== null) {
        if (video !== lastSavedLoadVideo) {
          lastSavedLoadVideo = video;
          attemptSavedLoad(pageKey, 'event');
        } else if (
          savedLoadDonePageKey !== pageKey &&
          savedLoadInFlightPageKey !== pageKey
        ) {
          attemptSavedLoad(pageKey, 'auto');
        }
      }
      if (video !== targetVideo) {
        targetVideo = video;
        if (active) {
          syncHostParent();
          scheduleRectUpdate();
          render();
        }
      }
      if (!active) {
        void start(video);
        return;
      }
      syncHostParent();
      scheduleRectUpdate();
    };

    const applySettings = (next: ExternalSubtitleSettings): void => {
      settings = next;
      if (!next.ai.configured) {
        aiMode = false;
      }
      if (!next.enabled) {
        if (active || ui !== null) {
          stop();
        }
        return;
      }
      if (active) {
        syncHostParent();
        scheduleRectUpdate();
        render();
      } else {
        tick();
      }
    };

    const requestSettings = async (): Promise<ExternalSubtitleSettings | null> => {
      for (let attempt = 0; attempt < SETTINGS_ATTEMPTS; attempt += 1) {
        try {
          const response: unknown = await chrome.runtime.sendMessage(
            EXTERNAL_SUBTITLE_SETTINGS_REQUEST,
          );
          if (isExternalSubtitleSettingsResponse(response) && response.ok) {
            return response.settings;
          }
        } catch {
          // The worker may still be starting; retry briefly.
        }
        if (attempt < SETTINGS_ATTEMPTS - 1) {
          await delay(SETTINGS_RETRY_MS);
        }
      }
      return null;
    };

    const handleRuntimeMessage = (message: unknown): void => {
      if (isExternalSubtitleSettingsMessage(message)) {
        settingsReceived = true;
        applySettings(message.settings);
      }
    };

    const handleViewportChange = (): void => {
      scheduleRectUpdate();
    };

    const handleFullscreenChange = (): void => {
      syncHostParent();
      scheduleRectUpdate();
    };

    const handleMediaActivity = (): void => {
      tick();
      scheduleRectUpdate();
    };

    const handlePageShow = (): void => {
      tick();
      kickSavedLoadForCurrentPage();
    };

    const handlePageHide = (): void => {
      if (saveTimer !== null) {
        persistSavedSubtitle();
      }
    };

    const handleVisibilityChange = (): void => {
      if (document.hidden) {
        if (saveTimer !== null) {
          persistSavedSubtitle();
        }
        return;
      }
      tick();
      kickSavedLoadForCurrentPage();
    };

    chrome.runtime.onMessage.addListener(handleRuntimeMessage);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('scroll', handleViewportChange, true);
    document.addEventListener('play', handleMediaActivity, true);
    document.addEventListener('pause', handleMediaActivity, true);
    document.addEventListener('loadedmetadata', handleViewportChange, true);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('resize', handleViewportChange, true);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('pagehide', handlePageHide);
    window.visualViewport?.addEventListener('resize', handleViewportChange);
    window.visualViewport?.addEventListener('scroll', handleViewportChange);
    const tickId = window.setInterval(tick, TICK_MS);

    const initial = await requestSettings();
    settingsLoaded = true;
    if (!settingsReceived) {
      applySettings(
        initial ?? pickExternalSubtitleSettings(DEFAULT_SETTINGS),
      );
    }
    tick();

    ctx.onInvalidated(() => {
      window.clearInterval(tickId);
      chrome.runtime.onMessage.removeListener(handleRuntimeMessage);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('scroll', handleViewportChange, true);
      document.removeEventListener('play', handleMediaActivity, true);
      document.removeEventListener('pause', handleMediaActivity, true);
      document.removeEventListener(
        'loadedmetadata',
        handleViewportChange,
        true,
      );
      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange,
      );
      window.removeEventListener('resize', handleViewportChange, true);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('pagehide', handlePageHide);
      if (saveTimer !== null) {
        persistSavedSubtitle();
      }
      cancelSaveTimer();
      cancelSavedLoadRetry();
      window.visualViewport?.removeEventListener('resize', handleViewportChange);
      window.visualViewport?.removeEventListener('scroll', handleViewportChange);
      stop();
    });
  },
});

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
