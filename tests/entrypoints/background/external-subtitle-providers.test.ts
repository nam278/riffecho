import { zipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';

import {
  createExternalSubtitleProviderHandlers,
  type ExternalSubtitleProviderHandlerDeps,
} from '@/entrypoints/background/external-subtitle-providers';
import type {
  ExternalSubtitleSearchRequest,
  ExternalSubtitleSearchResult,
} from '@/lib/external-subtitle-providers';

const encoder = new TextEncoder();

function jsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
  });
}

function textResponse(
  body: string,
  init: { status?: number; headers?: Record<string, string> } = {},
): Response {
  return new Response(body, {
    status: init.status ?? 200,
    headers: { 'content-type': 'text/plain; charset=utf-8', ...(init.headers ?? {}) },
  });
}

function bytesResponse(bytes: Uint8Array): Response {
  return new Response(bytes as unknown as BodyInit, {
    status: 200,
    headers: { 'content-type': 'application/zip' },
  });
}

const SRT_EN = `1
00:00:01,000 --> 00:00:03,000
Hello world

2
00:00:04,000 --> 00:00:06,000
Second line
`;

const SRT_VI = `1
00:00:01,000 --> 00:00:03,000
Xin chào
`;

const SUBDL_PAYLOAD = {
  status: true,
  subtitles: [
    {
      release_name: 'Inception.2010.1080p.BluRay',
      name: 'Inception.zip',
      language: 'EN',
      url: '/subtitle/1-2.zip',
      downloads: 120,
    },
  ],
};

const OS_PAYLOAD = {
  data: [
    {
      id: '1',
      attributes: {
        language: 'en',
        release: 'Inception.2010.BluRay',
        download_count: 55,
        files: [{ file_id: 77, file_name: 'Inception.en.srt' }],
      },
    },
  ],
};

const MYSUBS_TITLES = {
  data: [{ slug: 'inception-2010', name: 'Inception', year: 2010 }],
};

const MYSUBS_EN = {
  data: [
    {
      id: 10977,
      language: { code: 'en' },
      title: { name: 'Inception', year: 2010 },
      file: { name: 'inception.en.10977.srt', format: 'srt', size: 100 },
      download_count: 32,
      urls: { srt: 'http://mysubs.org/s/10977.srt' },
    },
  ],
};

const MYSUBS_VI = {
  data: [
    {
      id: 10978,
      language: { code: 'vi' },
      title: { name: 'Inception', year: 2010 },
      file: { name: 'inception.vi.10978.srt', format: 'srt', size: 100 },
      download_count: 8,
      urls: { srt: 'http://mysubs.org/s/10978.srt' },
    },
  ],
};

const CINEMETA_PAYLOAD = {
  metas: [{ id: 'tt1375666', imdb_id: 'tt1375666', name: 'Inception', releaseInfo: '2010' }],
};

const V3_PAYLOAD = {
  subtitles: [
    {
      id: '3925608',
      url: 'https://subs5.strem.io/en/download/subencoding-stremio-utf8/src-api/file/1',
      lang: 'eng',
      subtitleFileName: 'Inception.2010.srt',
      movieReleaseName: 'Inception.2010.BluRay',
    },
    {
      id: '3925609',
      url: 'https://subs5.strem.io/vi/download/subencoding-stremio-utf8/src-api/file/2',
      lang: 'vie',
      subtitleFileName: 'Inception.vi.srt',
      movieReleaseName: 'Inception.2010.Vi',
    },
  ],
};

type FetchImpl = ExternalSubtitleProviderHandlerDeps['fetchImpl'];

function makeHandlers(input: {
  fetchImpl: FetchImpl;
  keys?: { subdl?: string | null; opensubtitles?: string | null };
  searchTimeoutMs?: number;
  downloadTimeoutMs?: number;
}) {
  const deps: ExternalSubtitleProviderHandlerDeps = {
    fetchImpl: input.fetchImpl,
    getKey: async (provider) =>
      provider === 'subdl'
        ? (input.keys?.subdl ?? null)
        : (input.keys?.opensubtitles ?? null),
    userAgent: 'RiffEcho v1.50.0',
    searchTimeoutMs: input.searchTimeoutMs,
    downloadTimeoutMs: input.downloadTimeoutMs,
  };
  return createExternalSubtitleProviderHandlers(deps);
}

function standardRoutes(url: string): Response | null {
  if (url.startsWith('https://api.subdl.com/api/v1/subtitles')) {
    return jsonResponse(SUBDL_PAYLOAD);
  }
  if (url.startsWith('https://api.opensubtitles.com/api/v1/subtitles')) {
    return jsonResponse(OS_PAYLOAD);
  }
  if (url === 'https://mysubs.org/api/v1/search?q=Inception') {
    return jsonResponse(MYSUBS_TITLES);
  }
  if (url === 'https://mysubs.org/api/v1/titles/inception-2010/subtitles?lang=en') {
    return jsonResponse(MYSUBS_EN);
  }
  if (url === 'https://mysubs.org/api/v1/titles/inception-2010/subtitles?lang=vi') {
    return jsonResponse(MYSUBS_VI);
  }
  if (url.startsWith('https://v3-cinemeta.strem.io/catalog/movie/top/search=')) {
    return jsonResponse(CINEMETA_PAYLOAD);
  }
  if (url === 'https://opensubtitles-v3.strem.io/subtitles/movie/tt1375666.json') {
    return jsonResponse(V3_PAYLOAD);
  }
  return null;
}

function searchRequest(
  query = 'Inception',
  languageFilter = 'en-vi',
): ExternalSubtitleSearchRequest {
  return { type: 'EXTERNAL_SUBTITLE_SEARCH', query, languageFilter };
}

function mysubsResult(
  overrides: Partial<ExternalSubtitleSearchResult> = {},
): ExternalSubtitleSearchResult {
  return {
    provider: 'mysubs',
    id: 'mysubs:10977',
    name: 'Inception (2010)',
    language: 'en',
    downloads: 32,
    url: 'https://mysubs.org/s/10977.srt',
    fileName: 'inception.en.10977.srt',
    format: 'srt',
    ...overrides,
  };
}

function osResult(): ExternalSubtitleSearchResult {
  return {
    provider: 'opensubtitles',
    id: 'opensubtitles:77',
    name: 'Inception.2010.BluRay',
    language: 'en',
    downloads: 55,
    fileId: 77,
    fileName: 'Inception.en.srt',
    format: 'srt',
  };
}

describe('external subtitle provider search handlers', () => {
  it('runs the four available providers in parallel and merges results', async () => {
    const calls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(url);
      const route = standardRoutes(url);
      if (route !== null) {
        return route;
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    const handlers = makeHandlers({
      fetchImpl: fetchMock as unknown as FetchImpl,
      keys: { subdl: 'subdl-key', opensubtitles: 'os-key' },
    });

    const response = await handlers.search(searchRequest());

    expect(response.ok).toBe(true);
    if (!response.ok) return;
    expect(response.providers).toEqual([
      { provider: 'subdl', state: 'ok', count: 1 },
      { provider: 'opensubtitles', state: 'ok', count: 1 },
      { provider: 'mysubs', state: 'ok', count: 2 },
      { provider: 'opensubtitles-v3', state: 'ok', count: 2 },
    ]);
    expect(response.results).toHaveLength(6);
    expect(response.results.map((entry) => entry.provider)).toEqual([
      'subdl',
      'opensubtitles',
      'mysubs',
      'mysubs',
      'opensubtitles-v3',
      'opensubtitles-v3',
    ]);
    expect(response.results.find((entry) => entry.provider === 'mysubs' && entry.language === 'en')).toMatchObject({
      url: 'https://mysubs.org/s/10977.srt',
      downloads: 32,
    });
    // Both keyless providers ran, and the MySubs language endpoints were fetched.
    expect(calls).toContain(
      'https://mysubs.org/api/v1/titles/inception-2010/subtitles?lang=en',
    );
    expect(calls).toContain(
      'https://mysubs.org/api/v1/titles/inception-2010/subtitles?lang=vi',
    );
    expect(calls).toContain(
      'https://opensubtitles-v3.strem.io/subtitles/movie/tt1375666.json',
    );

    const osCall = fetchMock.mock.calls.find(([input]) =>
      String(input).startsWith('https://api.opensubtitles.com/'),
    );
    expect(osCall).toBeDefined();
    const osInit = osCall?.[1] as RequestInit;
    const osHeaders = osInit.headers as Record<string, string>;
    expect(osHeaders['Api-Key']).toBe('os-key');
    expect(osHeaders['User-Agent']).toBe('RiffEcho v1.50.0');

    const subdlCall = fetchMock.mock.calls.find(([input]) =>
      String(input).startsWith('https://api.subdl.com/'),
    );
    expect(subdlCall).toBeDefined();
    const subdlUrl = new URL(String(subdlCall?.[0]));
    expect(subdlUrl.searchParams.get('api_key')).toBe('subdl-key');
    expect(subdlUrl.searchParams.get('languages')).toBe('EN,VI');
  });

  it('skips keyed providers without keys and reports them separately', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('https://api.subdl.com') || url.startsWith('https://api.opensubtitles.com')) {
        throw new Error('keyed provider must not be called without a key');
      }
      const route = standardRoutes(url);
      if (route !== null) {
        return route;
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    const handlers = makeHandlers({ fetchImpl: fetchMock as unknown as FetchImpl });

    const response = await handlers.search(searchRequest());
    expect(response.ok).toBe(true);
    if (!response.ok) return;
    expect(response.providers).toEqual([
      { provider: 'subdl', state: 'missing-key' },
      { provider: 'opensubtitles', state: 'missing-key' },
      { provider: 'mysubs', state: 'ok', count: 2 },
      { provider: 'opensubtitles-v3', state: 'ok', count: 2 },
    ]);
    expect(response.results.map((entry) => entry.provider)).not.toContain(
      'subdl',
    );
    expect(response.results.map((entry) => entry.provider)).not.toContain(
      'opensubtitles',
    );
  });

  it('isolates one provider failure and still returns the others', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('https://mysubs.org/api/v1/search')) {
        return jsonResponse({ message: 'boom' }, { status: 500 });
      }
      if (url.startsWith('https://v3-cinemeta.strem.io/')) {
        return jsonResponse(CINEMETA_PAYLOAD);
      }
      if (url.startsWith('https://opensubtitles-v3.strem.io/')) {
        return jsonResponse(V3_PAYLOAD);
      }
      if (url.startsWith('https://api.subdl.com/')) {
        return jsonResponse(SUBDL_PAYLOAD);
      }
      if (url.startsWith('https://api.opensubtitles.com/')) {
        return jsonResponse(OS_PAYLOAD);
      }
      throw new Error(`unexpected ${url}`);
    });
    const handlers = makeHandlers({
      fetchImpl: fetchMock as unknown as FetchImpl,
      keys: { subdl: 'k', opensubtitles: 'k' },
    });
    const response = await handlers.search(searchRequest());
    expect(response.ok).toBe(true);
    if (!response.ok) return;
    expect(response.providers.find((entry) => entry.provider === 'mysubs')).toEqual({
      provider: 'mysubs',
      state: 'error',
      code: 'http',
    });
    expect(response.results.length).toBe(4);
  });

  it('maps network failures and timeouts per provider', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('https://mysubs.org/')) {
        throw new TypeError('fetch failed');
      }
      if (url.startsWith('https://v3-cinemeta.strem.io/')) {
        return new Promise<Response>(() => {
          // never resolves: the timeout must still settle the provider
        });
      }
      throw new Error(`unexpected ${url}`);
    });
    const handlers = makeHandlers({
      fetchImpl: fetchMock as unknown as FetchImpl,
      searchTimeoutMs: 15,
    });
    const response = await handlers.search(searchRequest());
    expect(response.ok).toBe(true);
    if (!response.ok) return;
    expect(response.providers).toEqual([
      { provider: 'subdl', state: 'missing-key' },
      { provider: 'opensubtitles', state: 'missing-key' },
      { provider: 'mysubs', state: 'error', code: 'network' },
      { provider: 'opensubtitles-v3', state: 'error', code: 'timeout' },
    ]);
    expect(response.results).toEqual([]);
  });

  it('times out a provider whose body stalls after headers and still returns the others', async () => {
    const signals: AbortSignal[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('https://api.subdl.com/')) {
        if (init?.signal) {
          signals.push(init.signal);
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          json: () => new Promise(() => {}),
        } as unknown as Response;
      }
      const route = standardRoutes(url);
      if (route !== null) {
        return route;
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    const handlers = makeHandlers({
      fetchImpl: fetchMock as unknown as FetchImpl,
      keys: { subdl: 'subdl-key' },
      searchTimeoutMs: 20,
    });
    const response = await handlers.search(searchRequest());
    expect(response.ok).toBe(true);
    if (!response.ok) return;
    expect(response.providers).toEqual([
      { provider: 'subdl', state: 'error', code: 'timeout' },
      { provider: 'opensubtitles', state: 'missing-key' },
      { provider: 'mysubs', state: 'ok', count: 2 },
      { provider: 'opensubtitles-v3', state: 'ok', count: 2 },
    ]);
    expect(response.results).toHaveLength(4);
    expect(signals).toHaveLength(1);
    expect(signals[0]?.aborted).toBe(true);
  });

  it('rejects an empty query without any network request', async () => {
    const fetchMock = vi.fn();
    const handlers = makeHandlers({ fetchImpl: fetchMock as unknown as FetchImpl });
    await expect(handlers.search(searchRequest('   '))).resolves.toEqual({
      ok: false,
      error: 'invalid-query',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports MySubs empty when no title matches without fetching subtitles', async () => {
    const calls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.startsWith('https://mysubs.org/api/v1/search')) {
        return jsonResponse({
          data: [{ slug: 'other', name: 'Another Movie', year: 2001 }],
        });
      }
      if (url.startsWith('https://v3-cinemeta.strem.io/')) {
        return jsonResponse({ metas: [] });
      }
      throw new Error(`unexpected ${url}`);
    });
    const handlers = makeHandlers({ fetchImpl: fetchMock as unknown as FetchImpl });
    const response = await handlers.search(searchRequest('Inception', 'en'));
    expect(response.ok).toBe(true);
    if (!response.ok) return;
    expect(response.providers.find((entry) => entry.provider === 'mysubs')).toEqual({
      provider: 'mysubs',
      state: 'empty',
    });
    expect(calls.some((url) => url.includes('/subtitles'))).toBe(false);
    expect(
      response.providers.find((entry) => entry.provider === 'opensubtitles-v3'),
    ).toEqual({
      provider: 'opensubtitles-v3',
      state: 'error',
      code: 'no-imdb',
    });
  });

  it('fails v3 with blocked-host when every matching download URL is undeclared', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('https://v3-cinemeta.strem.io/')) {
        return jsonResponse(CINEMETA_PAYLOAD);
      }
      if (url.startsWith('https://opensubtitles-v3.strem.io/')) {
        return jsonResponse({
          subtitles: [
            {
              id: '1',
              url: 'https://evil.example/sub.srt',
              lang: 'eng',
              subtitleFileName: 'x.srt',
            },
          ],
        });
      }
      throw new Error(`unexpected ${url}`);
    });
    const handlers = makeHandlers({ fetchImpl: fetchMock as unknown as FetchImpl });
    const response = await handlers.search(searchRequest('Inception', 'en'));
    expect(response.ok).toBe(true);
    if (!response.ok) return;
    expect(
      response.providers.find((entry) => entry.provider === 'opensubtitles-v3'),
    ).toEqual({
      provider: 'opensubtitles-v3',
      state: 'error',
      code: 'blocked-host',
    });
  });

  it('dedupes MySubs results across the EN and VI language calls', async () => {
    const shared = MYSUBS_EN.data[0]!;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('https://mysubs.org/api/v1/search')) {
        return jsonResponse(MYSUBS_TITLES);
      }
      if (url.includes('/subtitles?lang=en')) {
        return jsonResponse({ data: [shared] });
      }
      if (url.includes('/subtitles?lang=vi')) {
        return jsonResponse({
          data: [{ ...shared, id: 10977, language: { code: 'vi' } }],
        });
      }
      if (url.startsWith('https://v3-cinemeta.strem.io/')) {
        return jsonResponse({ metas: [] });
      }
      throw new Error(`unexpected ${url}`);
    });
    const handlers = makeHandlers({ fetchImpl: fetchMock as unknown as FetchImpl });
    const response = await handlers.search(searchRequest('Inception', 'en-vi'));
    expect(response.ok).toBe(true);
    if (!response.ok) return;
    const mysubs = response.results.filter((entry) => entry.provider === 'mysubs');
    expect(mysubs).toHaveLength(1);
  });
});

describe('external subtitle provider download handlers', () => {
  it('downloads a direct srt and parses it with the shared parser', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe('https://mysubs.org/s/10977.srt');
      return textResponse(SRT_EN);
    });
    const handlers = makeHandlers({ fetchImpl: fetchMock as unknown as FetchImpl });
    const response = await handlers.download({
      type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
      result: mysubsResult(),
    });
    expect(response).toEqual({
      ok: true,
      kind: 'track',
      track: {
        name: 'inception.en.10977.srt',
        cues: [
          { startMs: 1000, endMs: 3000, text: 'Hello world' },
          { startMs: 4000, endMs: 6000, text: 'Second line' },
        ],
      },
    });
  });

  it('downloads a multi-file SubDL ZIP and returns text entries to choose from', async () => {
    const zip = zipSync({
      'movie.en.srt': encoder.encode(SRT_EN),
      'movie.vi.srt': encoder.encode(SRT_VI),
      '__MACOSX/._movie.en.srt': encoder.encode('junk'),
    });
    const fetchMock = vi.fn(async () => bytesResponse(zip));
    const handlers = makeHandlers({ fetchImpl: fetchMock as unknown as FetchImpl });
    const result: ExternalSubtitleSearchResult = {
      provider: 'subdl',
      id: 'subdl:https://dl.subdl.com/subtitle/1-2.zip',
      name: 'Inception.2010',
      language: 'en',
      downloads: 120,
      url: 'https://dl.subdl.com/subtitle/1-2.zip',
      fileName: 'Inception.zip',
      format: 'zip',
    };
    const response = await handlers.download({
      type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
      result,
    });
    expect(response.ok).toBe(true);
    if (!response.ok || response.kind !== 'choose') return;
    expect(response.entries.map((entry) => entry.name)).toEqual([
      'movie.en.srt',
      'movie.vi.srt',
    ]);
    expect(response.entries[0]?.text).toContain('Hello world');
    expect(response.entries[1]?.text).toContain('Xin chào');
  });

  it('loads a ZIP directly when only one subtitle file inside parses', async () => {
    const zip = zipSync({
      'movie.en.srt': encoder.encode(SRT_EN),
      'broken.srt': encoder.encode('not a subtitle'),
      '__MACOSX/._movie.en.srt': encoder.encode('junk'),
    });
    const fetchMock = vi.fn(async () => bytesResponse(zip));
    const handlers = makeHandlers({ fetchImpl: fetchMock as unknown as FetchImpl });
    const result: ExternalSubtitleSearchResult = {
      provider: 'subdl',
      id: 'subdl:https://dl.subdl.com/subtitle/1-2.zip',
      name: 'Inception.2010',
      language: 'en',
      downloads: 120,
      url: 'https://dl.subdl.com/subtitle/1-2.zip',
      fileName: 'Inception.zip',
      format: 'zip',
    };
    const response = await handlers.download({
      type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
      result,
    });
    expect(response.ok).toBe(true);
    if (!response.ok || response.kind !== 'track') return;
    expect(response.track.name).toBe('movie.en.srt');
    expect(response.track.cues).toHaveLength(2);
  });

  it('times out a download whose body stalls after headers and aborts the request', async () => {
    const signals: AbortSignal[] = [];
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.signal) {
        signals.push(init.signal);
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        arrayBuffer: () => new Promise(() => {}),
      } as unknown as Response;
    });
    const handlers = makeHandlers({
      fetchImpl: fetchMock as unknown as FetchImpl,
      downloadTimeoutMs: 20,
    });
    const response = await handlers.download({
      type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
      result: mysubsResult(),
    });
    expect(response).toEqual({ ok: false, error: 'timeout' });
    expect(signals).toHaveLength(1);
    expect(signals[0]?.aborted).toBe(true);
  });

  it('downloads OpenSubtitles official through POST /download then the link', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === 'https://api.opensubtitles.com/api/v1/download') {
        expect(init?.method).toBe('POST');
        const headers = init?.headers as Record<string, string>;
        expect(headers['Api-Key']).toBe('os-key');
        expect(headers['User-Agent']).toBe('RiffEcho v1.50.0');
        expect(headers.Accept).toBe('*/*');
        expect(JSON.parse(String(init?.body))).toEqual({ file_id: 77 });
        return jsonResponse({
          link: 'https://www.opensubtitles.com/download/abc/subfile/Inception.srt',
          file_name: 'Inception.en.srt',
          remaining: 4,
        });
      }
      if (url === 'https://www.opensubtitles.com/download/abc/subfile/Inception.srt') {
        return textResponse(SRT_EN);
      }
      throw new Error(`unexpected ${url}`);
    });
    const handlers = makeHandlers({
      fetchImpl: fetchMock as unknown as FetchImpl,
      keys: { opensubtitles: 'os-key' },
    });
    const response = await handlers.download({
      type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
      result: osResult(),
    });
    expect(response.ok).toBe(true);
    if (!response.ok || response.kind !== 'track') return;
    expect(response.track.cues).toHaveLength(2);
  });

  it('maps OpenSubtitles official download errors clearly', async () => {
    const cases: Array<{
      status: number;
      body: unknown;
      expected: string;
    }> = [
      { status: 401, body: { message: 'invalid token' }, expected: 'invalid-key' },
      { status: 403, body: { message: 'forbidden' }, expected: 'invalid-key' },
      { status: 429, body: { message: 'Throttle limit reached.' }, expected: 'rate-limit' },
      {
        status: 406,
        body: {
          message:
            'You have downloaded your allowed 20 subtitles for 24h.',
          remaining: 0,
        },
        expected: 'quota',
      },
      { status: 406, body: { message: 'Invalid file_id' }, expected: 'no-download' },
    ];
    for (const entry of cases) {
      const fetchMock = vi.fn(async () =>
        jsonResponse(entry.body, { status: entry.status }),
      );
      const handlers = makeHandlers({
        fetchImpl: fetchMock as unknown as FetchImpl,
        keys: { opensubtitles: 'os-key' },
      });
      const response = await handlers.download({
        type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
        result: osResult(),
      });
      expect(response).toEqual({ ok: false, error: entry.expected });
    }
  });

  it('reports a missing OpenSubtitles key before fetching', async () => {
    const fetchMock = vi.fn();
    const handlers = makeHandlers({ fetchImpl: fetchMock as unknown as FetchImpl });
    const response = await handlers.download({
      type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
      result: osResult(),
    });
    expect(response).toEqual({ ok: false, error: 'missing-key' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('blocks an undeclared download host and a link outside the allow-list', async () => {
    const fetchMock = vi.fn();
    const handlers = makeHandlers({ fetchImpl: fetchMock as unknown as FetchImpl });
    const blocked = await handlers.download({
      type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
      result: mysubsResult({ url: 'https://evil.example/shadow.srt' }),
    });
    expect(blocked).toEqual({ ok: false, error: 'blocked-host' });
    expect(fetchMock).not.toHaveBeenCalled();

    const osFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === 'https://api.opensubtitles.com/api/v1/download') {
        return jsonResponse({ link: 'https://evil.example/sub.srt', remaining: 3 });
      }
      throw new Error('should not fetch the blocked link');
    });
    const osHandlers = makeHandlers({
      fetchImpl: osFetch as unknown as FetchImpl,
      keys: { opensubtitles: 'os-key' },
    });
    const osBlocked = await osHandlers.download({
      type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
      result: osResult(),
    });
    expect(osBlocked).toEqual({ ok: false, error: 'blocked-host' });
  });

  it('reports broken, empty, oversized and missing files clearly', async () => {
    const handlersFor = (response: Response | Error) => {
      const fetchMock = vi.fn(async () => {
        if (response instanceof Error) {
          throw response;
        }
        return response;
      });
      return makeHandlers({ fetchImpl: fetchMock as unknown as FetchImpl });
    };

    const broken = await handlersFor(textResponse('not a subtitle')).download({
      type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
      result: mysubsResult(),
    });
    expect(broken).toEqual({ ok: false, error: 'invalid-file' });

    const empty = await handlersFor(textResponse('')).download({
      type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
      result: mysubsResult(),
    });
    expect(empty).toEqual({ ok: false, error: 'invalid-file' });

    const tooLarge = await handlersFor(
      textResponse('small', { headers: { 'content-length': String(6 * 1024 * 1024) } }),
    ).download({
      type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
      result: mysubsResult(),
    });
    expect(tooLarge).toEqual({ ok: false, error: 'too-large' });

    const offline = await handlersFor(new TypeError('fetch failed')).download({
      type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
      result: mysubsResult(),
    });
    expect(offline).toEqual({ ok: false, error: 'network' });

    const httpError = await handlersFor(
      textResponse('gone', { status: 500 }),
    ).download({
      type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
      result: mysubsResult(),
    });
    expect(httpError).toEqual({ ok: false, error: 'http' });
  });

  it('rejects a malformed download request result', async () => {
    const fetchMock = vi.fn();
    const handlers = makeHandlers({ fetchImpl: fetchMock as unknown as FetchImpl });
    const response = await handlers.download({
      type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
      result: { provider: 'mysubs' } as never,
    });
    expect(response).toEqual({ ok: false, error: 'bad-response' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
