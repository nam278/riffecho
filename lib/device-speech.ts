/**
 * Chrome on-device speech recognition (v1.33, ticket #130).
 *
 * Máy nghe defaults to Chrome's local Web Speech engine. This module is pure
 * TypeScript: feature detection, availability normalisation, the
 * final/interim reducer and the learner-facing error copy live here so they
 * can be tested without a browser. The weak local type declarations below
 * cover the Chrome 139 on-device surface the DOM lib still lacks
 * (`processLocally`, static `available`/`install`).
 *
 * The device engine never touches the network in RiffEcho's code: recognition
 * runs inside Chrome with `processLocally = true`, and this module has no
 * Chrome API, fetch or WebSocket dependency.
 */

/** The drill target is English, so both engines lock the same language. */
export const DEVICE_SPEECH_LANGUAGE = 'en-US';
/** Chrome's highest local quality for dictated speech. */
export const DEVICE_SPEECH_QUALITY = 'dictation';
/**
 * Chrome on macOS can report `dictation` as `unavailable` while the default
 * `command` pack is downloadable. Probing and installing must use the same
 * quality floor, or the pack downloads but `available()` keeps saying the
 * dictation model is missing.
 */
export const DEVICE_SPEECH_FALLBACK_QUALITY = 'command';
/** Chrome fires `end` between pauses; a short restart keeps the take live. */
export const DEVICE_SPEECH_RESTART_DELAY_MS = 150;
/** Stop restarting when Chrome ends the engine before any result arrives. */
export const DEVICE_SPEECH_MAX_RESTARTS = 5;

/**
 * Decision after Chrome ends recognition mid-take: restart once more, or give
 * up with the visible "Máy nghe đã dừng" hint. Any result resets the counter in
 * the hook, so a long take can pause and resume freely while an engine that
 * ends instantly cannot spin forever.
 */
export type DeviceSpeechRestartDecision = 'restart' | 'stop';

export function deviceRestartDecision(
  restarts: number,
): DeviceSpeechRestartDecision {
  return restarts >= DEVICE_SPEECH_MAX_RESTARTS ? 'stop' : 'restart';
}

export type DeviceSpeechAvailability =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable'
  | 'unsupported';

/**
 * `available()` resolves one of the four documented statuses. Anything else
 * (missing API, malformed payload, a rejected promise normalised by the
 * caller) is `unsupported` so the UI can still show one short hint.
 */
export function normalizeDeviceSpeechAvailability(
  value: unknown,
): DeviceSpeechAvailability {
  switch (value) {
    case 'available':
    case 'downloadable':
    case 'downloading':
    case 'unavailable':
    case 'unsupported':
      return value;
    default:
      return 'unsupported';
  }
}

/** Finals plus the in-flight partial of the current take. */
export type DeviceSpeechTranscript = {
  finals: string[];
  interim: string;
};

export interface DeviceSpeechAlternative {
  readonly transcript: string;
  readonly confidence?: number;
}

export interface DeviceSpeechResult {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: DeviceSpeechAlternative;
}

export interface DeviceSpeechResultList {
  readonly length: number;
  readonly [index: number]: DeviceSpeechResult;
}

/** Minimal view of `SpeechRecognitionEvent`. */
export interface DeviceSpeechResultEvent {
  /** Lowest result index changed by this event. */
  readonly resultIndex: number;
  readonly results: DeviceSpeechResultList;
}

export interface DeviceSpeechErrorEvent {
  /** Web Speech error code (`not-allowed`, `audio-capture`, …). */
  readonly error: string;
  readonly message?: string;
}

/**
 * Minimal local `SpeechRecognition` declaration. Chrome installs the
 * constructor as `SpeechRecognition` and keeps `webkitSpeechRecognition`;
 * only the members used by the hook are typed.
 */
export interface DeviceSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  processLocally: boolean;
  start(track?: MediaStreamTrack): void;
  stop(): void;
  abort(): void;
  onstart: (() => void) | null;
  onresult: ((event: DeviceSpeechResultEvent) => void) | null;
  onerror: ((event: DeviceSpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
}

export type DeviceSpeechQuality = 'command' | 'dictation';

export type DeviceSpeechAvailabilityOptions = {
  langs: string[];
  processLocally?: boolean;
  quality?: DeviceSpeechQuality | 'conversation';
};

export type DeviceSpeechInstallOptions = {
  langs: string[];
  /**
   * Chrome 158 only starts the pack download when `processLocally` is true,
   * even though the Web Speech spec says `install()` always targets on-device
   * packs. Keeping it explicit makes the click actually download.
   */
  processLocally?: boolean;
  quality?: DeviceSpeechQuality | 'conversation';
};

/** Minimal local declaration of the Chrome 139 constructor statics. */
export interface DeviceSpeechConstructor {
  new (): DeviceSpeechRecognition;
  available?: (
    options: DeviceSpeechAvailabilityOptions,
  ) => Promise<unknown>;
  install?: (options: DeviceSpeechInstallOptions) => Promise<unknown>;
}

export type DeviceSpeechGlobals = {
  SpeechRecognition?: unknown;
  webkitSpeechRecognition?: unknown;
};

export type DeviceSpeechSupport = {
  /** Usable constructor: standard name first, then the WebKit prefix. */
  ctor: DeviceSpeechConstructor | null;
  /** Either global constructor exists. */
  supported: boolean;
  /** The instance exposes `processLocally` (Chrome 139+). */
  processLocally: boolean;
  /** The constructor exposes static `available()`. */
  available: boolean;
  /** The constructor exposes static `install()`. */
  install: boolean;
  /** True only when the local engine (constructor + `processLocally`) exists. */
  onDevice: boolean;
};

function asConstructor(value: unknown): DeviceSpeechConstructor | null {
  return typeof value === 'function'
    ? (value as DeviceSpeechConstructor)
    : null;
}

function hasProcessLocally(ctor: DeviceSpeechConstructor): boolean {
  const prototype: unknown = ctor.prototype;
  return (
    prototype !== null &&
    typeof prototype === 'object' &&
    'processLocally' in prototype
  );
}

/**
 * Feature-detect the on-device engine. `processLocally` lives on the
 * prototype, so detection never constructs a recognition object. A prefixed
 * constructor alone is not enough: without `processLocally` recognition could
 * fall back to Chrome's server engine, which would break the local-only
 * promise.
 */
export function resolveDeviceSpeechSupport(
  globals: DeviceSpeechGlobals = globalThis as unknown as DeviceSpeechGlobals,
): DeviceSpeechSupport {
  const ctor =
    asConstructor(globals.SpeechRecognition) ??
    asConstructor(globals.webkitSpeechRecognition);
  if (ctor === null) {
    return {
      ctor: null,
      supported: false,
      processLocally: false,
      available: false,
      install: false,
      onDevice: false,
    };
  }

  const processLocally = hasProcessLocally(ctor);
  return {
    ctor,
    supported: true,
    processLocally,
    available: typeof ctor.available === 'function',
    install: typeof ctor.install === 'function',
    onDevice: processLocally,
  };
}

/**
 * Probe the on-device English pack without downloading anything: `available`
 * only reads Chrome's local state. This is the single probe shared by the
 * drill hook and the Nghe & Nói tab. A missing engine is `unsupported`; a
 * constructor without the static or a rejected reply is `unavailable`; a
 * malformed value normalizes to `unsupported` — never an invented download.
 */
export type DeviceSpeechProbe = {
  availability: DeviceSpeechAvailability;
  /**
   * The quality floor that produced `availability`; `install()` must use the
   * same floor so Chrome unmasks the tuple it actually downloaded.
   */
  quality: DeviceSpeechQuality;
};

/**
 * Probe the on-device English pack without downloading anything: `available`
 * only reads Chrome's local state. Dictation is preferred, but Chrome on
 * macOS reports it as unsupported while the default command pack is usable, so
 * the probe falls back to the default quality instead of hiding the install.
 * A missing engine is `unsupported`; a constructor without the static or a
 * rejected reply is `unavailable`; a malformed value normalizes to
 * `unsupported` — never an invented download.
 */
export async function probeDeviceSpeech(
  globals?: DeviceSpeechGlobals,
): Promise<DeviceSpeechProbe> {
  const support = resolveDeviceSpeechSupport(globals);
  const ctor = support.ctor;
  if (!support.onDevice || ctor === null) {
    return {
      availability: 'unsupported',
      quality: DEVICE_SPEECH_FALLBACK_QUALITY,
    };
  }
  if (typeof ctor.available !== 'function') {
    return {
      availability: 'unavailable',
      quality: DEVICE_SPEECH_QUALITY,
    };
  }

  const ask = async (
    quality: DeviceSpeechQuality,
  ): Promise<DeviceSpeechAvailability> => {
    const value = await ctor.available?.({
      langs: [DEVICE_SPEECH_LANGUAGE],
      processLocally: true,
      quality,
    });
    return normalizeDeviceSpeechAvailability(value);
  };

  try {
    const dictation = await ask(DEVICE_SPEECH_QUALITY);
    if (dictation !== 'unavailable') {
      return { availability: dictation, quality: DEVICE_SPEECH_QUALITY };
    }
    const fallback = await ask(DEVICE_SPEECH_FALLBACK_QUALITY);
    return {
      availability: fallback,
      quality: DEVICE_SPEECH_FALLBACK_QUALITY,
    };
  } catch {
    return {
      availability: 'unavailable',
      quality: DEVICE_SPEECH_FALLBACK_QUALITY,
    };
  }
}

/** Convenience wrapper for callers that only need the status. */
export async function probeDeviceSpeechAvailability(
  globals?: DeviceSpeechGlobals,
): Promise<DeviceSpeechAvailability> {
  return (await probeDeviceSpeech(globals)).availability;
}

/**
 * Fold one `SpeechRecognitionEvent` into the current take transcript.
 * `resultIndex` points at the first changed result: final results are
 * appended in order (once), the last partial replaces the previous interim,
 * and an event whose changed slice has no partial clears the interim a final
 * just superseded.
 */
export function applyDeviceSpeechResult(
  state: DeviceSpeechTranscript,
  event: DeviceSpeechResultEvent,
): DeviceSpeechTranscript {
  const results = event.results;
  const start = Math.max(0, event.resultIndex);
  if (start >= results.length) {
    return state;
  }

  const finals = [...state.finals];
  let interim = '';
  for (let index = start; index < results.length; index += 1) {
    const result = results[index];
    if (result === undefined) {
      continue;
    }
    const transcript = result[0]?.transcript ?? '';
    if (result.isFinal) {
      const text = transcript.trim();
      if (text.length > 0) {
        finals.push(text);
      }
    } else {
      interim = transcript;
    }
  }
  return { finals, interim };
}

export type DeviceSpeechErrorKind =
  | 'pack-missing'
  | 'unsupported'
  | 'not-allowed'
  | 'audio-capture'
  | 'network'
  | 'aborted';

/** Shown when the English pack is not installed yet. */
export const DEVICE_SPEECH_PACK_MISSING_COPY =
  'Chưa có gói tiếng Anh trên máy; tải gói trong Cài đặt → Nghe & Nói; bản ghi vẫn nằm trên máy.';
/** Shown when Chrome has no local recognition engine at all. */
export const DEVICE_SPEECH_UNSUPPORTED_COPY =
  'Chrome này chưa hỗ trợ nhận dạng giọng nói trên máy; bản ghi vẫn nằm trên máy.';
/** Shown when local recognition stops or cannot start mid-take. */
export const DEVICE_SPEECH_STOPPED_COPY =
  'Máy nghe đã dừng; bản ghi vẫn nằm trên máy.';
/** Shown when the recognition permission (microphone) was denied. */
export const DEVICE_SPEECH_NOT_ALLOWED_COPY =
  'Chưa được cấp quyền micro để nhận dạng trên máy; bản ghi vẫn nằm trên máy.';
/** Shown when Chrome cannot open the microphone at all. */
export const DEVICE_SPEECH_AUDIO_CAPTURE_COPY =
  'Không mở được micro để nhận dạng trên máy; bản ghi vẫn nằm trên máy.';
/** Shown when local recognition reports a transport failure. */
export const DEVICE_SPEECH_NETWORK_COPY =
  'Nhận dạng trên máy gặp lỗi mạng; bản ghi vẫn nằm trên máy.';
/**
 * Shown when the embedding page blocks the on-device recognition policy
 * inside the in-page iframe. The learner fixes it by recording in the Chrome
 * side panel, so the card offers that handoff instead of a silent fallback.
 */
export const DEVICE_SPEECH_POLICY_BLOCKED_COPY =
  'Trang YouTube chặn nhận dạng trên máy trong panel nhúng (Permissions-Policy); bản ghi vẫn nằm trên máy — ghi trong side panel Chrome.';
/** Intentional abort; the hook keeps this out of the visible error slot. */
export const DEVICE_SPEECH_ABORTED_COPY = 'Đã dừng nhận dạng trên máy.';

/**
 * `not-allowed` / `service-not-allowed` inside the in-page iframe means the
 * page's Permissions-Policy blocked `on-device-speech-recognition`, which no
 * in-iframe retry can grant.
 */
export function isDeviceSpeechPolicyBlocked(code: unknown): boolean {
  return code === 'not-allowed' || code === 'service-not-allowed';
}

export function deviceSpeechErrorMessage(
  kind: DeviceSpeechErrorKind,
): string {
  switch (kind) {
    case 'pack-missing':
      return DEVICE_SPEECH_PACK_MISSING_COPY;
    case 'not-allowed':
      return DEVICE_SPEECH_NOT_ALLOWED_COPY;
    case 'audio-capture':
      return DEVICE_SPEECH_AUDIO_CAPTURE_COPY;
    case 'network':
      return DEVICE_SPEECH_NETWORK_COPY;
    case 'aborted':
      return DEVICE_SPEECH_ABORTED_COPY;
    case 'unsupported':
      return DEVICE_SPEECH_UNSUPPORTED_COPY;
  }
}

/**
 * Map a raw Web Speech error code to a visible hint kind. `no-speech` and
 * `bad-grammar` are not failures for this product (the hook restarts after
 * silence), so they return null and stay out of the error slot.
 */
export function deviceSpeechErrorKindFromCode(
  code: unknown,
): DeviceSpeechErrorKind | null {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'not-allowed';
    case 'audio-capture':
      return 'audio-capture';
    case 'network':
      return 'network';
    case 'aborted':
      return 'aborted';
    case 'language-not-supported':
      return 'pack-missing';
    default:
      return null;
  }
}
