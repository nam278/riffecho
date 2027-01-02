/**
 * Settings slice for the external-subtitle content script (issue #282).
 *
 * Content scripts cannot read `chrome.storage.local` (the area is restricted
 * to trusted extension contexts), so the background reads the index, probes
 * AI configuration and relays this slice over runtime messages, broadcasting
 * it whenever the index or an AI key changes. Pure and Chrome-free.
 */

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
  isPageSubtitleStyle,
  samePageSubtitleStyle,
  type PageSubtitleStyle,
} from './page-subtitle-style';
import type { Settings, ThemeMode, ThemeStyle } from './storage';
import { isThemeStyle } from './theme';

export type ExternalSubtitleSettings = {
  /** `Settings.externalSubtitle`; the master on/off switch. */
  enabled: boolean;
  theme: ThemeMode;
  themeStyle: ThemeStyle;
  /** Independent external-subtitle style; overlay always resolves in-video. */
  style: PageSubtitleStyle;
  /** Same lookup slice the page-wide overlay and page subtitle use. */
  lookup: PageLookupSettings;
  /** Key presence only; the keys themselves never leave the background. */
  providers: ExternalSubtitleProviderKeys;
};

export type ExternalSubtitleProviderKeys = {
  subdl: boolean;
  opensubtitles: boolean;
};

export function pickExternalSubtitleSettings(
  settings: Settings,
  aiSignature = '',
  aiConfigured = false,
  providers: Partial<ExternalSubtitleProviderKeys> = {},
): ExternalSubtitleSettings {
  return {
    enabled: settings.externalSubtitle,
    theme: settings.theme,
    themeStyle: settings.themeStyle,
    style: {
      en: { ...settings.externalSubtitleStyle.en },
      vi: { ...settings.externalSubtitleStyle.vi },
      background: { ...settings.externalSubtitleStyle.background },
    },
    lookup: pickPageLookupSettings(settings, aiSignature, aiConfigured),
    providers: {
      subdl: providers.subdl === true,
      opensubtitles: providers.opensubtitles === true,
    },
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
    isPageLookupSettings(value.lookup) &&
    isRecord(value.providers) &&
    typeof value.providers.subdl === 'boolean' &&
    typeof value.providers.opensubtitles === 'boolean'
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
    samePageLookupSettings(left.lookup, right.lookup) &&
    left.providers.subdl === right.providers.subdl &&
    left.providers.opensubtitles === right.providers.opensubtitles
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
