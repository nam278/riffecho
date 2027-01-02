import { describe, expect, it } from 'vitest';

import {
  EXTERNAL_SUBTITLE_KEY_MAX_LENGTH,
  EXTERNAL_SUBTITLE_SETTINGS_REQUEST,
  isClearExternalSubtitleKeyRequest,
  isExternalSubtitleSettings,
  isExternalSubtitleSettingsMessage,
  isExternalSubtitleSettingsRequest,
  isExternalSubtitleSettingsResponse,
  isExternalSubtitleUpdateResponse,
  isSetExternalSubtitleEnabledRequest,
  isSetExternalSubtitleKeyRequest,
  isSetExternalSubtitleStyleRequest,
  pickExternalSubtitleSettings,
  sameExternalSubtitleSettings,
  type ExternalSubtitleSettings,
} from '@/lib/external-subtitle-settings';
import { createDefaultPageSubtitleStyle } from '@/lib/page-subtitle-style';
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
    expect(settings.style).toEqual(DEFAULT_SETTINGS.externalSubtitleStyle);
    expect(settings.style).not.toBe(DEFAULT_SETTINGS.externalSubtitleStyle);
    expect(settings.style.en).not.toBe(DEFAULT_SETTINGS.externalSubtitleStyle.en);
    expect(settings.lookup.lookupEnabled).toBe(false);
    expect(settings.lookup.lookupPage).toBe(true);
    expect(settings.lookup.aiSignature).toBe('sig');
    expect(settings.lookup.aiConfigured).toBe(true);
    expect(settings.lookup.pauseVideoOnLookup).toBe(
      DEFAULT_SETTINGS.pauseVideoOnLookup,
    );
  });

  it('reads the external subtitle style instead of the YouTube page style', () => {
    const settings = pickExternalSubtitleSettings({
      ...DEFAULT_SETTINGS,
      pageSubtitleStyle: {
        ...DEFAULT_SETTINGS.pageSubtitleStyle,
        en: { ...DEFAULT_SETTINGS.pageSubtitleStyle.en, fontWeight: 900 },
      },
      externalSubtitleStyle: {
        ...DEFAULT_SETTINGS.externalSubtitleStyle,
        en: { ...DEFAULT_SETTINGS.externalSubtitleStyle.en, fontFamily: 'serif' },
      },
    });

    expect(settings.style.en.fontFamily).toBe('serif');
    expect(settings.style.en.fontWeight).toBe(700);
    expect(settings.style).not.toBe(DEFAULT_SETTINGS.externalSubtitleStyle);
    expect(settings.style.en).not.toBe(DEFAULT_SETTINGS.externalSubtitleStyle.en);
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

  it('guards the popover settings update requests', () => {
    const style = createDefaultPageSubtitleStyle();
    expect(
      isSetExternalSubtitleEnabledRequest({
        type: 'SET_EXTERNAL_SUBTITLE_ENABLED',
        enabled: false,
      }),
    ).toBe(true);
    expect(
      isSetExternalSubtitleEnabledRequest({
        type: 'SET_EXTERNAL_SUBTITLE_ENABLED',
        enabled: 'no',
      }),
    ).toBe(false);
    expect(
      isSetExternalSubtitleEnabledRequest({
        type: 'GET_EXTERNAL_SUBTITLE_SETTINGS',
      }),
    ).toBe(false);

    expect(
      isSetExternalSubtitleStyleRequest({
        type: 'SET_EXTERNAL_SUBTITLE_STYLE',
        style,
      }),
    ).toBe(true);
    expect(
      isSetExternalSubtitleStyleRequest({
        type: 'SET_EXTERNAL_SUBTITLE_STYLE',
        style: { ...style, vi: { ...style.vi, fontWeight: 200 } },
      }),
    ).toBe(false);
    expect(
      isSetExternalSubtitleStyleRequest({
        type: 'SET_EXTERNAL_SUBTITLE_STYLE',
        style: { en: style.en },
      }),
    ).toBe(false);
    expect(
      isSetExternalSubtitleStyleRequest({
        type: 'SET_EXTERNAL_SUBTITLE_STYLE',
      }),
    ).toBe(false);

    expect(
      isSetExternalSubtitleKeyRequest({
        type: 'SET_EXTERNAL_SUBTITLE_KEY',
        provider: 'subdl',
        key: '  test-subdl-key  ',
      }),
    ).toBe(true);
    expect(
      isSetExternalSubtitleKeyRequest({
        type: 'SET_EXTERNAL_SUBTITLE_KEY',
        provider: 'opensubtitles',
        key: 'test-os-key',
      }),
    ).toBe(true);
    expect(
      isSetExternalSubtitleKeyRequest({
        type: 'SET_EXTERNAL_SUBTITLE_KEY',
        provider: 'mysubs',
        key: 'test-key',
      }),
    ).toBe(false);
    expect(
      isSetExternalSubtitleKeyRequest({
        type: 'SET_EXTERNAL_SUBTITLE_KEY',
        provider: 'subdl',
        key: '   ',
      }),
    ).toBe(false);
    expect(
      isSetExternalSubtitleKeyRequest({
        type: 'SET_EXTERNAL_SUBTITLE_KEY',
        provider: 'subdl',
        key: 'x'.repeat(EXTERNAL_SUBTITLE_KEY_MAX_LENGTH + 1),
      }),
    ).toBe(false);

    expect(
      isClearExternalSubtitleKeyRequest({
        type: 'CLEAR_EXTERNAL_SUBTITLE_KEY',
        provider: 'opensubtitles',
      }),
    ).toBe(true);
    expect(
      isClearExternalSubtitleKeyRequest({
        type: 'CLEAR_EXTERNAL_SUBTITLE_KEY',
        provider: 'unknown',
      }),
    ).toBe(false);

    expect(isExternalSubtitleUpdateResponse({ ok: true })).toBe(true);
    expect(
      isExternalSubtitleUpdateResponse({ ok: false, error: 'invalid' }),
    ).toBe(true);
    expect(
      isExternalSubtitleUpdateResponse({ ok: false, error: 'unavailable' }),
    ).toBe(true);
    expect(
      isExternalSubtitleUpdateResponse({ ok: false, error: 'nope' }),
    ).toBe(false);
    expect(isExternalSubtitleUpdateResponse({ ok: true, key: 'x' })).toBe(true);
    expect(isExternalSubtitleUpdateResponse(null)).toBe(false);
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
