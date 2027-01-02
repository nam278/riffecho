/**
 * Settings slice for the external-subtitle content script (issue #282).
 *
 * Content scripts cannot read `chrome.storage.local` (the area is restricted
 * to trusted extension contexts), so the background reads the index, probes
 * AI configuration and relays this slice over runtime messages, broadcasting
 * it whenever the index or an AI key changes. Pure and Chrome-free.
 */

import {
  externalSubtitleAiSignature,
  getAiProvider,
  isAiExternalSubtitleConfigured,
  resolveAiExternalSubtitleProvider,
  type AiModel,
} from './ai';
import {
  isPageLookupSettings,
  pickPageLookupSettings,
  samePageLookupSettings,
  type PageLookupSettings,
} from './lookup-settings';
import {
  EXTERNAL_SUBTITLE_KEY_PROVIDERS,
  type ExternalSubtitleKeyProvider,
} from './external-subtitle-providers';
import {
  clampExternalSubtitleBottomPercent,
  isExternalSubtitleBottomPercent,
} from './external-subtitle-position';
import {
  createDefaultExternalSubtitleStyle,
  isPageSubtitleStyle,
  samePageSubtitleStyle,
  type PageSubtitleStyle,
} from './page-subtitle-style';
import type { Settings, ThemeMode, ThemeStyle } from './storage';
import { isThemeStyle } from './theme';

/**
 * External-subtitle Dịch AI config slice (#288). The external surface and
 * popover get the raw choices plus resolved provider/configured/signature so
 * the toggle follows this dedicated provider, never the AI tab's translation
 * config. Only key presence crosses the boundary.
 */
export type ExternalSubtitleAiSettings = {
  configured: boolean;
  /** Fingerprint provider/model/effort/baseUrl/key for state invalidation. */
  signature: string;
  /** Resolved provider id requests will use. */
  provider: string;
  providerLabel: string;
  /** Stored provider choice; '' = follows the AI tab. */
  providerChoice: string;
  modelChoice: string;
  effortChoice: string;
  /** AI tab context needed to resolve '' choices locally in the popover. */
  aiProvider: string;
  aiModel: string;
  aiManualBaseUrl: string;
  keyConfigured: boolean;
  /** Provider requires a key and none is stored. */
  needsKey: boolean;
  /** Shared manual endpoint has a base URL, so the manual option shows. */
  manualConfigured: boolean;
};

export type ExternalSubtitleSettings = {
  /** `Settings.externalSubtitle`; the master on/off switch. */
  enabled: boolean;
  theme: ThemeMode;
  themeStyle: ThemeStyle;
  /** Independent external-subtitle style; overlay always resolves in-video. */
  style: PageSubtitleStyle;
  /** 0–50 percent of video height; lifts the overlay bar above the bottom. */
  bottomPercent: number;
  /** Same lookup slice the page-wide overlay and page subtitle use. */
  lookup: PageLookupSettings;
  /** Key presence only; the keys themselves never leave the background. */
  providers: ExternalSubtitleProviderKeys;
  /** Dedicated Dịch AI provider/model/effort for external subtitles. */
  ai: ExternalSubtitleAiSettings;
};

export type ExternalSubtitleProviderKeys = {
  subdl: boolean;
  opensubtitles: boolean;
};

export function pickExternalSubtitleAiSettings(
  settings: Settings,
  keyConfigured: boolean,
): ExternalSubtitleAiSettings {
  const provider = resolveAiExternalSubtitleProvider(settings);
  return {
    configured: isAiExternalSubtitleConfigured(
      settings,
      keyConfigured ? 'key' : null,
    ),
    signature: externalSubtitleAiSignature(settings, keyConfigured),
    provider: provider.id,
    providerLabel: provider.label,
    providerChoice: settings.aiExternalSubtitleProvider,
    modelChoice: settings.aiExternalSubtitleModel,
    effortChoice: settings.aiExternalSubtitleEffort,
    aiProvider: settings.aiProvider,
    aiModel: settings.aiModel,
    aiManualBaseUrl: settings.aiManualBaseUrl,
    keyConfigured,
    needsKey: provider.requiresKey && !keyConfigured,
    manualConfigured: settings.aiManualBaseUrl.trim().length > 0,
  };
}

export function isExternalSubtitleAiSettings(
  value: unknown,
): value is ExternalSubtitleAiSettings {
  return (
    isRecord(value) &&
    typeof value.configured === 'boolean' &&
    typeof value.signature === 'string' &&
    typeof value.provider === 'string' &&
    typeof value.providerLabel === 'string' &&
    typeof value.providerChoice === 'string' &&
    typeof value.modelChoice === 'string' &&
    typeof value.effortChoice === 'string' &&
    typeof value.aiProvider === 'string' &&
    typeof value.aiModel === 'string' &&
    typeof value.aiManualBaseUrl === 'string' &&
    typeof value.keyConfigured === 'boolean' &&
    typeof value.needsKey === 'boolean' &&
    typeof value.manualConfigured === 'boolean'
  );
}

export function sameExternalSubtitleAiSettings(
  left: ExternalSubtitleAiSettings,
  right: ExternalSubtitleAiSettings,
): boolean {
  return (
    left.configured === right.configured &&
    left.signature === right.signature &&
    left.provider === right.provider &&
    left.providerLabel === right.providerLabel &&
    left.providerChoice === right.providerChoice &&
    left.modelChoice === right.modelChoice &&
    left.effortChoice === right.effortChoice &&
    left.aiProvider === right.aiProvider &&
    left.aiModel === right.aiModel &&
    left.aiManualBaseUrl === right.aiManualBaseUrl &&
    left.keyConfigured === right.keyConfigured &&
    left.needsKey === right.needsKey &&
    left.manualConfigured === right.manualConfigured
  );
}

export function pickExternalSubtitleSettings(
  settings: Settings,
  aiSignature = '',
  aiConfigured = false,
  providers: Partial<ExternalSubtitleProviderKeys> = {},
  ai: ExternalSubtitleAiSettings = pickExternalSubtitleAiSettings(
    settings,
    false,
  ),
): ExternalSubtitleSettings {
  // Guard a missing/invalid style the same way storage does: fall back to the
  // independent external defaults (EN/VI 125% size), never the page defaults.
  const style = isPageSubtitleStyle(settings.externalSubtitleStyle)
    ? settings.externalSubtitleStyle
    : createDefaultExternalSubtitleStyle();
  return {
    enabled: settings.externalSubtitle,
    theme: settings.theme,
    themeStyle: settings.themeStyle,
    style: {
      en: { ...style.en },
      vi: { ...style.vi },
      background: { ...style.background },
    },
    bottomPercent: clampExternalSubtitleBottomPercent(
      settings.externalSubtitleBottomPercent,
    ),
    lookup: pickPageLookupSettings(settings, aiSignature, aiConfigured),
    providers: {
      subdl: providers.subdl === true,
      opensubtitles: providers.opensubtitles === true,
    },
    ai,
  };
}

export function isExternalSubtitleSettings(
  value: unknown,
): value is ExternalSubtitleSettings {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.enabled === 'boolean' &&
    (value.theme === 'light' ||
      value.theme === 'dark' ||
      value.theme === 'system') &&
    isThemeStyle(value.themeStyle) &&
    isPageSubtitleStyle(value.style) &&
    isExternalSubtitleBottomPercent(value.bottomPercent) &&
    isPageLookupSettings(value.lookup) &&
    isRecord(value.providers) &&
    typeof value.providers.subdl === 'boolean' &&
    typeof value.providers.opensubtitles === 'boolean' &&
    isExternalSubtitleAiSettings(value.ai)
  );
}

export function sameExternalSubtitleSettings(
  left: ExternalSubtitleSettings,
  right: ExternalSubtitleSettings,
): boolean {
  return (
    left.enabled === right.enabled &&
    left.theme === right.theme &&
    left.themeStyle === right.themeStyle &&
    samePageSubtitleStyle(left.style, right.style) &&
    left.bottomPercent === right.bottomPercent &&
    samePageLookupSettings(left.lookup, right.lookup) &&
    left.providers.subdl === right.providers.subdl &&
    left.providers.opensubtitles === right.providers.opensubtitles &&
    sameExternalSubtitleAiSettings(left.ai, right.ai)
  );
}

export type ExternalSubtitleSettingsRequest = {
  type: 'GET_EXTERNAL_SUBTITLE_SETTINGS';
};

export const EXTERNAL_SUBTITLE_SETTINGS_REQUEST: ExternalSubtitleSettingsRequest =
  {
    type: 'GET_EXTERNAL_SUBTITLE_SETTINGS',
  };

export type ExternalSubtitleSettingsMessage = {
  type: 'EXTERNAL_SUBTITLE_SETTINGS_CHANGED';
  settings: ExternalSubtitleSettings;
};

export type ExternalSubtitleSettingsResponse =
  | { ok: true; settings: ExternalSubtitleSettings }
  | { ok: false; error: 'unavailable' };

export function isExternalSubtitleSettingsRequest(
  value: unknown,
): value is ExternalSubtitleSettingsRequest {
  return (
    isRecord(value) && value.type === 'GET_EXTERNAL_SUBTITLE_SETTINGS'
  );
}

export function isExternalSubtitleSettingsMessage(
  value: unknown,
): value is ExternalSubtitleSettingsMessage {
  return (
    isRecord(value) &&
    value.type === 'EXTERNAL_SUBTITLE_SETTINGS_CHANGED' &&
    isExternalSubtitleSettings(value.settings)
  );
}

export function isExternalSubtitleSettingsResponse(
  value: unknown,
): value is ExternalSubtitleSettingsResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok === true) {
    return isExternalSubtitleSettings(value.settings);
  }
  return value.ok === false && value.error === 'unavailable';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// ---------------------------------------------------------------------------
// Popover settings updates (v1.50, #287)
// ---------------------------------------------------------------------------

/** Longest provider key accepted from the popover; keys are stored trimmed. */
export const EXTERNAL_SUBTITLE_KEY_MAX_LENGTH = 2048;

export type SetExternalSubtitleEnabledRequest = {
  type: 'SET_EXTERNAL_SUBTITLE_ENABLED';
  enabled: boolean;
};

export type SetExternalSubtitleStyleRequest = {
  type: 'SET_EXTERNAL_SUBTITLE_STYLE';
  /** Full style; never a partial patch. */
  style: PageSubtitleStyle;
};

export type SetExternalSubtitleBottomPercentRequest = {
  type: 'SET_EXTERNAL_SUBTITLE_BOTTOM_PERCENT';
  /** Integer 0–50 percent of the video height. */
  bottomPercent: number;
};

export type SetExternalSubtitleKeyRequest = {
  type: 'SET_EXTERNAL_SUBTITLE_KEY';
  provider: ExternalSubtitleKeyProvider;
  /** Travels content → background only; never returned or logged. */
  key: string;
};

export type ClearExternalSubtitleKeyRequest = {
  type: 'CLEAR_EXTERNAL_SUBTITLE_KEY';
  provider: ExternalSubtitleKeyProvider;
};

export type ExternalSubtitleUpdateResponse =
  | { ok: true }
  | { ok: false; error: 'invalid' | 'unavailable' };

function isExternalSubtitleKeyProvider(
  value: unknown,
): value is ExternalSubtitleKeyProvider {
  return EXTERNAL_SUBTITLE_KEY_PROVIDERS.includes(
    value as ExternalSubtitleKeyProvider,
  );
}

export function isSetExternalSubtitleEnabledRequest(
  value: unknown,
): value is SetExternalSubtitleEnabledRequest {
  return (
    isRecord(value) &&
    value.type === 'SET_EXTERNAL_SUBTITLE_ENABLED' &&
    typeof value.enabled === 'boolean'
  );
}

export function isSetExternalSubtitleStyleRequest(
  value: unknown,
): value is SetExternalSubtitleStyleRequest {
  return (
    isRecord(value) &&
    value.type === 'SET_EXTERNAL_SUBTITLE_STYLE' &&
    isPageSubtitleStyle(value.style)
  );
}

export function isSetExternalSubtitleBottomPercentRequest(
  value: unknown,
): value is SetExternalSubtitleBottomPercentRequest {
  return (
    isRecord(value) &&
    value.type === 'SET_EXTERNAL_SUBTITLE_BOTTOM_PERCENT' &&
    isExternalSubtitleBottomPercent(value.bottomPercent)
  );
}

export function isSetExternalSubtitleKeyRequest(
  value: unknown,
): value is SetExternalSubtitleKeyRequest {
  if (
    !isRecord(value) ||
    value.type !== 'SET_EXTERNAL_SUBTITLE_KEY' ||
    !isExternalSubtitleKeyProvider(value.provider) ||
    typeof value.key !== 'string'
  ) {
    return false;
  }
  const trimmed = value.key.trim();
  return (
    trimmed.length > 0 && trimmed.length <= EXTERNAL_SUBTITLE_KEY_MAX_LENGTH
  );
}

export function isClearExternalSubtitleKeyRequest(
  value: unknown,
): value is ClearExternalSubtitleKeyRequest {
  return (
    isRecord(value) &&
    value.type === 'CLEAR_EXTERNAL_SUBTITLE_KEY' &&
    isExternalSubtitleKeyProvider(value.provider)
  );
}

export function isExternalSubtitleUpdateResponse(
  value: unknown,
): value is ExternalSubtitleUpdateResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok === true) {
    return true;
  }
  return (
    value.ok === false &&
    (value.error === 'invalid' || value.error === 'unavailable')
  );
}

// ---------------------------------------------------------------------------
// Dedicated Dịch AI config for external subtitles (#288)
// ---------------------------------------------------------------------------

export const EXTERNAL_SUBTITLE_AI_MODEL_MAX_LENGTH = 128;
export const EXTERNAL_SUBTITLE_AI_EFFORT_MAX_LENGTH = 32;

export type SetExternalSubtitleAiRequest = {
  type: 'SET_EXTERNAL_SUBTITLE_AI';
  /** '' = follow the AI tab's provider, else a known provider id. */
  provider: string;
  /** '' = the provider's suggestion. */
  model: string;
  /** '' = the model's default level. */
  effort: string;
};

export type ExternalSubtitleAiCatalogRequest = {
  type: 'EXTERNAL_SUBTITLE_AI_CATALOG';
  /** Resolved provider id (a preset id or `manual`). */
  provider: string;
};

export type ExternalSubtitleAiCatalogResponse =
  | { ok: true; models: AiModel[] }
  | { ok: false; error: string };

function isControlFree(value: string): boolean {
  return !/[\u0000-\u001f\u007f]/.test(value);
}

export function isSetExternalSubtitleAiRequest(
  value: unknown,
): value is SetExternalSubtitleAiRequest {
  if (!isRecord(value) || value.type !== 'SET_EXTERNAL_SUBTITLE_AI') {
    return false;
  }
  if (typeof value.provider !== 'string' || typeof value.model !== 'string') {
    return false;
  }
  if (typeof value.effort !== 'string') {
    return false;
  }
  const provider = value.provider.trim();
  if (
    provider !== value.provider ||
    (provider !== '' && getAiProvider(provider) === null)
  ) {
    return false;
  }
  const model = value.model.trim();
  if (
    model.length > EXTERNAL_SUBTITLE_AI_MODEL_MAX_LENGTH ||
    !isControlFree(value.model)
  ) {
    return false;
  }
  const effort = value.effort.trim();
  if (
    effort !== value.effort ||
    effort.length > EXTERNAL_SUBTITLE_AI_EFFORT_MAX_LENGTH ||
    !/^[A-Za-z0-9_.-]*$/.test(effort)
  ) {
    return false;
  }
  return true;
}

export function isExternalSubtitleAiCatalogRequest(
  value: unknown,
): value is ExternalSubtitleAiCatalogRequest {
  return (
    isRecord(value) &&
    value.type === 'EXTERNAL_SUBTITLE_AI_CATALOG' &&
    typeof value.provider === 'string' &&
    getAiProvider(value.provider) !== null
  );
}

function isAiModel(value: unknown): value is AiModel {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.name === 'string' &&
    typeof value.providerId === 'string' &&
    typeof value.baseUrl === 'string' &&
    Array.isArray(value.efforts) &&
    value.efforts.every((effort) => typeof effort === 'string') &&
    (value.inputPrice === null ||
      (typeof value.inputPrice === 'number' &&
        Number.isFinite(value.inputPrice))) &&
    (value.outputPrice === null ||
      (typeof value.outputPrice === 'number' &&
        Number.isFinite(value.outputPrice)))
  );
}

export function isExternalSubtitleAiCatalogResponse(
  value: unknown,
): value is ExternalSubtitleAiCatalogResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok === true) {
    return Array.isArray(value.models) && value.models.every(isAiModel);
  }
  return (
    value.ok === false &&
    typeof value.error === 'string' &&
    value.error.length > 0
  );
}
