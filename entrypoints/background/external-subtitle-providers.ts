/**
 * Background orchestration for online external-subtitle providers (#285).
 *
 * The content script never holds a key and may run on a page whose CSP blocks
 * provider hosts, so every search and download request lives here. The four
 * providers (SubDL and OpenSubtitles with BYOK keys, MySubs and OpenSubtitles
 * v3 keyless) run in parallel with per-provider timeouts: one error or empty
 * answer returns its own status without blocking the others. Downloads reuse
 * the shared subtitle decoder/parser (text and encoding limits included) and
 * only fetch declared HTTPS hosts.
 */

import {
  EXTERNAL_SUBTITLE_MAX_FILE_BYTES,
  ExternalSubtitleError,
  decodeExternalSubtitleBytes,
  inspectExternalSubtitleFile,
  parseExternalSubtitleText,
} from '@/lib/external-subtitle';
import {
  EXTERNAL_SUBTITLE_MAX_QUERY_LENGTH,
  EXTERNAL_SUBTITLE_MAX_RESULTS_PER_PROVIDER,
  EXTERNAL_SUBTITLE_PROVIDERS,
  buildCinemetaSearchUrl,
  buildMySubsSearchUrl,
  buildMySubsSubtitlesUrl,
  buildOpenSubtitlesDownloadUrl,
  buildOpenSubtitlesSearchUrl,
  buildOpenSubtitlesV3Url,
  buildSubdlSearchUrl,
  classifyOpenSubtitlesHttpError,
  externalSubtitleDownloadFileName,
  externalSubtitleFilterUiCodes,
  externalSubtitleLanguageCodeFor,
  isDeclaredExternalSubtitleHost,
  isExternalSubtitleSearchResult,
  normalizeExternalSubtitleLanguageFilter,
  normalizeExternalSubtitleProviderUrl,
  parseMySubsSubtitlesResponse,
  parseOpenSubtitlesSearchResponse,
  parseOpenSubtitlesV3Response,
  parseSubdlSearchResponse,
  pickCinemetaImdbId,
  pickMySubsTitle,
  type ExternalSubtitleKeyProvider,
  type ExternalSubtitleProviderErrorCode,
  type ExternalSubtitleProviderId,
  type ExternalSubtitleProviderStatus,
  type ExternalSubtitleSearchRequest,
  type ExternalSubtitleSearchResponse,
  type ExternalSubtitleSearchResult,
  type ExternalSubtitleDownloadRequest,
  type ExternalSubtitleDownloadResponse,
} from '@/lib/external-subtitle-providers';
import { getRiffStorage } from '@/lib/storage';

export type ExternalSubtitleProviderHandlerDeps = {
  fetchImpl: typeof fetch;
  getKey: (provider: ExternalSubtitleKeyProvider) => Promise<string | null>;
  /** Sent as `User-Agent: RiffEcho v<version>` for OpenSubtitles. */
  userAgent: string;
  searchTimeoutMs?: number;
  downloadTimeoutMs?: number;
};

export type ExternalSubtitleProviderHandlers = {
  search: (
    request: ExternalSubtitleSearchRequest,
  ) => Promise<ExternalSubtitleSearchResponse>;
  download: (
    request: ExternalSubtitleDownloadRequest,
  ) => Promise<ExternalSubtitleDownloadResponse>;
};

const DEFAULT_SEARCH_TIMEOUT_MS = 12_000;
const DEFAULT_DOWNLOAD_TIMEOUT_MS = 20_000;

class ProviderFailure extends Error {
  readonly code: ExternalSubtitleProviderErrorCode;

  constructor(code: ExternalSubtitleProviderErrorCode) {
    super(code);
    this.name = 'ProviderFailure';
    this.code = code;
  }
}

type SearchOutcome = {
  status: ExternalSubtitleProviderStatus;
  results: ExternalSubtitleSearchResult[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function resultOutcome(
  provider: ExternalSubtitleProviderId,
  results: ExternalSubtitleSearchResult[],
): SearchOutcome {
  if (results.length === 0) {
    return { status: { provider, state: 'empty' }, results: [] };
  }
  return {
    status: { provider, state: 'ok', count: results.length },
    results,
  };
}

function httpErrorCode(
  provider: ExternalSubtitleProviderId,
  status: number,
): ExternalSubtitleProviderErrorCode {
  if (status === 401 || status === 403) {
    return provider === 'subdl' || provider === 'opensubtitles'
      ? 'invalid-key'
      : 'http';
  }
  if (status === 429) {
    return 'rate-limit';
  }
  return 'http';
}

export function createExternalSubtitleProviderHandlers(
  deps: ExternalSubtitleProviderHandlerDeps,
): ExternalSubtitleProviderHandlers {
  const searchTimeoutMs =
    deps.searchTimeoutMs ?? DEFAULT_SEARCH_TIMEOUT_MS;
  const downloadTimeoutMs =
    deps.downloadTimeoutMs ?? DEFAULT_DOWNLOAD_TIMEOUT_MS;

  // The abort controller stays armed through both the response headers and
  // the body read: a provider that sends headers then stalls on the body must
  // still settle as a timeout instead of hanging the whole search/download.
  const withProviderTimeout = async <T>(
    timeoutMs: number,
    run: (signal: AbortSignal) => Promise<T>,
  ): Promise<T> => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new ProviderFailure('timeout'));
      }, timeoutMs);
    });
    try {
      return await Promise.race([run(controller.signal), timeout]);
    } catch (error) {
      if (controller.signal.aborted) {
        throw new ProviderFailure('timeout');
      }
      throw error;
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    }
  };

  const timedFetch = async <T>(
    url: string,
    init: RequestInit,
    timeoutMs: number,
    consume: (response: Response) => Promise<T>,
  ): Promise<T> =>
    withProviderTimeout(timeoutMs, async (signal) => {
      let response: Response;
      try {
        response = await deps.fetchImpl(url, { ...init, signal });
      } catch {
        if (signal.aborted) {
          throw new ProviderFailure('timeout');
        }
        throw new ProviderFailure('network');
      }
      return consume(response);
    });

  const readJson = async (response: Response): Promise<unknown> => {
    try {
      return await response.json();
    } catch {
      throw new ProviderFailure('bad-response');
    }
  };

  const safeGetKey = async (
    provider: ExternalSubtitleKeyProvider,
  ): Promise<string | null> => {
    try {
      const key = await deps.getKey(provider);
      return typeof key === 'string' && key.trim().length > 0 ? key : null;
    } catch {
      return null;
    }
  };

  const searchSubdl = async (
    query: string,
    filter: string,
  ): Promise<SearchOutcome> => {
    const key = await safeGetKey('subdl');
    if (key === null) {
      return { status: { provider: 'subdl', state: 'missing-key' }, results: [] };
    }
    const payload = await timedFetch(
      buildSubdlSearchUrl({ query, filter, apiKey: key }),
      { headers: { Accept: 'application/json' } },
      searchTimeoutMs,
      async (response) => {
        if (!response.ok) {
          throw new ProviderFailure(httpErrorCode('subdl', response.status));
        }
        return readJson(response);
      },
    );
    if (isRecord(payload) && payload.status === false) {
      const message =
        typeof payload.error === 'string' ? payload.error.toLowerCase() : '';
      if (
        message.includes('no subtitle') ||
        message.includes('no result') ||
        message.includes('not found')
      ) {
        return { status: { provider: 'subdl', state: 'empty' }, results: [] };
      }
      if (
        message.includes('api key') ||
        message.includes('unauthorized') ||
        message.includes('not authorized')
      ) {
        throw new ProviderFailure('invalid-key');
      }
      throw new ProviderFailure('bad-response');
    }
    return resultOutcome('subdl', parseSubdlSearchResponse(payload, filter));
  };

  const searchOpenSubtitles = async (
    query: string,
    filter: string,
  ): Promise<SearchOutcome> => {
    const key = await safeGetKey('opensubtitles');
    if (key === null) {
      return {
        status: { provider: 'opensubtitles', state: 'missing-key' },
        results: [],
      };
    }
    const payload = await timedFetch(
      buildOpenSubtitlesSearchUrl({ query, filter }),
      {
        headers: {
          'Api-Key': key,
          'User-Agent': deps.userAgent,
          Accept: 'application/json',
        },
      },
      searchTimeoutMs,
      async (response) => {
        if (!response.ok) {
          throw new ProviderFailure(
            classifyOpenSubtitlesHttpError({ status: response.status }),
          );
        }
        return readJson(response);
      },
    );
    return resultOutcome(
      'opensubtitles',
      parseOpenSubtitlesSearchResponse(payload, filter),
    );
  };

  const searchMySubs = async (
    query: string,
    filter: string,
  ): Promise<SearchOutcome> => {
    const searchPayload = await timedFetch(
      buildMySubsSearchUrl(query),
      { headers: { Accept: 'application/json' } },
      searchTimeoutMs,
      async (response) => {
        if (!response.ok) {
          throw new ProviderFailure(httpErrorCode('mysubs', response.status));
        }
        return readJson(response);
      },
    );
    const title = pickMySubsTitle(searchPayload, query);
    if (title === null) {
      return { status: { provider: 'mysubs', state: 'empty' }, results: [] };
    }
    const uiCodes = externalSubtitleFilterUiCodes(filter);
    const languageCalls =
      uiCodes === null
        ? [undefined]
        : uiCodes.map((code) =>
            externalSubtitleLanguageCodeFor('mysubs', code),
          );
    const payloads = await Promise.all(
      languageCalls.map(async (languageCode) =>
        timedFetch(
          buildMySubsSubtitlesUrl(title.slug, languageCode),
          { headers: { Accept: 'application/json' } },
          searchTimeoutMs,
          async (response) => {
            if (!response.ok) {
              throw new ProviderFailure(
                httpErrorCode('mysubs', response.status),
              );
            }
            return readJson(response);
          },
        ),
      ),
    );
    const seen = new Set<string>();
    const results: ExternalSubtitleSearchResult[] = [];
    for (const payload of payloads) {
      for (const result of parseMySubsSubtitlesResponse(payload, filter)) {
        if (seen.has(result.id)) {
          continue;
        }
        seen.add(result.id);
        results.push(result);
      }
    }
    return resultOutcome(
      'mysubs',
      results.slice(0, EXTERNAL_SUBTITLE_MAX_RESULTS_PER_PROVIDER),
    );
  };

  const searchOpenSubtitlesV3 = async (
    query: string,
    filter: string,
  ): Promise<SearchOutcome> => {
    const cinemetaPayload = await timedFetch(
      buildCinemetaSearchUrl(query),
      { headers: { Accept: 'application/json' } },
      searchTimeoutMs,
      async (response) => {
        if (!response.ok) {
          throw new ProviderFailure(
            httpErrorCode('opensubtitles-v3', response.status),
          );
        }
        return readJson(response);
      },
    );
    const imdbId = pickCinemetaImdbId(cinemetaPayload, query);
    if (imdbId === null) {
      throw new ProviderFailure('no-imdb');
    }
    const payload = await timedFetch(
      buildOpenSubtitlesV3Url(imdbId),
      { headers: { Accept: 'application/json' } },
      searchTimeoutMs,
      async (response) => {
        if (!response.ok) {
          throw new ProviderFailure(
            httpErrorCode('opensubtitles-v3', response.status),
          );
        }
        return readJson(response);
      },
    );
    const parsed = parseOpenSubtitlesV3Response(payload, filter);
    if (parsed.results.length === 0 && parsed.blocked > 0) {
      throw new ProviderFailure('blocked-host');
    }
    return resultOutcome('opensubtitles-v3', parsed.results);
  };

  const runProvider = async (
    provider: ExternalSubtitleProviderId,
    task: () => Promise<SearchOutcome>,
  ): Promise<SearchOutcome> => {
    try {
      return await task();
    } catch (error) {
      const code =
        error instanceof ProviderFailure ? error.code : 'bad-response';
      return { status: { provider, state: 'error', code }, results: [] };
    }
  };

  const readFileBytes = async (response: Response): Promise<Uint8Array> => {
    const contentLength = response.headers.get('content-length');
    if (contentLength !== null) {
      const length = Number(contentLength);
      if (
        Number.isFinite(length) &&
        length > EXTERNAL_SUBTITLE_MAX_FILE_BYTES
      ) {
        throw new ProviderFailure('too-large');
      }
    }
    let buffer: ArrayBuffer;
    try {
      buffer = await response.arrayBuffer();
    } catch {
      throw new ProviderFailure('download-failed');
    }
    if (buffer.byteLength > EXTERNAL_SUBTITLE_MAX_FILE_BYTES) {
      throw new ProviderFailure('too-large');
    }
    if (buffer.byteLength === 0) {
      throw new ProviderFailure('invalid-file');
    }
    return new Uint8Array(buffer);
  };

  const parseDownloadedBytes = (
    fileName: string,
    bytes: Uint8Array,
  ): ExternalSubtitleDownloadResponse => {
    try {
      const inspected = inspectExternalSubtitleFile(fileName, bytes);
      if (inspected.kind === 'track') {
        return { ok: true, kind: 'track', track: inspected.track };
      }
      const entries: Array<{ name: string; text: string }> = [];
      for (const entry of inspected.entries) {
        try {
          const text = decodeExternalSubtitleBytes(entry.bytes);
          parseExternalSubtitleText(text);
          entries.push({ name: entry.name, text });
        } catch (error) {
          if (error instanceof ExternalSubtitleError && error.code === 'too-large') {
            throw error;
          }
          // A broken entry inside a ZIP is skipped; the learner can pick another.
        }
      }
      if (entries.length === 0) {
        throw new ExternalSubtitleError('invalid-format');
      }
      // A ZIP with exactly one parseable subtitle file loads directly instead
      // of showing a one-entry chooser.
      if (entries.length === 1) {
        const only = entries[0]!;
        return {
          ok: true,
          kind: 'track',
          track: {
            name: only.name,
            cues: parseExternalSubtitleText(only.text),
          },
        };
      }
      return { ok: true, kind: 'choose', entries };
    } catch (error) {
      if (error instanceof ExternalSubtitleError && error.code === 'too-large') {
        throw new ProviderFailure('too-large');
      }
      throw new ProviderFailure('invalid-file');
    }
  };

  const downloadDirect = async (
    result: ExternalSubtitleSearchResult,
  ): Promise<ExternalSubtitleDownloadResponse> => {
    const url = result.url;
    if (typeof url !== 'string' || url.length === 0) {
      throw new ProviderFailure('no-download');
    }
    if (!isDeclaredExternalSubtitleHost(url)) {
      throw new ProviderFailure('blocked-host');
    }
    const bytes = await timedFetch(
      url,
      { headers: { Accept: '*/*' } },
      downloadTimeoutMs,
      async (response) => {
        if (!response.ok) {
          if (response.status === 404 || response.status === 410) {
            throw new ProviderFailure('no-download');
          }
          throw new ProviderFailure(
            httpErrorCode(result.provider, response.status),
          );
        }
        return readFileBytes(response);
      },
    );
    return parseDownloadedBytes(
      externalSubtitleDownloadFileName(result),
      bytes,
    );
  };

  const downloadOpenSubtitles = async (
    result: ExternalSubtitleSearchResult,
  ): Promise<ExternalSubtitleDownloadResponse> => {
    const key = await safeGetKey('opensubtitles');
    if (key === null) {
      throw new ProviderFailure('missing-key');
    }
    if (typeof result.fileId !== 'number') {
      throw new ProviderFailure('no-download');
    }
    const payload = await timedFetch(
      buildOpenSubtitlesDownloadUrl(),
      {
        method: 'POST',
        headers: {
          'Api-Key': key,
          'User-Agent': deps.userAgent,
          'Content-Type': 'application/json',
          Accept: '*/*',
        },
        body: JSON.stringify({ file_id: result.fileId }),
      },
      downloadTimeoutMs,
      async (response) => {
        if (!response.ok) {
          let message = '';
          let remaining: number | undefined;
          try {
            const errorBody: unknown = await response.json();
            if (isRecord(errorBody)) {
              if (typeof errorBody.message === 'string') {
                message = errorBody.message;
              }
              if (typeof errorBody.remaining === 'number') {
                remaining = errorBody.remaining;
              }
            }
          } catch {
            // An error body is best-effort; the HTTP status still classifies it.
          }
          throw new ProviderFailure(
            classifyOpenSubtitlesHttpError({
              status: response.status,
              message,
              remaining,
            }),
          );
        }
        return readJson(response);
      },
    );
    if (
      !isRecord(payload) ||
      typeof payload.link !== 'string' ||
      payload.link.trim().length === 0
    ) {
      throw new ProviderFailure('no-download');
    }
    const link = normalizeExternalSubtitleProviderUrl(payload.link);
    if (link === null) {
      throw new ProviderFailure('blocked-host');
    }
    const bytes = await timedFetch(
      link,
      { headers: { Accept: '*/*' } },
      downloadTimeoutMs,
      async (fileResponse) => {
        if (!fileResponse.ok) {
          if (fileResponse.status === 410) {
            throw new ProviderFailure('no-download');
          }
          throw new ProviderFailure(
            classifyOpenSubtitlesHttpError({ status: fileResponse.status }),
          );
        }
        return readFileBytes(fileResponse);
      },
    );
    const serverFileName =
      typeof payload.file_name === 'string' && payload.file_name.trim().length > 0
        ? payload.file_name.trim()
        : result.fileName;
    return parseDownloadedBytes(
      externalSubtitleDownloadFileName({
        fileName: serverFileName,
        format: result.format,
      }),
      bytes,
    );
  };

  return {
    async search(request) {
      const query =
        typeof request.query === 'string' ? request.query.trim() : '';
      if (
        query.length === 0 ||
        query.length > EXTERNAL_SUBTITLE_MAX_QUERY_LENGTH
      ) {
        return { ok: false, error: 'invalid-query' };
      }
      const filter = normalizeExternalSubtitleLanguageFilter(
        request.languageFilter,
      );
      const outcomes = await Promise.all(
        EXTERNAL_SUBTITLE_PROVIDERS.map((provider) => {
          switch (provider) {
            case 'subdl':
              return runProvider(provider, () => searchSubdl(query, filter));
            case 'opensubtitles':
              return runProvider(provider, () =>
                searchOpenSubtitles(query, filter),
              );
            case 'mysubs':
              return runProvider(provider, () => searchMySubs(query, filter));
            case 'opensubtitles-v3':
              return runProvider(provider, () =>
                searchOpenSubtitlesV3(query, filter),
              );
          }
        }),
      );
      return {
        ok: true,
        results: outcomes.flatMap((outcome) => outcome.results),
        providers: outcomes.map((outcome) => outcome.status),
      };
    },

    async download(request) {
      if (!isExternalSubtitleSearchResult(request?.result)) {
        return { ok: false, error: 'bad-response' };
      }
      const result = request.result;
      try {
        return result.provider === 'opensubtitles'
          ? await downloadOpenSubtitles(result)
          : await downloadDirect(result);
      } catch (error) {
        if (error instanceof ProviderFailure) {
          return { ok: false, error: error.code };
        }
        return { ok: false, error: 'download-failed' };
      }
    },
  };
}

/**
 * Real background wiring: keys stay in `chrome.storage.local` behind the
 * storage adapter, and the version in the user agent comes from the manifest.
 */
export function createBackgroundExternalSubtitleProviderHandlers(): ExternalSubtitleProviderHandlers {
  const storage = getRiffStorage();
  const version =
    typeof chrome !== 'undefined' &&
    typeof chrome.runtime?.getManifest === 'function'
      ? chrome.runtime.getManifest().version
      : '0.0.0';
  return createExternalSubtitleProviderHandlers({
    fetchImpl: (input, init) => fetch(input, init),
    getKey: (provider) => storage.getExternalSubtitleKey(provider),
    userAgent: `RiffEcho v${version}`,
  });
}
