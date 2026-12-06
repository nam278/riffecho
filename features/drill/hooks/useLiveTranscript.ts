/**
 * Live microphone transcription for Luyện (v1.30, ticket #112).
 *
 * The hook attaches to the exact `MediaStream` the take recorder starts, runs
 * a 16 kHz mono AudioWorklet and streams base64 PCM to Gemini Live through the
 * constrained WebSocket. Capture starts in parallel with token/setup so the
 * first words are not lost; up to ~3 seconds of chunks wait for
 * `setupComplete`, then flush.
 *
 * The transcript belongs to the current recording only: no persistence, no
 * per-take map. Any token/socket/setup failure sets one short hint and closes
 * only this hook — the local MediaRecorder take is never touched.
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
  applyLiveServerEvent,
  buildLiveAudioMessage,
  buildLiveAudioStreamEndMessage,
  buildLiveTranscribeSetupMessage,
  liveTranscriptText,
  liveTranscribeSocketUrl,
  parseLiveServerMessage,
  type LiveServerEvent,
} from '@/lib/live-transcribe';

import { requestLiveTranscribeToken } from '../live-transcribe';

export const LIVE_TRANSCRIBE_WORKLET_FILE = 'live-transcribe-worklet.js';
export const LIVE_TRANSCRIBE_PROCESSOR = 'riff-live-transcribe';

/** ~3 seconds at one 100 ms chunk. */
export const LIVE_TRANSCRIBE_PENDING_MAX_CHUNKS = 30;
/** Let the server finish the last sentence after `audioStreamEnd`. */
export const LIVE_TRANSCRIBE_STOP_WAIT_MS = 1_500;
/** A socket that never completes setup is a visible fallback, not a hang. */
export const LIVE_TRANSCRIBE_SETUP_TIMEOUT_MS = 5_000;

export type LiveTranscriptStatus =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'done'
  | 'error';

export type LiveTranscriptState = {
  status: LiveTranscriptStatus;
  interim: string;
  finals: string[];
  error: string | null;
};

export type LiveTranscriptController = LiveTranscriptState & {
  /** Finals plus interim, ready to render. */
  text: string;
  /** Called exactly when MediaRecorder starts; clears the previous transcript. */
  start: (stream: MediaStream) => void;
  /** Called exactly when MediaRecorder stops; keeps the final transcript. */
  stop: () => void;
  /** Riff/video/take/panel boundary: abort and drop the transcript. */
  clear: () => void;
};

export type UseLiveTranscriptOptions = {
  /** False for an unsupported provider or before settings load. */
  enabled: boolean;
};

const ERROR_NOT_CONFIGURED =
  'Chưa có API key Google Gemini cho nghe trực tiếp; bản ghi vẫn nằm trên máy.';
const ERROR_UNSUPPORTED =
  'Provider này không có nghe trực tiếp; bản ghi vẫn chỉ nằm trên máy.';
const ERROR_FAILED =
  'Không kết nối được nghe trực tiếp; bản ghi vẫn nằm trên máy.';

const INITIAL_STATE: LiveTranscriptState = {
  status: 'idle',
  interim: '',
  finals: [],
  error: null,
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
  setState: Dispatch<SetStateAction<LiveTranscriptState>>;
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

function failSession(
  runtime: LiveRuntime,
  session: LiveSession,
  message: string,
): void {
  if (session.closed) {
    return;
  }
  if (isCurrent(runtime, session)) {
    runtime.setState((previous) => ({
      ...previous,
      status: 'error',
      interim: '',
      error: message,
    }));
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
    runtime.setState((previous) =>
      previous.status === 'error'
        ? previous
        : { ...previous, status: 'done', interim: '' },
    );
  }
}

function finishSession(runtime: LiveRuntime, session: LiveSession): void {
  if (session.closed || session.finishing) {
    return;
  }
  session.finishing = true;
  // Drop later chunks immediately; the recorder may keep the stream alive
  // while it saves the take, but the live session is over.
  session.pending = [];

  if (session.setupComplete) {
    sendJson(session, buildLiveAudioStreamEndMessage());
    session.stopTimer = window.setTimeout(() => {
      settleDone(runtime, session);
    }, LIVE_TRANSCRIBE_STOP_WAIT_MS);
    return;
  }

  // No setup means the server never accepted audio, so there is no final text
  // to wait for. Close without pretending the recording failed.
  settleDone(runtime, session);
}

function flushPending(session: LiveSession): void {
  if (session.pending.length === 0) {
    return;
  }
  for (const chunk of session.pending) {
    sendJson(session, buildLiveAudioMessage(new Uint8Array(chunk)));
  }
  session.pending = [];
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
    if (session.setupTimer !== null) {
      window.clearTimeout(session.setupTimer);
      session.setupTimer = null;
    }
    flushPending(session);
    runtime.setState((previous) => ({
      ...previous,
      status: 'listening',
    }));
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
    if (!sendJson(session, buildLiveTranscribeSetupMessage())) {
      failSession(runtime, session, ERROR_FAILED);
      return;
    }
    session.setupTimer = window.setTimeout(() => {
      if (!session.setupComplete && !session.closed) {
        failSession(runtime, session, ERROR_FAILED);
      }
    }, LIVE_TRANSCRIBE_SETUP_TIMEOUT_MS);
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
    if (!session.finishing) {
      failSession(runtime, session, ERROR_FAILED);
    }
  };

  ws.onclose = () => {
    if (session.closed) {
      return;
    }
    if (session.finishing) {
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
      response.reason === 'not-configured'
        ? ERROR_NOT_CONFIGURED
        : response.reason === 'unsupported'
          ? ERROR_UNSUPPORTED
          : ERROR_FAILED,
    );
    return;
  }

  openSocket(runtime, session, response.token);
}

export function useLiveTranscript({
  enabled,
}: UseLiveTranscriptOptions): LiveTranscriptController {
  const [state, setState] = useState<LiveTranscriptState>(INITIAL_STATE);
  const sessionRef = useRef<LiveSession | null>(null);
  const runIdRef = useRef(0);
  const mountedRef = useRef(true);

  const runtime: LiveRuntime = {
    mountedRef,
    sessionRef,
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

      if (!enabled) {
        setState(INITIAL_STATE);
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
      });
      void beginSession(runtime, session);
    },
    // `runtime` is rebuilt each render from stable refs/setState; `enabled`
    // and the stream are the only changing inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabled],
  );

  const stop = useCallback(() => {
    const session = sessionRef.current;
    if (session !== null) {
      finishSession(runtime, session);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clear = useCallback(() => {
    runIdRef.current += 1;
    const session = sessionRef.current;
    if (session !== null) {
      closeSession(runtime, session);
    }
    setState(INITIAL_STATE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Losing the live capability mid-session (provider switch/settings reload)
  // must close the socket; the local recorder keeps running.
  useEffect(() => {
    if (!enabled) {
      clear();
    }
  }, [clear, enabled]);

  return {
    ...state,
    text: liveTranscriptText({
      finals: state.finals,
      interim: state.interim,
    }),
    start,
    stop,
    clear,
  };
}
