/**
 * Microphone, `MediaRecorder` and Chrome's on-device recognizer, as far as the
 * panel uses them. Install before `startExtension`; its `dispose` removes them.
 */

import { act } from 'react';
import { vi } from 'vitest';

export class FakeRecognition {
  static current: FakeRecognition;
  static available = async () => 'available';
  /** What the engine still does between `stop()` and `end`. */
  static beforeEnd: ((recognition: FakeRecognition) => void) | null = null;
  /** An engine that takes `stop()` and then never reports `end`. */
  static swallowsStop = false;

  onstart: (() => void) | null = null;
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  running = false;
  lang = '';
  continuous = false;
  interimResults = false;
  declare processLocally: boolean;

  constructor() {
    FakeRecognition.current = this;
  }

  start() {
    this.running = true;
    window.setTimeout(() => this.onstart?.(), 5);
  }

  /** Per the Web Speech spec, an ended session stays silent: no `end`. */
  stop() {
    if (!this.running || FakeRecognition.swallowsStop) return;
    this.running = false;
    window.setTimeout(() => {
      void act(async () => {
        FakeRecognition.beforeEnd?.(this);
        this.onend?.();
      });
    }, 20);
  }

  abort() {
    this.running = false;
  }

  say(text: string, isFinal = true) {
    this.onresult?.({
      resultIndex: 0,
      results: { length: 1, 0: { isFinal, length: 1, 0: { transcript: text } } },
    });
  }

  fail(error: string) {
    this.onerror?.({ error });
  }

  /** Chrome ends recognition on its own at a silence. */
  selfEnd() {
    this.running = false;
    this.onend?.();
  }
}
Object.defineProperty(FakeRecognition.prototype, 'processLocally', {
  value: false,
  writable: true,
});

export const microphone = {
  permission: 'granted' as PermissionState,
  /** `DOMException` name the next `getUserMedia` fails with. */
  error: null as string | null,
  opened: 0,
  /** Tracks handed out and not stopped: the microphone is in use. */
  live: 0,
  recorders: 0,
  recording: 0,
};

class FakeMediaRecorder extends EventTarget {
  static isTypeSupported = () => true;
  state = 'inactive';
  mimeType = 'audio/webm';

  start() {
    this.state = 'recording';
    microphone.recorders += 1;
    microphone.recording += 1;
    window.setTimeout(() => {
      void act(async () => {
        this.dispatchEvent(new Event('start'));
      });
    }, 5);
  }

  stop() {
    if (this.state === 'inactive') return;
    this.state = 'inactive';
    microphone.recording -= 1;
    window.setTimeout(() => {
      void act(async () => {
        const data = new Event('dataavailable') as Event & { data: Blob };
        data.data = new Blob(['xxxx']);
        this.dispatchEvent(data);
        this.dispatchEvent(new Event('stop'));
      });
    }, 5);
  }
}

export function installMedia() {
  Object.assign(microphone, {
    permission: 'granted',
    error: null,
    opened: 0,
    live: 0,
    recorders: 0,
    recording: 0,
  });
  FakeRecognition.beforeEnd = null;
  FakeRecognition.swallowsStop = false;
  vi.stubGlobal('SpeechRecognition', FakeRecognition);
  vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
  Object.defineProperty(navigator, 'permissions', {
    configurable: true,
    value: { query: async () => ({ state: microphone.permission }) },
  });
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: async () => {
        microphone.opened += 1;
        if (microphone.error) {
          throw Object.assign(new Error('mic'), { name: microphone.error });
        }
        // A microphone that went wrong has ended the tracks it gave out.
        let stopped = false;
        microphone.live += 1;
        const track = {
          get readyState() {
            return stopped || microphone.error ? 'ended' : 'live';
          },
          getSettings: () => ({}),
          stop() {
            if (stopped) return;
            stopped = true;
            microphone.live -= 1;
          },
        };
        return { getAudioTracks: () => [track], getTracks: () => [track] };
      },
    },
  });
}
