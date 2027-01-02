import { describe, expect, it } from 'vitest';

import {
  EXTERNAL_SUBTITLE_FILTER_OPTIONS,
  EXTERNAL_SUBTITLE_LANGUAGES,
  EXTERNAL_SUBTITLE_PROVIDER_LABELS,
  EXTERNAL_SUBTITLE_PROVIDER_SHORT_LABELS,
  EXTERNAL_SUBTITLE_PROVIDERS,
  buildCinemetaSearchUrl,
  buildMySubsSearchUrl,
  buildMySubsSubtitlesUrl,
  buildOpenSubtitlesSearchUrl,
  buildOpenSubtitlesV3Url,
  buildSubdlSearchUrl,
  chooseExternalSubtitleSearchTab,
  classifyOpenSubtitlesHttpError,
  currentExternalSubtitleSearchTab,
  externalSubtitleDownloadFileName,
  externalSubtitleFilterUiCodes,
  externalSubtitleLanguageCodeFor,
  externalSubtitleLanguageCodesFor,
  externalSubtitleLanguageLabel,
  externalSubtitleNormalizeLanguage,
  externalSubtitleProviderErrorCopy,
  externalSubtitleProviderStatusCopy,
  externalSubtitleProviderTabIndicator,
  externalSubtitleSearchGroups,
  initialExternalSubtitleSearchTab,
  initialExternalSubtitleSearchTabState,
  isDeclaredExternalSubtitleHost,
  isExternalSubtitleDownloadRequest,
  isExternalSubtitleDownloadResponse,
  isExternalSubtitleKeyStorageKey,
  isExternalSubtitleSearchRequest,
  isExternalSubtitleSearchResponse,
  isExternalSubtitleSearchResult,
  normalizeExternalSubtitleLanguageFilter,
  parseMySubsSubtitlesResponse,
  parseOpenSubtitlesSearchResponse,
  parseOpenSubtitlesV3Response,
  parseSubdlSearchResponse,
  pickCinemetaImdbId,
  pickMySubsTitle,
  type ExternalSubtitleSearchResult,
} from '@/lib/external-subtitle-providers';

function sampleResult(
  overrides: Partial<ExternalSubtitleSearchResult> = {},
): ExternalSubtitleSearchResult {
  return {
    provider: 'mysubs',
    id: 'mysubs:10977',
    name: 'inception.en.10977.srt',
    language: 'en',
    downloads: 32,
    url: 'https://mysubs.org/s/10977.srt',
    fileName: 'inception.en.10977.srt',
    format: 'srt',
    ...overrides,
  };
}

describe('external subtitle language filters', () => {
  it('defaults to EN + VI and maps codes per provider', () => {
    expect(normalizeExternalSubtitleLanguageFilter(undefined)).toBe('en-vi');
    expect(normalizeExternalSubtitleLanguageFilter('bogus')).toBe('en-vi');
    expect(normalizeExternalSubtitleLanguageFilter('all')).toBe('all');
    expect(externalSubtitleFilterUiCodes('en-vi')).toEqual(['en', 'vi']);
    expect(externalSubtitleFilterUiCodes('all')).toBeNull();
    expect(externalSubtitleFilterUiCodes('fr')).toEqual(['fr']);

    expect(externalSubtitleLanguageCodeFor('subdl', 'en')).toBe('EN');
    expect(externalSubtitleLanguageCodeFor('subdl', 'vi')).toBe('VI');
    expect(externalSubtitleLanguageCodeFor('opensubtitles', 'en')).toBe('en');
    expect(externalSubtitleLanguageCodeFor('mysubs', 'vi')).toBe('vi');
    expect(externalSubtitleLanguageCodeFor('opensubtitles-v3', 'en')).toBe('eng');
    expect(externalSubtitleLanguageCodeFor('opensubtitles-v3', 'vi')).toBe('vie');

    expect(externalSubtitleLanguageCodesFor('subdl', 'en-vi')).toEqual([
      'EN',
      'VI',
    ]);
    expect(
      externalSubtitleLanguageCodesFor('opensubtitles-v3', 'en-vi'),
    ).toEqual(['eng', 'vie']);
    expect(externalSubtitleLanguageCodesFor('mysubs', 'all')).toBeNull();
  });

  it('normalizes provider language codes back to UI codes', () => {
    expect(externalSubtitleNormalizeLanguage('subdl', 'EN')).toBe('en');
    expect(externalSubtitleNormalizeLanguage('opensubtitles', 'vi')).toBe('vi');
    expect(externalSubtitleNormalizeLanguage('opensubtitles-v3', 'eng')).toBe(
      'en',
    );
    expect(externalSubtitleNormalizeLanguage('opensubtitles-v3', 'vie')).toBe(
      'vi',
    );
    expect(externalSubtitleNormalizeLanguage('mysubs', 'PT-BR')).toBe('pt');
    expect(externalSubtitleLanguageLabel('en')).toBe('Tiếng Anh');
    expect(externalSubtitleLanguageLabel('vi')).toBe('Tiếng Việt');
    expect(externalSubtitleLanguageLabel('xx')).toBe('XX');
  });

  it('offers All, the EN + VI default and common languages', () => {
    expect(EXTERNAL_SUBTITLE_FILTER_OPTIONS[0]).toEqual({
      value: 'en-vi',
      label: 'EN + VI',
    });
    expect(EXTERNAL_SUBTITLE_FILTER_OPTIONS[1]).toEqual({
      value: 'all',
      label: 'Tất cả',
    });
    expect(EXTERNAL_SUBTITLE_LANGUAGES.map((entry) => entry.code)).toContain(
      'vi',
    );
    expect(EXTERNAL_SUBTITLE_PROVIDER_LABELS['opensubtitles-v3']).toBe(
      'OpenSubtitles v3',
    );
    expect(EXTERNAL_SUBTITLE_PROVIDERS).toHaveLength(4);
  });
});

describe('provider URL builders', () => {
  it('builds the SubDL search URL with the documented params', () => {
    const url = new URL(
      buildSubdlSearchUrl({
        query: '  Inception  ',
        filter: 'en-vi',
        apiKey: 'test-key',
      }),
    );
    expect(`${url.origin}${url.pathname}`).toBe(
      'https://api.subdl.com/api/v1/subtitles',
    );
    expect(url.searchParams.get('film_name')).toBe('Inception');
    expect(url.searchParams.get('type')).toBe('movie');
    expect(url.searchParams.get('languages')).toBe('EN,VI');
    expect(url.searchParams.get('unpack')).toBe('1');
    expect(Number(url.searchParams.get('subs_per_page'))).toBeLessThanOrEqual(
      30,
    );
    expect(url.searchParams.get('api_key')).toBe('test-key');

    const all = new URL(
      buildSubdlSearchUrl({ query: 'Inception', filter: 'all', apiKey: 'k' }),
    );
    expect(all.searchParams.has('languages')).toBe(false);
  });

  it('builds OpenSubtitles, MySubs, Cinemeta and v3 URLs', () => {
    const os = new URL(
      buildOpenSubtitlesSearchUrl({ query: 'Inception', filter: 'en-vi' }),
    );
    expect(`${os.origin}${os.pathname}`).toBe(
      'https://api.opensubtitles.com/api/v1/subtitles',
    );
    expect(os.searchParams.get('query')).toBe('Inception');
    expect(os.searchParams.get('type')).toBe('movie');
    expect(os.searchParams.get('languages')).toBe('en,vi');

    const ys = new URL(buildMySubsSearchUrl('Inception'));
    expect(`${ys.origin}${ys.pathname}`).toBe(
      'https://mysubs.org/api/v1/search',
    );
    expect(ys.searchParams.get('q')).toBe('Inception');

    expect(buildMySubsSubtitlesUrl('inception-2010', 'en')).toBe(
      'https://mysubs.org/api/v1/titles/inception-2010/subtitles?lang=en',
    );
    expect(buildMySubsSubtitlesUrl('inception-2010')).toBe(
      'https://mysubs.org/api/v1/titles/inception-2010/subtitles',
    );

    expect(buildCinemetaSearchUrl('Inception')).toBe(
      'https://v3-cinemeta.strem.io/catalog/movie/top/search=Inception.json',
    );
    expect(buildOpenSubtitlesV3Url('tt1375666')).toBe(
      'https://opensubtitles-v3.strem.io/subtitles/movie/tt1375666.json',
    );
  });
});

describe('provider response parsers', () => {
  it('parses SubDL subtitles and unpack_files direct downloads', () => {
    const payload = {
      status: true,
      subtitles: [
        {
          release_name: 'Inception.2010.1080p.BluRay.x264',
          name: 'Inception.2010.1080p.zip',
          language: 'EN',
          url: '/subtitle/3197651-3213944.zip',
          downloads: 1200,
        },
        {
          release_name: 'Inception.2010.720p',
          name: 'Inception.Pack.zip',
          language: 'EN',
          url: '/subtitle/3197652-3213945.zip',
          unpack_files: [
            {
              file_n_id: 'file123',
              name: 'Episode.One.srt',
              release_name: 'Inception.2010.720p.WEB',
              language: 'EN',
              format: 'srt',
              size: 12345,
              url: '/subtitle/3197652-3213945/file123',
            },
            {
              file_n_id: 'file124',
              name: 'Inception.vi.srt',
              release_name: 'Inception.2010.720p.WEB VI',
              language: 'VI',
              format: 'srt',
              url: '/subtitle/3197652-3213945/file124',
            },
            {
              file_n_id: 'file125',
              name: 'Inception.fr.srt',
              release_name: 'Inception.2010.720p.WEB FR',
              language: 'FR',
              format: 'srt',
              url: '/subtitle/3197652-3213945/file125',
            },
          ],
        },
      ],
    };
    const results = parseSubdlSearchResponse(payload, 'en-vi');
    expect(results).toHaveLength(3);
    const zip = results.find((entry) => entry.format === 'zip');
    expect(zip).toMatchObject({
      provider: 'subdl',
      language: 'en',
      url: 'https://dl.subdl.com/subtitle/3197651-3213944.zip',
      fileName: 'Inception.2010.1080p.zip',
      downloads: 1200,
    });
    const direct = results.find(
      (entry) => entry.url === 'https://dl.subdl.com/subtitle/3197652-3213945/file123',
    );
    expect(direct).toMatchObject({
      name: 'Inception.2010.720p.WEB',
      fileName: 'Episode.One.srt',
      format: 'srt',
    });
    expect(results.some((entry) => entry.language === 'fr')).toBe(false);
    // unpack_files replace the parent ZIP result.
    expect(
      results.some(
        (entry) => entry.url === 'https://dl.subdl.com/subtitle/3197652-3213945.zip',
      ),
    ).toBe(false);
  });

  it('skips SubDL entries whose download URL is outside the declared hosts', () => {
    const results = parseSubdlSearchResponse(
      {
        status: true,
        subtitles: [
          {
            release_name: 'Bad',
            name: 'bad.zip',
            language: 'EN',
            url: 'https://evil.example/bad.zip',
          },
        ],
      },
      'en-vi',
    );
    expect(results).toEqual([]);
  });

  it('parses official OpenSubtitles data attributes and file_id', () => {
    const results = parseOpenSubtitlesSearchResponse(
      {
        data: [
          {
            id: '123',
            attributes: {
              language: 'en',
              release: 'Inception.2010.1080p.BluRay',
              download_count: 9876,
              files: [{ file_id: 55, file_name: 'Inception.srt' }],
            },
          },
          {
            id: '124',
            attributes: {
              language: 'fr',
              release: 'Inception.FR',
              download_count: 5,
              files: [{ file_id: 56, file_name: 'Inception.fr.srt' }],
            },
          },
          {
            id: '125',
            attributes: {
              language: 'en',
              release: 'No files',
              download_count: 1,
              files: [],
            },
          },
        ],
      },
      'en-vi',
    );
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      provider: 'opensubtitles',
      id: 'opensubtitles:55',
      name: 'Inception.2010.1080p.BluRay',
      language: 'en',
      downloads: 9876,
      fileId: 55,
      fileName: 'Inception.srt',
      format: 'srt',
    });
  });

  it('picks the matching MySubs title and parses its subtitle URLs', () => {
    const titles = {
      data: [
        { slug: 'the-crack-inception', name: 'The Crack: Inception', year: 2019 },
        { slug: 'inception-2010', name: 'Inception', year: 2010 },
      ],
    };
    expect(pickMySubsTitle(titles, 'Inception')?.slug).toBe('inception-2010');
    expect(pickMySubsTitle(titles, 'inception 2010')?.slug).toBe(
      'inception-2010',
    );
    expect(pickMySubsTitle(titles, 'incept')?.slug).toBe('inception-2010');
    expect(pickMySubsTitle(titles, 'zzzzzz')).toBeNull();

    const results = parseMySubsSubtitlesResponse(
      {
        data: [
          {
            id: 10977,
            language: { code: 'en', name: 'English' },
            title: { slug: 'inception-2010', name: 'Inception', year: 2010 },
            file: {
              name: '2026/05/7089/inception.en.10977.srt',
              size: 118681,
              format: 'srt',
            },
            download_count: 32,
            urls: {
              page: 'http://mysubs.org/subtitles/inception-2010/en',
              srt: 'http://mysubs.org/s/10977.srt',
              vtt: 'http://mysubs.org/s/10977.vtt',
              download: 'http://mysubs.org/dl/10977',
            },
          },
          {
            id: 10978,
            language: { code: 'vi', name: 'Vietnamese' },
            title: { slug: 'inception-2010', name: 'Inception', year: 2010 },
            file: { name: 'inception.vi.10978.vtt', format: 'vtt' },
            download_count: 7,
            urls: { vtt: 'http://mysubs.org/s/10978.vtt' },
          },
          {
            id: 10980,
            language: { code: 'fr', name: 'French' },
            title: { slug: 'inception-2010', name: 'Inception', year: 2010 },
            file: { name: 'inception.fr.10980.srt', format: 'srt' },
            download_count: 20,
            urls: { srt: 'http://mysubs.org/s/10980.srt' },
          },
        ],
      },
      'en-vi',
    );
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      provider: 'mysubs',
      id: 'mysubs:10977',
      language: 'en',
      downloads: 32,
      url: 'https://mysubs.org/s/10977.srt',
      fileName: 'inception.en.10977.srt',
      format: 'srt',
    });
    expect(results[1]).toMatchObject({
      language: 'vi',
      url: 'https://mysubs.org/s/10978.vtt',
      fileName: 'inception.vi.10978.vtt',
      format: 'vtt',
    });
  });

  it('finds the IMDb id via Cinemeta and parses v3 subtitles by language', () => {
    const metas = {
      metas: [
        {
          id: 'tt6793710',
          imdb_id: 'tt6793710',
          name: 'The Crack: Inception',
          releaseInfo: '2019',
        },
        {
          id: 'tt1375666',
          imdb_id: 'tt1375666',
          name: 'Inception',
          releaseInfo: '2010',
        },
      ],
    };
    expect(pickCinemetaImdbId(metas, 'Inception')).toBe('tt1375666');
    expect(pickCinemetaImdbId(metas, 'inception 2010')).toBe('tt1375666');
    expect(pickCinemetaImdbId({ metas: [] }, 'Inception')).toBeNull();

    const parsed = parseOpenSubtitlesV3Response(
      {
        subtitles: [
          {
            id: '3925608',
            url: 'https://subs5.strem.io/en/download/subencoding-stremio-utf8/src-api/file/1952594403',
            lang: 'eng',
            subtitleFileName: 'Inception.2010.1080p.srt',
            movieReleaseName: 'Inception.2010.1080p.BluRay',
            releaseGroup: 'CtrlHD',
            SubEncoding: 'UTF-8',
          },
          {
            id: '3925609',
            url: 'https://subs5.strem.io/vi/download/subencoding-stremio-utf8/src-api/file/1952594404',
            lang: 'vie',
            subtitleFileName: 'Inception.vi.srt',
            movieReleaseName: 'Inception.2010.Vi',
          },
          {
            id: '3925610',
            url: 'https://subs5.strem.io/fr/download/subencoding-stremio-utf8/src-api/file/1952594405',
            lang: 'fra',
            subtitleFileName: 'Inception.fr.srt',
            movieReleaseName: 'Inception.2010.FR',
          },
          {
            id: '3925611',
            url: 'https://evil.example/en/download/file',
            lang: 'eng',
            subtitleFileName: 'bad.srt',
          },
        ],
      },
      'en-vi',
    );
    expect(parsed.blocked).toBe(1);
    expect(parsed.results).toHaveLength(2);
    expect(parsed.results[0]).toMatchObject({
      provider: 'opensubtitles-v3',
      id: 'opensubtitles-v3:3925608',
      name: 'Inception.2010.1080p.BluRay',
      language: 'en',
      downloads: null,
      url: 'https://subs5.strem.io/en/download/subencoding-stremio-utf8/src-api/file/1952594403',
      fileName: 'Inception.2010.1080p.srt',
      format: 'srt',
    });
    expect(parsed.results[1]?.language).toBe('vi');
  });
});

describe('errors, hosts and message guards', () => {
  it('classifies key and quota errors clearly', () => {
    expect(classifyOpenSubtitlesHttpError({ status: 401 })).toBe('invalid-key');
    expect(classifyOpenSubtitlesHttpError({ status: 403 })).toBe('invalid-key');
    expect(classifyOpenSubtitlesHttpError({ status: 429 })).toBe('rate-limit');
    expect(
      classifyOpenSubtitlesHttpError({
        status: 406,
        message: 'You have downloaded your allowed 20 subtitles for 24h.',
        remaining: 0,
      }),
    ).toBe('quota');
    expect(
      classifyOpenSubtitlesHttpError({
        status: 406,
        message: 'Invalid file_id',
      }),
    ).toBe('no-download');
    expect(classifyOpenSubtitlesHttpError({ status: 500 })).toBe('http');
  });

  it('accepts only declared download hosts', () => {
    expect(
      isDeclaredExternalSubtitleHost('https://api.subdl.com/api/v1/x'),
    ).toBe(true);
    expect(
      isDeclaredExternalSubtitleHost('https://dl.subdl.com/subtitle/a.zip'),
    ).toBe(true);
    expect(
      isDeclaredExternalSubtitleHost(
        'https://www.opensubtitles.com/download/a.srt',
      ),
    ).toBe(true);
    expect(isDeclaredExternalSubtitleHost('https://mysubs.org/s/1.srt')).toBe(
      true,
    );
    expect(
      isDeclaredExternalSubtitleHost(
        'https://opensubtitles-v3.strem.io/subtitles/movie/tt1.json',
      ),
    ).toBe(true);
    expect(
      isDeclaredExternalSubtitleHost('https://subs5.strem.io/en/download/x'),
    ).toBe(true);
    expect(isDeclaredExternalSubtitleHost('http://mysubs.org/s/1.srt')).toBe(
      false,
    );
    expect(isDeclaredExternalSubtitleHost('https://evil.example/x.srt')).toBe(
      false,
    );
    expect(isDeclaredExternalSubtitleHost('javascript:alert(1)')).toBe(false);
  });

  it('exposes short Vietnamese error and status copy', () => {
    expect(externalSubtitleProviderErrorCopy('invalid-key')).toContain('Key');
    expect(externalSubtitleProviderErrorCopy('quota')).toContain('Hết lượt');
    expect(externalSubtitleProviderErrorCopy('network')).toContain(
      'kết nối',
    );
    expect(externalSubtitleProviderErrorCopy('unknown-code')).toBeTruthy();
    expect(
      externalSubtitleProviderStatusCopy({ provider: 'subdl', state: 'ok', count: 3 }),
    ).toBe('3 kết quả');
    expect(
      externalSubtitleProviderStatusCopy({ provider: 'mysubs', state: 'empty' }),
    ).toBe('Không có kết quả');
    expect(
      externalSubtitleProviderStatusCopy({
        provider: 'subdl',
        state: 'missing-key',
      }),
    ).toBe('Chưa có key');
    expect(
      externalSubtitleProviderStatusCopy({
        provider: 'opensubtitles',
        state: 'error',
        code: 'quota',
      }),
    ).toContain('Hết lượt');
  });

  it('guards result shapes and request/response messages', () => {
    const result = sampleResult();
    expect(isExternalSubtitleSearchResult(result)).toBe(true);
    expect(
      isExternalSubtitleSearchResult({ ...result, provider: 'other' }),
    ).toBe(false);
    expect(isExternalSubtitleSearchResult({ ...result, url: undefined })).toBe(
      false,
    );
    expect(
      isExternalSubtitleSearchResult({
        ...result,
        provider: 'opensubtitles',
        url: undefined,
        fileId: undefined,
      }),
    ).toBe(false);
    expect(
      isExternalSubtitleSearchResult({
        ...result,
        provider: 'opensubtitles',
        url: undefined,
        fileId: 12,
      }),
    ).toBe(true);

    expect(
      isExternalSubtitleSearchRequest({
        type: 'EXTERNAL_SUBTITLE_SEARCH',
        query: 'Inception',
        languageFilter: 'en-vi',
      }),
    ).toBe(true);
    expect(
      isExternalSubtitleSearchRequest({
        type: 'EXTERNAL_SUBTITLE_SEARCH',
        query: 'Inception',
        languageFilter: 'bogus',
      }),
    ).toBe(false);
    expect(
      isExternalSubtitleSearchResponse({
        ok: true,
        results: [result],
        providers: [{ provider: 'mysubs', state: 'ok', count: 1 }],
      }),
    ).toBe(true);
    expect(
      isExternalSubtitleSearchResponse({
        ok: true,
        results: [],
        providers: [
          { provider: 'subdl', state: 'error', code: 'not-a-code' },
        ],
      }),
    ).toBe(false);
    expect(isExternalSubtitleSearchResponse({ ok: false, error: 'invalid-query' })).toBe(
      true,
    );

    expect(
      isExternalSubtitleDownloadRequest({
        type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
        result,
      }),
    ).toBe(true);
    expect(
      isExternalSubtitleDownloadRequest({
        type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
        result: { ...result, url: 'https://evil.example/x.srt' },
      }),
    ).toBe(true);
    expect(
      isExternalSubtitleDownloadRequest({
        type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
        result: null,
      }),
    ).toBe(false);

    expect(
      isExternalSubtitleDownloadResponse({
        ok: true,
        kind: 'track',
        track: {
          name: 'movie.srt',
          cues: [{ startMs: 0, endMs: 1000, text: 'Hi' }],
        },
      }),
    ).toBe(true);
    expect(
      isExternalSubtitleDownloadResponse({
        ok: true,
        kind: 'choose',
        entries: [{ name: 'a.srt', text: '1\n00:00:00,000 --> 00:00:01,000\nHi' }],
      }),
    ).toBe(true);
    expect(
      isExternalSubtitleDownloadResponse({ ok: false, error: 'quota' }),
    ).toBe(true);
    expect(
      isExternalSubtitleDownloadResponse({ ok: false, error: 'nope' }),
    ).toBe(false);
  });

  it('uses the subdl:key and opensubtitles:key storage names', () => {
    expect(isExternalSubtitleKeyStorageKey('subdl:key')).toBe(true);
    expect(isExternalSubtitleKeyStorageKey('opensubtitles:key')).toBe(true);
    expect(isExternalSubtitleKeyStorageKey('ai:key:gemini')).toBe(false);
  });

  it('normalizes the download file name extension for the parser', () => {
    expect(
      externalSubtitleDownloadFileName(
        sampleResult({ fileName: 'movie', format: 'srt' }),
      ),
    ).toBe('movie.srt');
    expect(
      externalSubtitleDownloadFileName(
        sampleResult({ fileName: 'pack', format: 'zip' }),
      ),
    ).toBe('pack.zip');
    expect(
      externalSubtitleDownloadFileName(
        sampleResult({ fileName: 'movie.srt', format: 'srt' }),
      ),
    ).toBe('movie.srt');
    expect(
      externalSubtitleDownloadFileName(
        sampleResult({ fileName: '', format: 'zip', id: 'subdl:x' }),
      ),
    ).toMatch(/\.zip$/);
  });
});

describe('external subtitle search result groups', () => {
  const results = [
    sampleResult({ provider: 'subdl', id: 'subdl:1' }),
    sampleResult({ provider: 'subdl', id: 'subdl:2' }),
    sampleResult({ provider: 'mysubs', id: 'mysubs:1' }),
  ];
  const statuses = [
    { provider: 'subdl' as const, state: 'ok' as const, count: 2 },
    { provider: 'opensubtitles' as const, state: 'missing-key' as const },
    { provider: 'mysubs' as const, state: 'ok' as const, count: 1 },
    {
      provider: 'opensubtitles-v3' as const,
      state: 'error' as const,
      code: 'timeout' as const,
    },
  ];

  it('always includes all four providers in fixed order with only their own results', () => {
    const groups = externalSubtitleSearchGroups(results, statuses);
    expect(groups.map((group) => group.provider)).toEqual(
      EXTERNAL_SUBTITLE_PROVIDERS,
    );
    expect(groups.map((group) => group.results.map((result) => result.id))).toEqual(
      [['subdl:1', 'subdl:2'], [], ['mysubs:1'], []],
    );
    expect(groups.map((group) => group.shortLabel)).toEqual([
      EXTERNAL_SUBTITLE_PROVIDER_SHORT_LABELS.subdl,
      EXTERNAL_SUBTITLE_PROVIDER_SHORT_LABELS.opensubtitles,
      EXTERNAL_SUBTITLE_PROVIDER_SHORT_LABELS.mysubs,
      EXTERNAL_SUBTITLE_PROVIDER_SHORT_LABELS['opensubtitles-v3'],
    ]);
    expect(groups.map(externalSubtitleProviderTabIndicator)).toEqual([
      '2',
      'Thiếu key',
      '1',
      'Lỗi',
    ]);
  });

  it('defaults to the first tab with results, else the first provider', () => {
    const groups = externalSubtitleSearchGroups(results, statuses);
    expect(initialExternalSubtitleSearchTab(groups)).toBe('subdl');

    const onlyMySubs = externalSubtitleSearchGroups(
      results.filter((result) => result.provider === 'mysubs'),
      statuses,
    );
    expect(initialExternalSubtitleSearchTab(onlyMySubs)).toBe('mysubs');

    const none = externalSubtitleSearchGroups([], statuses);
    expect(initialExternalSubtitleSearchTab(none)).toBe('subdl');
  });

  it('falls back to a count or empty status when a status is missing', () => {
    const groups = externalSubtitleSearchGroups(results, []);
    expect(groups.find((group) => group.provider === 'subdl')).toMatchObject({
      status: { state: 'ok', count: 2 },
    });
    expect(
      groups.find((group) => group.provider === 'opensubtitles'),
    ).toMatchObject({ status: { state: 'empty' } });
    expect(groups.map(externalSubtitleProviderTabIndicator)).toEqual([
      '2',
      '0',
      '1',
      '0',
    ]);
  });

  it('picks the default tab once and keeps a manual choice across later updates', () => {
    const initial = externalSubtitleSearchGroups(
      [sampleResult({ provider: 'mysubs', id: 'mysubs:1' })],
      statuses,
    );
    const state = initialExternalSubtitleSearchTabState(initial);
    expect(currentExternalSubtitleSearchTab(state, initial)).toBe('mysubs');

    // Later async update: SubDL now has results, but the default stays put.
    const later = externalSubtitleSearchGroups(
      [
        sampleResult({ provider: 'subdl', id: 'subdl:1' }),
        sampleResult({ provider: 'mysubs', id: 'mysubs:1' }),
      ],
      [
        { provider: 'subdl' as const, state: 'ok' as const, count: 1 },
        statuses[1]!,
        { provider: 'mysubs' as const, state: 'ok' as const, count: 1 },
        statuses[3]!,
      ],
    );
    expect(currentExternalSubtitleSearchTab(state, later)).toBe('mysubs');

    const chosen = chooseExternalSubtitleSearchTab(state, 'opensubtitles-v3');
    expect(currentExternalSubtitleSearchTab(chosen, later)).toBe(
      'opensubtitles-v3',
    );
  });
});
