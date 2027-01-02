import { describe, expect, it } from 'vitest';

import {
  EXTERNAL_SUBTITLE_SETTINGS_REQUEST,
  isExternalSubtitleSettings,
  isExternalSubtitleSettingsMessage,
  isExternalSubtitleSettingsRequest,
  isExternalSubtitleSettingsResponse,
  pickExternalSubtitleSettings,
  sameExternalSubtitleSettings,
  type ExternalSubtitleSettings,
} from '@/lib/external-subtitle-settings';
import { DEFAULT_SETTINGS } from '@/lib/storage';

function sample(): ExternalSubtitleSettings {
  return pickExternalSubtitleSettings(
    {
      ...DEFAULT_SETTINGS,
      externalSubtitle: false,
      theme: 'dark',
      themeStyle: 'studio',
      lookupEnabled: false,
      lookupSelection: false,
      lookupPage: true,
    },
    'sig',
    true,
  );
}

describe('external subtitle settings slice', () => {
  it('picks the fields the page surface needs and clones the style', () => {
    const settings = sample();
    expect(settings.enabled).toBe(false);
    expect(settings.theme).toBe('dark');
    expect(settings.themeStyle).toBe('studio');
    expect(settings.style).toEqual(DEFAULT_SETTINGS.pageSubtitleStyle);
    expect(settings.style).not.toBe(DEFAULT_SETTINGS.pageSubtitleStyle);
    expect(settings.style.en).not.toBe(DEFAULT_SETTINGS.pageSubtitleStyle.en);
    expect(settings.lookup.lookupEnabled).toBe(false);
    expect(settings.lookup.lookupPage).toBe(true);
    expect(settings.lookup.aiSignature).toBe('sig');
    expect(settings.lookup.aiConfigured).toBe(true);
    expect(settings.lookup.pauseVideoOnLookup).toBe(
      DEFAULT_SETTINGS.pauseVideoOnLookup,
    );
  });

  it('guards the request, response and live update shapes', () => {
    const settings = sample();
    expect(EXTERNAL_SUBTITLE_SETTINGS_REQUEST.type).toBe(
      'GET_EXTERNAL_SUBTITLE_SETTINGS',
    );
    expect(
      isExternalSubtitleSettingsRequest({
        type: 'GET_EXTERNAL_SUBTITLE_SETTINGS',
      }),
    ).toBe(true);
    expect(
      isExternalSubtitleSettingsRequest({ type: 'GET_LOOKUP_SETTINGS' }),
    ).toBe(false);
    expect(isExternalSubtitleSettings(settings)).toBe(true);
    expect(isExternalSubtitleSettings({ ...settings, enabled: 'yes' })).toBe(
      false,
    );
    expect(isExternalSubtitleSettings({ ...settings, themeStyle: 'noir' })).toBe(
      false,
    );
    expect(
      isExternalSubtitleSettingsResponse({ ok: true, settings }),
    ).toBe(true);
    expect(
      isExternalSubtitleSettingsResponse({ ok: false, error: 'unavailable' }),
    ).toBe(true);
    expect(isExternalSubtitleSettingsResponse({ ok: true, settings: {} })).toBe(
      false,
    );
    expect(
      isExternalSubtitleSettingsMessage({
        type: 'EXTERNAL_SUBTITLE_SETTINGS_CHANGED',
        settings,
      }),
    ).toBe(true);
    expect(
      isExternalSubtitleSettingsMessage({
        type: 'EXTERNAL_SUBTITLE_SETTINGS_CHANGED',
        settings: { ...settings, style: null },
      }),
    ).toBe(false);
  });

  it('carries per-provider key presence without ever exposing the keys', () => {
    const settings = pickExternalSubtitleSettings(
      { ...DEFAULT_SETTINGS, externalSubtitle: false },
      'sig',
      true,
      { subdl: true, opensubtitles: false },
    );
    expect(settings.providers).toEqual({
      subdl: true,
      opensubtitles: false,
    });
    expect(settings).not.toHaveProperty('subdlKey');
    expect(settings).not.toHaveProperty('opensubtitlesKey');
    expect(JSON.stringify(settings)).not.toContain('keyValue');
    expect(isExternalSubtitleSettings(settings)).toBe(true);
    expect(
      isExternalSubtitleSettings({ ...settings, providers: { subdl: 'yes' } }),
    ).toBe(false);
    expect(
      sameExternalSubtitleSettings(settings, {
        ...settings,
        providers: { subdl: false, opensubtitles: false },
      }),
    ).toBe(false);
  });

  it('compares every slice field, including the nested style and lookup', () => {
    const settings = sample();
    expect(sameExternalSubtitleSettings(settings, sample())).toBe(true);
    expect(
      sameExternalSubtitleSettings(settings, {
        ...settings,
        enabled: !settings.enabled,
      }),
    ).toBe(false);
    expect(
      sameExternalSubtitleSettings(settings, {
        ...settings,
        theme: 'light',
      }),
    ).toBe(false);
    expect(
      sameExternalSubtitleSettings(settings, {
        ...settings,
        style: {
          ...settings.style,
          en: { ...settings.style.en, fontWeight: 900 },
        },
      }),
    ).toBe(false);
    expect(
      sameExternalSubtitleSettings(settings, {
        ...settings,
        lookup: { ...settings.lookup, aiConfigured: false },
      }),
    ).toBe(false);
  });
});
