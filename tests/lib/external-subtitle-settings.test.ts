import { describe, expect, it } from 'vitest';

import {
  EXTERNAL_SUBTITLE_AI_EFFORT_MAX_LENGTH,
  EXTERNAL_SUBTITLE_AI_MODEL_MAX_LENGTH,
  EXTERNAL_SUBTITLE_KEY_MAX_LENGTH,
  EXTERNAL_SUBTITLE_SETTINGS_REQUEST,
  isClearExternalSubtitleKeyRequest,
  isExternalSubtitleAiCatalogRequest,
  isExternalSubtitleAiCatalogResponse,
  isExternalSubtitleSettings,
  isExternalSubtitleSettingsMessage,
  isExternalSubtitleSettingsRequest,
  isExternalSubtitleSettingsResponse,
  isExternalSubtitleUpdateResponse,
  isSetExternalSubtitleAiRequest,
  isSetExternalSubtitleBottomPercentRequest,
  isSetExternalSubtitleEnabledRequest,
  isSetExternalSubtitleKeyRequest,
  isSetExternalSubtitleStyleRequest,
  pickExternalSubtitleAiSettings,
  pickExternalSubtitleSettings,
  sameExternalSubtitleSettings,
  type ExternalSubtitleSettings,
} from '@/lib/external-subtitle-settings';
import {
  DEFAULT_EXTERNAL_SUBTITLE_STYLE,
  createDefaultPageSubtitleStyle,
} from '@/lib/page-subtitle-style';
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

  it('falls back to the independent 125% external style defaults when the style is missing', () => {
    const settings = pickExternalSubtitleSettings({
      ...DEFAULT_SETTINGS,
      externalSubtitleStyle: undefined as never,
    });
    expect(settings.style).toEqual(DEFAULT_EXTERNAL_SUBTITLE_STYLE);
    expect(settings.style.en.sizePercent).toBe(125);
    expect(settings.style.vi.sizePercent).toBe(125);
    expect(settings.style).not.toBe(DEFAULT_EXTERNAL_SUBTITLE_STYLE);
    expect(settings.style.en).not.toBe(DEFAULT_EXTERNAL_SUBTITLE_STYLE.en);
    expect(DEFAULT_SETTINGS.pageSubtitleStyle.en.sizePercent).toBe(100);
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

  it('carries the external bottom percent default and validates its broadcast shape', () => {
    const defaultSlice = pickExternalSubtitleSettings(DEFAULT_SETTINGS);
    expect(defaultSlice.bottomPercent).toBe(0);

    const custom = pickExternalSubtitleSettings({
      ...DEFAULT_SETTINGS,
      externalSubtitleBottomPercent: 25,
    });
    expect(custom.bottomPercent).toBe(25);
    expect(isExternalSubtitleSettings(custom)).toBe(true);
    expect(isExternalSubtitleSettings({ ...custom, bottomPercent: -1 })).toBe(
      false,
    );
    expect(isExternalSubtitleSettings({ ...custom, bottomPercent: 51 })).toBe(
      false,
    );
    expect(isExternalSubtitleSettings({ ...custom, bottomPercent: 1.5 })).toBe(
      false,
    );
    expect(
      pickExternalSubtitleSettings({
        ...DEFAULT_SETTINGS,
        externalSubtitleBottomPercent: undefined as never,
      }).bottomPercent,
    ).toBe(0);
    expect(
      pickExternalSubtitleSettings({
        ...DEFAULT_SETTINGS,
        externalSubtitleBottomPercent: 80,
      }).bottomPercent,
    ).toBe(50);
    expect(sameExternalSubtitleSettings(custom, defaultSlice)).toBe(false);
    expect(
      sameExternalSubtitleSettings(custom, {
        ...custom,
        bottomPercent: 26,
      }),
    ).toBe(false);

    expect(
      isSetExternalSubtitleBottomPercentRequest({
        type: 'SET_EXTERNAL_SUBTITLE_BOTTOM_PERCENT',
        bottomPercent: 0,
      }),
    ).toBe(true);
    expect(
      isSetExternalSubtitleBottomPercentRequest({
        type: 'SET_EXTERNAL_SUBTITLE_BOTTOM_PERCENT',
        bottomPercent: 50,
      }),
    ).toBe(true);
    for (const bad of [-1, 51, 1.5, '25', undefined]) {
      expect(
        isSetExternalSubtitleBottomPercentRequest({
          type: 'SET_EXTERNAL_SUBTITLE_BOTTOM_PERCENT',
          bottomPercent: bad,
        }),
      ).toBe(false);
    }
    expect(
      isSetExternalSubtitleBottomPercentRequest({
        type: 'SET_EXTERNAL_SUBTITLE_STYLE',
        bottomPercent: 10,
      }),
    ).toBe(false);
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
    expect(
      sameExternalSubtitleSettings(settings, {
        ...settings,
        ai: { ...settings.ai, signature: 'other' },
      }),
    ).toBe(false);
  });

  it('picks the dedicated Dịch AI slice for the external provider', () => {
    const base = {
      ...DEFAULT_SETTINGS,
      aiProvider: 'gemini',
      aiModel: 'gemini-3.5-flash-lite',
      aiManualBaseUrl: 'https://api.example.com/v1',
    };
    const follow = pickExternalSubtitleAiSettings(base, true);
    expect(follow).toMatchObject({
      configured: true,
      provider: 'gemini',
      providerLabel: 'Google Gemini',
      providerChoice: '',
      keyConfigured: true,
      needsKey: false,
      manualConfigured: true,
    });
    expect(follow.signature).toContain('gemini');
    expect(
      pickExternalSubtitleAiSettings(base, false),
    ).toMatchObject({ configured: false, keyConfigured: false, needsKey: true });

    const pinned = pickExternalSubtitleAiSettings(
      {
        ...base,
        aiExternalSubtitleProvider: 'opencode-go',
        aiExternalSubtitleModel: 'glm-5.3',
        aiExternalSubtitleEffort: 'high',
      },
      true,
    );
    expect(pinned).toMatchObject({
      configured: true,
      provider: 'opencode-go',
      providerLabel: 'OpenCode Go',
      providerChoice: 'opencode-go',
      modelChoice: 'glm-5.3',
      effortChoice: 'high',
      needsKey: false,
    });

    const manual = pickExternalSubtitleAiSettings(
      {
        ...base,
        aiExternalSubtitleProvider: 'manual',
        aiExternalSubtitleModel: 'local-model',
      },
      false,
    );
    expect(manual).toMatchObject({
      configured: true,
      provider: 'manual',
      keyConfigured: false,
      needsKey: false,
    });
    expect(
      pickExternalSubtitleAiSettings(
        {
          ...base,
          aiExternalSubtitleProvider: 'manual',
          aiExternalSubtitleModel: '',
        },
        false,
      ).configured,
    ).toBe(false);
    expect(
      pickExternalSubtitleAiSettings(
        { ...base, aiManualBaseUrl: '' },
        false,
      ).manualConfigured,
    ).toBe(false);
  });

  it('guards the dedicated Dịch AI update and catalog messages', () => {
    expect(
      isSetExternalSubtitleAiRequest({
        type: 'SET_EXTERNAL_SUBTITLE_AI',
        provider: '',
        model: '',
        effort: '',
      }),
    ).toBe(true);
    expect(
      isSetExternalSubtitleAiRequest({
        type: 'SET_EXTERNAL_SUBTITLE_AI',
        provider: 'opencode-go',
        model: 'glm-5.3',
        effort: 'high',
      }),
    ).toBe(true);
    expect(
      isSetExternalSubtitleAiRequest({
        type: 'SET_EXTERNAL_SUBTITLE_AI',
        provider: 'manual',
        model: 'local-model',
        effort: '',
      }),
    ).toBe(true);
    for (const bad of [
      { provider: 'retired', model: '', effort: '' },
      { provider: ' gemini', model: '', effort: '' },
      { provider: '', model: 'x'.repeat(EXTERNAL_SUBTITLE_AI_MODEL_MAX_LENGTH + 1), effort: '' },
      { provider: '', model: 'bad\nmodel', effort: '' },
      { provider: '', model: '', effort: 'high ' },
      { provider: '', model: '', effort: 'x'.repeat(EXTERNAL_SUBTITLE_AI_EFFORT_MAX_LENGTH + 1) },
      { provider: '', model: 7, effort: '' },
    ]) {
      expect(
        isSetExternalSubtitleAiRequest({
          type: 'SET_EXTERNAL_SUBTITLE_AI',
          ...bad,
        }),
      ).toBe(false);
    }
    expect(
      isSetExternalSubtitleAiRequest({
        type: 'SET_EXTERNAL_SUBTITLE_STYLE',
        provider: '',
        model: '',
        effort: '',
      }),
    ).toBe(false);

    expect(
      isExternalSubtitleAiCatalogRequest({
        type: 'EXTERNAL_SUBTITLE_AI_CATALOG',
        provider: 'gemini',
      }),
    ).toBe(true);
    expect(
      isExternalSubtitleAiCatalogRequest({
        type: 'EXTERNAL_SUBTITLE_AI_CATALOG',
        provider: 'manual',
      }),
    ).toBe(true);
    expect(
      isExternalSubtitleAiCatalogRequest({
        type: 'EXTERNAL_SUBTITLE_AI_CATALOG',
        provider: 'retired',
      }),
    ).toBe(false);
    expect(
      isExternalSubtitleAiCatalogRequest({ type: 'EXTERNAL_SUBTITLE_AI_CATALOG' }),
    ).toBe(false);

    const models = [
      {
        id: 'gemini-3.5-flash-lite',
        name: 'Gemini 3.5 Flash-Lite',
        providerId: 'gemini',
        efforts: ['low', 'medium', 'high'],
        baseUrl: 'https://example.com/v1',
        inputPrice: 0.3,
        outputPrice: 2.5,
      },
    ];
    expect(isExternalSubtitleAiCatalogResponse({ ok: true, models })).toBe(
      true,
    );
    expect(isExternalSubtitleAiCatalogResponse({ ok: true, models: [] })).toBe(
      true,
    );
    expect(
      isExternalSubtitleAiCatalogResponse({
        ok: true,
        models: [{ ...models[0], efforts: [1] }],
      }),
    ).toBe(false);
    expect(
      isExternalSubtitleAiCatalogResponse({ ok: false, error: 'network' }),
    ).toBe(true);
    expect(isExternalSubtitleAiCatalogResponse({ ok: false, error: '' })).toBe(
      false,
    );
  });

  it('requires a valid Dịch AI slice inside the settings slice', () => {
    const settings = sample();
    expect(settings.ai.provider).toBe('gemini');
    expect(isExternalSubtitleSettings(settings)).toBe(true);
    expect(
      isExternalSubtitleSettings({ ...settings, ai: undefined }),
    ).toBe(false);
    expect(
      isExternalSubtitleSettings({
        ...settings,
        ai: { ...settings.ai, needsKey: 'yes' },
      }),
    ).toBe(false);
  });
});
