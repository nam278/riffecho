/**
 * Live microphone transcription for Luyện (v1.30, ticket #112; device engine
 * added in v1.33, ticket #130).
 *
 * Three engines share one controller:
 * - Device (default): Chrome's on-device Web Speech recognition with
 *   `processLocally = true`. Audio never leaves the machine; recognition opens
 *   its own microphone, so the take's `MediaStream` is ignored.
 * - TinyASR (`tinyasr`): optional on-device WebAssembly engine. The exact take
 *   stream feeds the same 16 kHz AudioWorklet and streams PCM to a worker;
 *   model bytes come from the local IndexedDB cache and audio never leaves
 *   the machine.
 * - Gemini (`gemini`): the exact `MediaStream` the take recorder starts
 *   feeds a 16 kHz mono AudioWorklet that streams base64 PCM to Gemini Live
 *   through the constrained WebSocket. Capture starts in parallel with
 *   token/setup so the first words are not lost.
 *
 * The transcript belongs to the current recording only: no persistence, no
 * per-take map. Any failure sets one short hint and closes only this hook —
 * the local MediaRecorder take is never touched, and the device path never
 * calls the token endpoint or opens a socket. Inside the in-page iframe, a
 * Permissions-Policy block on `on-device-speech-recognition` is reported as
 * `policyBlocked` so the card can hand the take to the Chrome side panel.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';

import {
  DEVICE_SPEECH_LANGUAGE,
  DEVICE_SPEECH_POLICY_BLOCKED_COPY,
  DEVICE_SPEECH_RESTART_DELAY_MS,
  DEVICE_SPEECH_STOPPED_COPY,
  DEVICE_SPEECH_UNSUPPORTED_COPY,
  applyDeviceSpeechResult,
  deviceRestartDecision,
  deviceSpeechErrorMessage,
  deviceSpeechErrorKindFromCode,
  isDeviceSpeechPolicyBlocked,
  probeDeviceSpeechAvailability,
  resolveDeviceSpeechSupport,
  type DeviceSpeechAvailability,
  type DeviceSpeechErrorEvent,
  type DeviceSpeechRecognition,
  type DeviceSpeechResultEvent,
} from '@/lib/device-speech';

import {
  applyLiveServerEvent,
  buildLiveAudioMessage,
  buildLiveAudioStreamEndMessage,
  buildLiveTranscribeSetupMessage,
  liveTranscriptText,
  liveTranscribeSocketUrl,
  parseLiveServerMessage,
  type LiveServerEvent,
  type LiveTranscribeModelId,
  type LiveTranscriptEngine,
  type LiveTranscriptStatus,
} from '@/lib/live-transcribe';
import { AUTO_STOP_MAX_MS } from '@/lib/recorder';
import { TINYASR_ERROR_FAILED } from '@/lib/tinyasr/core';
import {
  TinyasrEngine,
  tinyasrEngineErrorMessage,
  type TinyasrTake,
} from '@/lib/tinyasr/engine';
import { createIndexedDbTinyasrStore } from '@/lib/tinyasr/model';

import {
  LIVE_TRANSCRIPT_UNSUPPORTED_COPY,
  requestLiveTranscribeToken,
} from '../live-transcribe';

export const LIVE_TRANSCRIBE_WORKLET_FILE = 'live-transcribe-worklet.js';
export const LIVE_TRANSCRIBE_PROCESSOR = 'riff-live-transcribe';

/**
 * Audio held until setup completes: the longest take, at one 100 ms chunk, so
 * a slow setup never drops the start of the sentence.
 */
export const LIVE_TRANSCRIBE_PENDING_MAX_CHUNKS = AUTO_STOP_MAX_MS / 100;
/** Let the server finish the last sentence after `audioStreamEnd`. */
export const LIVE_TRANSCRIBE_STOP_WAIT_MS = 1_500;
/** A socket that never completes setup is a visible fallback, not a hang. */
export const LIVE_TRANSCRIBE_SETUP_TIMEOUT_MS = 5_000;
/** The on-device engine's `end` after `stop()`; without it, settle anyway. */
export const DEVICE_SPEECH_STOP_WAIT_MS = 2_000;

export type LiveTranscriptSessionState = {
  status: LiveTranscriptStatus;
  interim: string;
  finals: string[];
  error: string | null;
  /** The in-page iframe blocked on-device recognition by policy. */
  policyBlocked: boolean;
};

export type LiveTranscriptController = LiveTranscriptSessionState & {
  /** Finals plus interim, ready to render. */
  text: string;
  /** Which engine `start()` drives; device is the default. */
  engine: LiveTranscriptEngine;
  /** On-device English pack status; null while Gemini is preferred. */
  availability: DeviceSpeechAvailability | null;
  /** Called exactly when MediaRecorder starts; clears the previous transcript. */
  start: (stream: MediaStream) => void;
  /** Called exactly when MediaRecorder stops; keeps the final transcript. */
  stop: () => void;
  /** Riff/video/take/panel boundary: abort and drop the transcript. */
  clear: () => void;
};

export type UseLiveTranscriptOptions = {
  /** False for an unsupported engine or before settings load. */
  enabled: boolean;
  /** System on-device, optional TinyASR on-device, or opt-in Gemini Live. */
  engine: LiveTranscriptEngine;
  /**
   * v1.33: inside the in-page iframe, a `not-allowed`/
   * `service-not-allowed` recognition error is the page's Permissions-Policy
   * block, not a missing microphone grant. The card offers the side-panel
   * handoff instead of a silent fallback.
   */
  inPageFrame?: boolean;
};

const ERROR_KEY_MISSING =
  'Chưa có API key Google Gemini cho Máy nghe. Thêm key trong Cài đặt → AI (chọn Google Gemini), hoặc xem Cài đặt → Luyện tập; bản ghi vẫn nằm trên máy.';
const ERROR_FAILED =
  'Không kết nối được nghe trực tiếp; bản ghi vẫn nằm trên máy.';

const INITIAL_STATE: LiveTranscriptSessionState = {
  status: 'idle',
  interim: '',
  finals: [],
  error: null,
  policyBlocked: false,
};

type LiveSession = {
  id: number;
  stream: MediaStream;
  context: AudioContext | null;
  source: MediaStreamAudioSourceNode | null;
  node: AudioWorkletNode | null;
  gain: GainNode | null;
  ws: WebSocket | null;
  setupComplete: boolean;
  finishing: boolean;
  closed: boolean;
  pending: ArrayBuffer[];
  stopTimer: number | null;
  setupTimer: number | null;
};

type LiveRuntime = {
  mountedRef: MutableRefObject<boolean>;
  sessionRef: MutableRefObject<LiveSession | null>;
  runIdRef: MutableRefObject<number>;
  setState: Dispatch<SetStateAction<LiveTranscriptSessionState>>;
};

type DeviceSession = {
  id: number;
  recognition: DeviceSpeechRecognition;
  closed: boolean;
  /** `stop()` was called intentionally: keep finals, never restart. */
  stopping: boolean;
  /** Consecutive restarts without a result; guards an instant end/start loop. */
  restarts: number;
  restartTimer: number | null;
  stopTimer: number | null;
};

type DeviceRuntime = {
  mountedRef: MutableRefObject<boolean>;
  deviceRef: MutableRefObject<DeviceSession | null>;
  runIdRef: MutableRefObject<number>;
  setState: Dispatch<SetStateAction<LiveTranscriptSessionState>>;
  /** The iframe's Permissions-Policy can block on-device recognition. */
  inPageFrame: boolean;
};

type TinyasrHookSession = {
  id: number;
  take: TinyasrTake;
  closed: boolean;
  stopping: boolean;
};

type TinyasrRuntime = {
  mountedRef: MutableRefObject<boolean>;
  tinyasrRef: MutableRefObject<TinyasrHookSession | null>;
  engineRef: MutableRefObject<TinyasrEngine | null>;
  runIdRef: MutableRefObject<number>;
  setState: Dispatch<SetStateAction<LiveTranscriptSessionState>>;
};

function workletModuleUrl(): string {
  if (
    typeof chrome !== 'undefined' &&
    chrome.runtime?.getURL !== undefined
  ) {
    return chrome.runtime.getURL(LIVE_TRANSCRIBE_WORKLET_FILE);
  }
  return `/${LIVE_TRANSCRIBE_WORKLET_FILE}`;
}

function tinyasrWasmUrl(): string {
  if (
    typeof chrome !== 'undefined' &&
    chrome.runtime?.getURL !== undefined
  ) {
    return chrome.runtime.getURL('tinyasr/tinyasr.wasm');
  }
  return '/tinyasr/tinyasr.wasm';
}

function isCurrent(runtime: LiveRuntime, session: LiveSession): boolean {
  return (
    runtime.mountedRef.current &&
    runtime.runIdRef.current === session.id &&
    runtime.sessionRef.current === session &&
    !session.closed
  );
}

function sendJson(session: LiveSession, payload: unknown): boolean {
  const ws = session.ws;
  if (ws === null || ws.readyState !== WebSocket.OPEN) {
    return false;
  }
  try {
    ws.send(JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

function closeSession(runtime: LiveRuntime, session: LiveSession): void {
  if (session.closed) {
    return;
  }
  session.closed = true;

  if (session.stopTimer !== null) {
    window.clearTimeout(session.stopTimer);
    session.stopTimer = null;
  }
  if (session.setupTimer !== null) {
    window.clearTimeout(session.setupTimer);
    session.setupTimer = null;
  }

  const ws = session.ws;
  session.ws = null;
  if (ws !== null) {
    ws.onopen = null;
    ws.onmessage = null;
    ws.onerror = null;
    ws.onclose = null;
    try {
      if (
        ws.readyState === WebSocket.CONNECTING ||
        ws.readyState === WebSocket.OPEN
      ) {
        ws.close();
      }
    } catch {
      // The server may have closed it first.
    }
  }

  if (session.node !== null) {
    session.node.port.onmessage = null;
  }
  try {
    session.source?.disconnect();
    session.node?.disconnect();
    session.gain?.disconnect();
  } catch {
    // Nodes can already be disconnected by a failed graph setup.
  }

  const context = session.context;
  session.context = null;
  if (context !== null && context.state !== 'closed') {
    void context.close().catch(() => undefined);
  }

  session.pending = [];
  if (runtime.sessionRef.current === session) {
    runtime.sessionRef.current = null;
  }
}

/** A partial the engine never made final was still heard. */
function keepHeard(state: LiveTranscriptSessionState): LiveTranscriptSessionState {
  const interim = state.interim.trim();
  return {
    ...state,
    finals: interim === '' ? state.finals : [...state.finals, interim],
    interim: '',
  };
}

/**
 * A session that ended because it should. An error raised on the way out is a
 * hint when words were heard; with none, it is why the take has no words.
 */
function settled(
  state: LiveTranscriptSessionState,
): LiveTranscriptSessionState {
  if (state.status === 'error') {
    return state;
  }
  const heard = keepHeard(state);
  return {
    ...heard,
    status: heard.error !== null && heard.finals.length === 0 ? 'error' : 'done',
  };
}

function failed(
  state: LiveTranscriptSessionState,
  message: string,
  /** The learner had already stopped the take. */
  stopped: boolean,
): LiveTranscriptSessionState {
  const heard = keepHeard({ ...state, error: message });
  return stopped ? settled(heard) : { ...heard, status: 'error' };
}

function failSession(
  runtime: LiveRuntime,
  session: LiveSession,
  message: string,
): void {
  if (session.closed) {
    return;
  }
  if (isCurrent(runtime, session)) {
    const stopped = session.finishing;
    runtime.setState((previous) => failed(previous, message, stopped));
  }
  closeSession(runtime, session);
}

function settleDone(runtime: LiveRuntime, session: LiveSession): void {
  if (session.closed) {
    return;
  }
  closeSession(runtime, session);
  if (
    runtime.mountedRef.current &&
    runtime.runIdRef.current === session.id
  ) {
    runtime.setState(settled);
  }
}

function clearSetupTimer(session: LiveSession): void {
  if (session.setupTimer !== null) {
    window.clearTimeout(session.setupTimer);
    session.setupTimer = null;
  }
}

/**
 * Bound both the normal socket setup and a stop that arrived before setup.
 * An existing deadline is kept: stopping must not extend the wait, and opening
 * the socket after a stop must not restart it.
 */
function armSetupTimer(runtime: LiveRuntime, session: LiveSession): void {
  if (session.setupTimer !== null) {
    return;
  }
  session.setupTimer = window.setTimeout(() => {
    session.setupTimer = null;
    if (!session.setupComplete && !session.closed) {
      failSession(runtime, session, ERROR_FAILED);
    }
  }, LIVE_TRANSCRIBE_SETUP_TIMEOUT_MS);
}

function armStopTimer(runtime: LiveRuntime, session: LiveSession): void {
  if (session.stopTimer !== null) {
    return;
  }
  session.stopTimer = window.setTimeout(() => {
    session.stopTimer = null;
    settleDone(runtime, session);
  }, LIVE_TRANSCRIBE_STOP_WAIT_MS);
}

function finishSession(runtime: LiveRuntime, session: LiveSession): void {
  if (session.closed || session.finishing) {
    return;
  }
  session.finishing = true;

  if (session.setupComplete) {
    if (!sendJson(session, buildLiveAudioStreamEndMessage())) {
      failSession(runtime, session, ERROR_FAILED);
      return;
    }
    armStopTimer(runtime, session);
    return;
  }

  // Stop arrived while token/socket/setup were still pending. Keep the
  // session and the buffered PCM alive: setup-complete will flush the chunks,
  // send audioStreamEnd and start the final wait. The setup deadline bounds
  // this wait and ends in the visible error state, never the empty one.
  armSetupTimer(runtime, session);
}

/** Send every buffered chunk; keep them only if the socket accepted them. */
function flushPending(session: LiveSession): boolean {
  if (session.pending.length === 0) {
    return true;
  }
  for (const chunk of session.pending) {
    if (!sendJson(session, buildLiveAudioMessage(new Uint8Array(chunk)))) {
      return false;
    }
  }
  session.pending = [];
  return true;
}

function handleAudioChunk(
  session: LiveSession,
  data: unknown,
): void {
  if (
    session.closed ||
    session.finishing ||
    !(data instanceof ArrayBuffer) ||
    data.byteLength === 0
  ) {
    return;
  }

  if (!session.setupComplete) {
    session.pending.push(data);
    if (session.pending.length > LIVE_TRANSCRIBE_PENDING_MAX_CHUNKS) {
      session.pending.shift();
    }
    return;
  }

  sendJson(session, buildLiveAudioMessage(new Uint8Array(data)));
}

function applyEvent(
  runtime: LiveRuntime,
  session: LiveSession,
  event: LiveServerEvent,
): void {
  if (!isCurrent(runtime, session)) {
    return;
  }

  if (event.type === 'setup-complete') {
    if (session.setupComplete) {
      return;
    }
    session.setupComplete = true;
    clearSetupTimer(session);
    if (!flushPending(session)) {
      failSession(runtime, session, ERROR_FAILED);
      return;
    }
    runtime.setState((previous) => ({
      ...previous,
      status: 'listening',
    }));

    if (session.finishing) {
      // The learner stopped before setup; the buffered speech is now sent, so
      // close the stream and give the server the same short final window.
      if (!sendJson(session, buildLiveAudioStreamEndMessage())) {
        failSession(runtime, session, ERROR_FAILED);
        return;
      }
      armStopTimer(runtime, session);
    }
    return;
  }

  if (event.type === 'interim') {
    runtime.setState((previous) => ({
      ...previous,
      status: 'listening',
      interim: event.text,
    }));
    return;
  }

  if (event.type === 'final') {
    runtime.setState((previous) => {
      const transcript = applyLiveServerEvent(
        { finals: previous.finals, interim: previous.interim },
        event,
      );
      return {
        ...previous,
        status: 'listening',
        finals: transcript.finals,
        interim: transcript.interim,
      };
    });
    return;
  }

  if (event.type === 'error') {
    failSession(runtime, session, ERROR_FAILED);
    return;
  }

  // goAway: finish gracefully rather than showing a failure.
  finishSession(runtime, session);
}

async function readServerText(data: unknown): Promise<string | null> {
  if (typeof data === 'string') {
    return data;
  }
  if (data instanceof ArrayBuffer) {
    return new TextDecoder().decode(data);
  }
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    return data.text();
  }
  return null;
}

function openSocket(
  runtime: LiveRuntime,
  session: LiveSession,
  token: string,
  modelId: LiveTranscribeModelId,
): void {
  let ws: WebSocket;
  try {
    ws = new WebSocket(liveTranscribeSocketUrl(token));
  } catch {
    failSession(runtime, session, ERROR_FAILED);
    return;
  }
  session.ws = ws;

  ws.onopen = () => {
    if (!isCurrent(runtime, session)) {
      return;
    }
    if (!sendJson(session, buildLiveTranscribeSetupMessage(modelId))) {
      failSession(runtime, session, ERROR_FAILED);
      return;
    }
    // Keep a deadline armed by a stop that arrived before the socket opened:
    // opening must not extend how long the learner waits after stopping.
    armSetupTimer(runtime, session);
  };

  ws.onmessage = (event: MessageEvent) => {
    void (async () => {
      const text = await readServerText(event.data);
      if (text === null || !isCurrent(runtime, session)) {
        return;
      }
      const serverEvent = parseLiveServerMessage(text);
      if (serverEvent !== null) {
        applyEvent(runtime, session, serverEvent);
      }
    })();
  };

  ws.onerror = () => {
    // A normal stream-end teardown can surface as an error; after setup the
    // buffered/streamed speech is already with the server, so let the close
    // (or the settle timer) finish the transcript. Before setup, any error is
    // a failed setup and must not look like an empty recording.
    if (!session.finishing || !session.setupComplete) {
      failSession(runtime, session, ERROR_FAILED);
    }
  };

  ws.onclose = () => {
    if (session.closed) {
      return;
    }
    // Only a stream that reached `setupComplete` can settle as done after a
    // stop. A close during setup is a failed setup: show the short hint
    // instead of the "heard nothing" empty state.
    if (session.finishing && session.setupComplete) {
      settleDone(runtime, session);
    } else {
      failSession(runtime, session, ERROR_FAILED);
    }
  };
}

async function startCapture(session: LiveSession): Promise<void> {
  const context = new AudioContext({
    sampleRate: 16_000,
  });
  session.context = context;
  if (Math.round(context.sampleRate) !== 16_000) {
    throw new Error('unexpected-sample-rate');
  }

  await context.audioWorklet.addModule(workletModuleUrl());
  if (session.closed) {
    throw new Error('cancelled');
  }
  const source = context.createMediaStreamSource(session.stream);
  const node = new AudioWorkletNode(context, LIVE_TRANSCRIBE_PROCESSOR);
  const gain = context.createGain();
  // Zero gain keeps the mic out of the learner's speakers while the graph is
  // still pulled by the destination clock.
  gain.gain.value = 0;

  session.source = source;
  session.node = node;
  session.gain = gain;
  node.port.onmessage = (event: MessageEvent) => {
    handleAudioChunk(session, event.data);
  };

  source.connect(node);
  node.connect(gain);
  gain.connect(context.destination);
  await context.resume();
  if (session.closed) {
    throw new Error('cancelled');
  }
}

async function beginSession(
  runtime: LiveRuntime,
  session: LiveSession,
): Promise<void> {
  const tokenPromise = requestLiveTranscribeToken();
  try {
    await startCapture(session);
  } catch {
    failSession(runtime, session, ERROR_FAILED);
    return;
  }

  const response = await tokenPromise.catch(
    () => ({ ok: false as const, reason: 'failed' as const }),
  );
  if (!isCurrent(runtime, session)) {
    return;
  }
  if (!response.ok) {
    failSession(
      runtime,
      session,
      response.reason === 'key-missing'
        ? ERROR_KEY_MISSING
        : response.reason === 'unsupported'
          ? LIVE_TRANSCRIPT_UNSUPPORTED_COPY
          : ERROR_FAILED,
    );
    return;
  }

  openSocket(runtime, session, response.token, response.modelId);
}

function isCurrentDevice(
  runtime: DeviceRuntime,
  session: DeviceSession,
): boolean {
  return (
    runtime.mountedRef.current &&
    runtime.runIdRef.current === session.id &&
    runtime.deviceRef.current === session &&
    !session.closed
  );
}

function clearDeviceTimer(session: DeviceSession): void {
  if (session.restartTimer !== null) {
    window.clearTimeout(session.restartTimer);
    session.restartTimer = null;
  }
}

function closeDeviceSession(
  runtime: DeviceRuntime,
  session: DeviceSession,
): void {
  if (session.closed) {
    return;
  }
  session.closed = true;
  clearDeviceTimer(session);
  if (session.stopTimer !== null) {
    window.clearTimeout(session.stopTimer);
    session.stopTimer = null;
  }

  const recognition = session.recognition;
  recognition.onstart = null;
  recognition.onresult = null;
  recognition.onerror = null;
  recognition.onend = null;
  try {
    recognition.abort();
  } catch {
    // The engine may already be idle or detached.
  }

  if (runtime.deviceRef.current === session) {
    runtime.deviceRef.current = null;
  }
}

function failDeviceSession(
  runtime: DeviceRuntime,
  session: DeviceSession,
  message: string,
  policyBlocked = false,
): void {
  if (session.closed) {
    return;
  }
  if (isCurrentDevice(runtime, session)) {
    const stopped = session.stopping;
    runtime.setState((previous) => ({
      ...failed(previous, message, stopped),
      policyBlocked,
    }));
  }
  closeDeviceSession(runtime, session);
}

function settleDeviceDone(
  runtime: DeviceRuntime,
  session: DeviceSession,
): void {
  if (session.closed) {
    return;
  }
  session.stopping = true;
  clearDeviceTimer(session);
  if (
    runtime.mountedRef.current &&
    runtime.runIdRef.current === session.id
  ) {
    runtime.setState(settled);
  }
  closeDeviceSession(runtime, session);
}

/**
 * One restart attempt per `end`, bounded by `deviceRestartDecision`. Any
 * result resets the counter, so a long take can pause and resume freely while
 * an engine that ends instantly cannot spin forever.
 */
function restartDeviceSession(
  runtime: DeviceRuntime,
  session: DeviceSession,
): void {
  if (!isCurrentDevice(runtime, session) || session.stopping) {
    return;
  }
  if (deviceRestartDecision(session.restarts) === 'stop') {
    failDeviceSession(runtime, session, DEVICE_SPEECH_STOPPED_COPY);
    return;
  }
  session.restarts += 1;
  try {
    session.recognition.start();
  } catch {
    failDeviceSession(runtime, session, DEVICE_SPEECH_STOPPED_COPY);
  }
}

function deviceFailureMessage(code: unknown): string {
  const kind = deviceSpeechErrorKindFromCode(code);
  return kind === null
    ? DEVICE_SPEECH_UNSUPPORTED_COPY
    : deviceSpeechErrorMessage(kind);
}

function startDeviceSession(
  runtime: DeviceRuntime,
  session: DeviceSession,
): void {
  const recognition = session.recognition;

  recognition.onstart = () => {
    if (!isCurrentDevice(runtime, session)) {
      return;
    }
    runtime.setState((previous) => ({
      ...previous,
      status: 'listening',
    }));
  };

  recognition.onresult = (event: DeviceSpeechResultEvent) => {
    if (!isCurrentDevice(runtime, session)) {
      return;
    }
    session.restarts = 0;
    runtime.setState((previous) => {
      const transcript = applyDeviceSpeechResult(
        { finals: previous.finals, interim: previous.interim },
        event,
      );
      return {
        ...previous,
        status: 'listening',
        finals: transcript.finals,
        interim: transcript.interim,
      };
    });
  };

  recognition.onerror = (event: DeviceSpeechErrorEvent) => {
    if (!isCurrentDevice(runtime, session)) {
      return;
    }
    const code = typeof event?.error === 'string' ? event.error : '';
    // Silence is not a failure: `end` restarts while the take is still live.
    if (code === 'no-speech' || code === 'aborted') {
      return;
    }
    // Inside the in-page iframe, `not-allowed`/`service-not-allowed` is the
    // page's Permissions-Policy block: retrying cannot grant it, so the card
    // switches to the Chrome side panel instead of falling back silently.
    const policyBlocked =
      runtime.inPageFrame && isDeviceSpeechPolicyBlocked(code);
    const message = policyBlocked
      ? DEVICE_SPEECH_POLICY_BLOCKED_COPY
      : deviceFailureMessage(code);
    if (session.stopping) {
      // Keep the session: a last result may still come before `end`, which
      // settles with this error.
      runtime.setState((previous) => ({
        ...previous,
        error: message,
        policyBlocked,
      }));
      return;
    }
    failDeviceSession(runtime, session, message, policyBlocked);
  };

  recognition.onend = () => {
    if (!isCurrentDevice(runtime, session)) {
      return;
    }
    if (session.stopping) {
      settleDeviceDone(runtime, session);
      return;
    }
    clearDeviceTimer(session);
    // The next engine session starts from nothing: what was still partial
    // would be overwritten by its first result.
    runtime.setState(keepHeard);
    session.restartTimer = window.setTimeout(() => {
      session.restartTimer = null;
      restartDeviceSession(runtime, session);
    }, DEVICE_SPEECH_RESTART_DELAY_MS);
  };

  try {
    recognition.start();
  } catch {
    failDeviceSession(runtime, session, DEVICE_SPEECH_UNSUPPORTED_COPY);
  }
}

function ensureTinyasrEngine(runtime: TinyasrRuntime): TinyasrEngine {
  if (runtime.engineRef.current !== null) {
    return runtime.engineRef.current;
  }
  const store = createIndexedDbTinyasrStore();
  const engine = new TinyasrEngine({
    getModel: () => store.read(),
    workletUrl: workletModuleUrl(),
    createAudioContext: () => new AudioContext({ sampleRate: 16_000 }),
    requireNativeSampleRate: true,
    wasmUrl: tinyasrWasmUrl(),
  });
  runtime.engineRef.current = engine;
  return engine;
}

function disposeTinyasrEngine(runtime: TinyasrRuntime): void {
  const engine = runtime.engineRef.current;
  runtime.engineRef.current = null;
  engine?.dispose();
}

function isCurrentTinyasr(
  runtime: TinyasrRuntime,
  session: TinyasrHookSession,
): boolean {
  return (
    runtime.mountedRef.current &&
    runtime.runIdRef.current === session.id &&
    runtime.tinyasrRef.current === session &&
    !session.closed
  );
}

function closeTinyasrSession(
  runtime: TinyasrRuntime,
  session: TinyasrHookSession,
): void {
  if (session.closed) {
    return;
  }
  session.closed = true;
  try {
    session.take.cancel();
  } catch {
    // Already finished or disposed.
  }
  if (runtime.tinyasrRef.current === session) {
    runtime.tinyasrRef.current = null;
  }
}

function failTinyasrSession(
  runtime: TinyasrRuntime,
  session: TinyasrHookSession,
  message: string,
): void {
  if (session.closed) {
    return;
  }
  if (isCurrentTinyasr(runtime, session)) {
    runtime.setState((previous) =>
      failed(previous, message, session.stopping),
    );
  }
  closeTinyasrSession(runtime, session);
}

function finishTinyasrSession(
  runtime: TinyasrRuntime,
  session: TinyasrHookSession,
): void {
  if (session.closed || session.stopping) {
    return;
  }
  session.stopping = true;
  void session.take
    .stop()
    .then((finalText) => {
      if (session.closed) {
        return;
      }
      session.closed = true;
      if (
        runtime.mountedRef.current &&
        runtime.runIdRef.current === session.id &&
        runtime.tinyasrRef.current === session
      ) {
        const text = finalText.trim();
        runtime.setState((previous) =>
          settled({
            ...previous,
            finals: text.length > 0 ? [text] : [],
            interim: '',
          }),
        );
      }
      if (runtime.tinyasrRef.current === session) {
        runtime.tinyasrRef.current = null;
      }
    })
    .catch(() => {
      failTinyasrSession(runtime, session, TINYASR_ERROR_FAILED);
    });
}

export function useLiveTranscript({
  enabled,
  engine,
  inPageFrame = false,
}: UseLiveTranscriptOptions): LiveTranscriptController {
  const [state, setState] = useState<LiveTranscriptSessionState>(INITIAL_STATE);
  const [availability, setAvailability] =
    useState<DeviceSpeechAvailability | null>(null);
  const sessionRef = useRef<LiveSession | null>(null);
  const deviceRef = useRef<DeviceSession | null>(null);
  const tinyasrRef = useRef<TinyasrHookSession | null>(null);
  const tinyasrEngineRef = useRef<TinyasrEngine | null>(null);
  const runIdRef = useRef(0);
  const mountedRef = useRef(true);

  const runtime: LiveRuntime = {
    mountedRef,
    sessionRef,
    runIdRef,
    setState,
  };
  const deviceRuntime: DeviceRuntime = {
    mountedRef,
    deviceRef,
    runIdRef,
    setState,
    inPageFrame,
  };
  const tinyasrRuntime: TinyasrRuntime = {
    mountedRef,
    tinyasrRef,
    engineRef: tinyasrEngineRef,
    runIdRef,
    setState,
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runIdRef.current += 1;
      const session = sessionRef.current;
      if (session !== null) {
        closeSession(runtime, session);
      }
      const deviceSession = deviceRef.current;
      if (deviceSession !== null) {
        closeDeviceSession(deviceRuntime, deviceSession);
      }
      const tinyasrSession = tinyasrRef.current;
      if (tinyasrSession !== null) {
        closeTinyasrSession(tinyasrRuntime, tinyasrSession);
      }
      disposeTinyasrEngine(tinyasrRuntime);
    };
    // Runtime/refs are stable across renders; cleanup only runs on unmount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = useCallback(
    (stream: MediaStream) => {
      const id = runIdRef.current + 1;
      runIdRef.current = id;
      const previous = sessionRef.current;
      if (previous !== null) {
        closeSession(runtime, previous);
      }
      const previousDevice = deviceRef.current;
      if (previousDevice !== null) {
        closeDeviceSession(deviceRuntime, previousDevice);
      }
      const previousTinyasr = tinyasrRef.current;
      if (previousTinyasr !== null) {
        closeTinyasrSession(tinyasrRuntime, previousTinyasr);
      }

      if (!enabled) {
        setState(INITIAL_STATE);
        return;
      }

      if (engine === 'device') {
        const support = resolveDeviceSpeechSupport();
        if (!support.onDevice || support.ctor === null) {
          setState({
            status: 'error',
            interim: '',
            finals: [],
            error: DEVICE_SPEECH_UNSUPPORTED_COPY,
            policyBlocked: false,
          });
          return;
        }

        let recognition: DeviceSpeechRecognition;
        try {
          recognition = new support.ctor();
        } catch {
          setState({
            status: 'error',
            interim: '',
            finals: [],
            error: DEVICE_SPEECH_UNSUPPORTED_COPY,
            policyBlocked: false,
          });
          return;
        }

        // The local engine opens its own microphone; the take's MediaStream
        // is deliberately ignored so audio never leaves the machine.
        recognition.processLocally = true;
        recognition.lang = DEVICE_SPEECH_LANGUAGE;
        recognition.continuous = true;
        recognition.interimResults = true;

        const session: DeviceSession = {
          id,
          recognition,
          closed: false,
          stopping: false,
          restarts: 0,
          restartTimer: null,
          stopTimer: null,
        };
        deviceRef.current = session;
        setState({
          status: 'connecting',
          interim: '',
          finals: [],
          error: null,
          policyBlocked: false,
        });
        startDeviceSession(deviceRuntime, session);
        return;
      }

      if (engine === 'tinyasr') {
        setState({
          status: 'connecting',
          interim: '',
          finals: [],
          error: null,
          policyBlocked: false,
        });
        const tinyasrEngine = ensureTinyasrEngine(tinyasrRuntime);
        let session!: TinyasrHookSession;
        const take = tinyasrEngine.startTake(stream, {
          onUpdate: (parts) => {
            if (!isCurrentTinyasr(tinyasrRuntime, session)) {
              return;
            }
            tinyasrRuntime.setState((previous) => ({
              ...previous,
              status: 'listening',
              finals: parts.finals,
              interim: parts.interim,
            }));
          },
          onReady: () => {
            if (!isCurrentTinyasr(tinyasrRuntime, session)) {
              return;
            }
            tinyasrRuntime.setState((previous) => ({
              ...previous,
              status:
                previous.status === 'error' ? previous.status : 'listening',
            }));
          },
          onError: (message) => {
            failTinyasrSession(tinyasrRuntime, session, message);
          },
        });
        session = {
          id,
          take,
          closed: false,
          stopping: false,
        };
        tinyasrRef.current = session;
        void take.ready.catch((error) => {
          if (!isCurrentTinyasr(tinyasrRuntime, session)) {
            return;
          }
          failTinyasrSession(
            tinyasrRuntime,
            session,
            tinyasrEngineErrorMessage(error),
          );
        });
        return;
      }

      const session: LiveSession = {
        id,
        stream,
        context: null,
        source: null,
        node: null,
        gain: null,
        ws: null,
        setupComplete: false,
        finishing: false,
        closed: false,
        pending: [],
        stopTimer: null,
        setupTimer: null,
      };
      sessionRef.current = session;
      setState({
        status: 'connecting',
        interim: '',
        finals: [],
        error: null,
        policyBlocked: false,
      });
      void beginSession(runtime, session);
    },
    // `runtime`/`deviceRuntime`/`tinyasrRuntime` are rebuilt each render from
    // stable refs/setState; `enabled`, `engine`, `inPageFrame` and the stream
    // are the inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabled, engine, inPageFrame],
  );

  const stop = useCallback(() => {
    if (engine === 'gemini') {
      const session = sessionRef.current;
      if (session !== null) {
        finishSession(runtime, session);
      }
      return;
    }
    if (engine === 'tinyasr') {
      const session = tinyasrRef.current;
      if (session !== null) {
        finishTinyasrSession(tinyasrRuntime, session);
      }
      return;
    }

    const session = deviceRef.current;
    if (session !== null && !session.closed && !session.stopping) {
      // Keep the finals already heard; `end` settles the status. An engine
      // that cannot stop cleanly is treated as done instead of hanging.
      session.stopping = true;
      // Between an `end` and the restart there is no engine session to stop,
      // so no `end` would ever come.
      const betweenSessions = session.restartTimer !== null;
      clearDeviceTimer(session);
      if (betweenSessions) {
        settleDeviceDone(deviceRuntime, session);
        return;
      }
      try {
        session.recognition.stop();
      } catch {
        settleDeviceDone(deviceRuntime, session);
        return;
      }
      session.stopTimer = window.setTimeout(() => {
        session.stopTimer = null;
        settleDeviceDone(deviceRuntime, session);
      }, DEVICE_SPEECH_STOP_WAIT_MS);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  const clear = useCallback(() => {
    runIdRef.current += 1;
    const session = sessionRef.current;
    if (session !== null) {
      closeSession(runtime, session);
    }
    const deviceSession = deviceRef.current;
    if (deviceSession !== null) {
      closeDeviceSession(deviceRuntime, deviceSession);
    }
    const tinyasrSession = tinyasrRef.current;
    if (tinyasrSession !== null) {
      closeTinyasrSession(tinyasrRuntime, tinyasrSession);
    }
    setState(INITIAL_STATE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Losing the live capability mid-session (provider switch/settings reload)
  // must close the engine; the local recorder keeps running.
  useEffect(() => {
    if (!enabled) {
      clear();
    }
  }, [clear, enabled]);

  // Switching engines mid-session is a boundary too: the new engine owns the
  // next take, never the one already in flight. The old TinyASR worker/model
  // is disposed so its RAM is released.
  useEffect(() => {
    clear();
    return () => {
      const session = tinyasrRef.current;
      if (session !== null) {
        closeTinyasrSession(tinyasrRuntime, session);
      }
      disposeTinyasrEngine(tinyasrRuntime);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clear, engine]);

  // On-device pack status for the card/Settings hint. The device engine is
  // the default; TinyASR/Gemini leave this null because they never read the
  // Chrome language pack.
  useEffect(() => {
    if (engine !== 'device') {
      setAvailability(null);
      return;
    }

    let cancelled = false;
    void probeDeviceSpeechAvailability().then((next) => {
      if (!cancelled) {
        setAvailability(next);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [engine]);

  return {
    ...state,
    text: liveTranscriptText({
      finals: state.finals,
      interim: state.interim,
    }),
    engine,
    availability,
    start,
    stop,
    clear,
  };
}
