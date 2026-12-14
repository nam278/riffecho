/**
 * The settings slice the page-wide lookup needs. `chrome.storage.local` is
 * restricted to trusted extension contexts, so content scripts cannot read the
 * index directly (design spec §9/§16). The background reads the index and
 * relays this slice over runtime messages instead.
 */

import type { Settings } from './storage';
import { isThemeStyle } from './theme';
import { isTranslationSource } from './translation';

export type PageLookupSettings = Pick<
  Settings,
  | 'lookupEnabled'
  | 'lookupSelection'
  | 'lookupDoubleClick'
  | 'lookupAutoOpen'
  | 'lookupPage'
  | 'pauseVideoOnLookup'
  | 'theme'
  | 'themeStyle'
  | 'translationEnabled'
  | 'translationSource'
  | 'preferAiOverOnDevice'
> & {
  /**
   * Provider/model/effort/key fingerprint. The content script cannot read the
   * AI key, so the background computes this and a change busts the lookup cache.
   */
  aiSignature: string;
  /**
   * Whether a usable AI provider is configured (#236). A content script
   * cannot read the key, so the background decides this with the same
   * key-presence probe the panel uses (manual endpoint + Model ID counts;
   * no catalog fetch). Only used to offer the sentence explanation card.
   */
  aiConfigured: boolean;
};

export type LookupSettingsRequest = { type: 'GET_LOOKUP_SETTINGS' };

export type LookupSettingsMessage = {
  type: 'LOOKUP_SETTINGS_CHANGED';
  settings: PageLookupSettings;
};

export type LookupSettingsResponse =
  | { ok: true; settings: PageLookupSettings }
  | { ok: false; error: 'unavailable' };

export const LOOKUP_SETTINGS_REQUEST: LookupSettingsRequest = {
  type: 'GET_LOOKUP_SETTINGS',
};

const PAGE_LOOKUP_FIELDS = [
  'lookupEnabled',
  'lookupSelection',
  'lookupDoubleClick',
  'lookupAutoOpen',
  'lookupPage',
  'pauseVideoOnLookup',
  'theme',
  'themeStyle',
  'translationEnabled',
  'translationSource',
  'preferAiOverOnDevice',
  'aiSignature',
  'aiConfigured',
] as const satisfies readonly (keyof PageLookupSettings)[];

export function pickPageLookupSettings(
  settings: Settings,
  aiSignature = '',
  aiConfigured = false,
): PageLookupSettings {
  return {
    lookupEnabled: settings.lookupEnabled,
    lookupSelection: settings.lookupSelection,
    lookupDoubleClick: settings.lookupDoubleClick,
    lookupAutoOpen: settings.lookupAutoOpen,
    lookupPage: settings.lookupPage,
    pauseVideoOnLookup: settings.pauseVideoOnLookup,
    theme: settings.theme,
    themeStyle: settings.themeStyle,
    translationEnabled: settings.translationEnabled,
    translationSource: settings.translationSource,
    preferAiOverOnDevice: settings.preferAiOverOnDevice,
    aiSignature,
    aiConfigured,
  };
}

/**
 * Fingerprint the AI configuration that can change a lookup gloss: provider,
 * model, effort and whether a key exists. The panel derives the same idea from
 * its live `revision`; the page paths get this value from the background
 * because content scripts cannot read the key.
 */
export function lookupAiSignature(
  settings: Pick<
    Settings,
    'aiProvider' | 'aiModel' | 'aiEffort' | 'aiManualBaseUrl'
  >,
  keyConfigured: boolean,
): string {
  return [
    settings.aiProvider,
    settings.aiModel,
    settings.aiEffort,
    settings.aiManualBaseUrl,
    keyConfigured ? 'key' : 'no-key',
  ].join('|');
}

export function isPageLookupEnabled(settings: PageLookupSettings): boolean {
  return settings.lookupEnabled && settings.lookupPage;
}

export function isLookupSettingsRequest(
  value: unknown,
): value is LookupSettingsRequest {
  return isRecord(value) && value.type === 'GET_LOOKUP_SETTINGS';
}

export function isLookupSettingsResponse(
  value: unknown,
): value is LookupSettingsResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok === true) {
    return isPageLookupSettings(value.settings);
  }
  return value.ok === false && value.error === 'unavailable';
}

export function isLookupSettingsMessage(
  value: unknown,
): value is LookupSettingsMessage {
  return (
    isRecord(value) &&
    value.type === 'LOOKUP_SETTINGS_CHANGED' &&
    isPageLookupSettings(value.settings)
  );
}

export function isPageLookupSettings(
  value: unknown,
): value is PageLookupSettings {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.lookupEnabled === 'boolean' &&
    typeof value.lookupSelection === 'boolean' &&
    typeof value.lookupDoubleClick === 'boolean' &&
    typeof value.lookupAutoOpen === 'boolean' &&
    typeof value.lookupPage === 'boolean' &&
    typeof value.pauseVideoOnLookup === 'boolean' &&
    (value.theme === 'light' ||
      value.theme === 'dark' ||
      value.theme === 'system') &&
    isThemeStyle(value.themeStyle) &&
    typeof value.translationEnabled === 'boolean' &&
    isTranslationSource(value.translationSource) &&
    typeof value.preferAiOverOnDevice === 'boolean' &&
    typeof value.aiSignature === 'string' &&
    typeof value.aiConfigured === 'boolean'
  );
}

export function samePageLookupSettings(
  left: PageLookupSettings,
  right: PageLookupSettings,
): boolean {
  return PAGE_LOOKUP_FIELDS.every((field) => left[field] === right[field]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
