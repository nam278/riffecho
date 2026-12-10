import { describe, expect, it } from 'vitest';

import {
  DEVICE_SPEECH_ABORTED_COPY,
  DEVICE_SPEECH_AUDIO_CAPTURE_COPY,
  DEVICE_SPEECH_LANGUAGE,
  DEVICE_SPEECH_MAX_RESTARTS,
  DEVICE_SPEECH_NETWORK_COPY,
  DEVICE_SPEECH_NOT_ALLOWED_COPY,
  DEVICE_SPEECH_PACK_MISSING_COPY,
  DEVICE_SPEECH_POLICY_BLOCKED_COPY,
  DEVICE_SPEECH_RESTART_DELAY_MS,
  DEVICE_SPEECH_UNSUPPORTED_COPY,
  applyDeviceSpeechResult,
  deviceRestartDecision,
  deviceSpeechErrorMessage,
  deviceSpeechErrorKindFromCode,
  isDeviceSpeechPolicyBlocked,
  normalizeDeviceSpeechAvailability,
  probeDeviceSpeech,
  probeDeviceSpeechAvailability,
  resolveDeviceSpeechSupport,
  type DeviceSpeechGlobals,
  type DeviceSpeechResultEvent,
} from '@/lib/device-speech';

type FakeConstructor = {
  new (): object;
  available?: unknown;
  install?: unknown;
};

function fakeConstructor(options: {
  processLocally?: boolean;
  available?: boolean;
  install?: boolean;
}): FakeConstructor {
  const ctor = function FakeRecognition(): void {};
  if (options.processLocally === true) {
    Object.defineProperty(ctor.prototype, 'processLocally', {
      value: true,
      configurable: true,
    });
  }
  if (options.available === true) {
    Object.assign(ctor, { available: async () => 'available' });
  }
  if (options.install === true) {
    Object.assign(ctor, { install: async () => true });
  }
  return ctor as unknown as FakeConstructor;
}

function globalsWith(
  key: 'SpeechRecognition' | 'webkitSpeechRecognition',
  value: unknown,
): DeviceSpeechGlobals {
  return { [key]: value };
}

function resultEvent(
  entries: Array<{ transcript: string; isFinal: boolean }>,
  resultIndex = 0,
): DeviceSpeechResultEvent {
  const results = entries.map((entry) => {
    const result = Object.assign([{ transcript: entry.transcript }], {
      isFinal: entry.isFinal,
    });
    return result;
  });
  return { resultIndex, results } as unknown as DeviceSpeechResultEvent;
}

describe('device speech constants', () => {
  it('locks the drill language to English', () => {
    expect(DEVICE_SPEECH_LANGUAGE).toBe('en-US');
  });
});

describe('normalizeDeviceSpeechAvailability', () => {
  it('passes every documented status through', () => {
    for (const status of [
      'available',
      'downloadable',
      'downloading',
      'unavailable',
      'unsupported',
    ] as const) {
      expect(normalizeDeviceSpeechAvailability(status)).toBe(status);
    }
  });

  it('treats unknown, missing or malformed values as unsupported', () => {
    for (const value of [
      undefined,
      null,
      42,
      {},
      [],
      'ready',
      'available ',
    ]) {
      expect(normalizeDeviceSpeechAvailability(value)).toBe('unsupported');
    }
  });
});

describe('applyDeviceSpeechResult', () => {
  it('shows interim text without touching the finals', () => {
    expect(
      applyDeviceSpeechResult(
        { finals: ['hello'], interim: '' },
        resultEvent([{ transcript: 'hello world', isFinal: false }], 0),
      ),
    ).toEqual({ finals: ['hello'], interim: 'hello world' });
  });

  it('appends a final result and clears the interim it superseded', () => {
    expect(
      applyDeviceSpeechResult(
        { finals: [], interim: 'hello world' },
        resultEvent([{ transcript: 'hello world', isFinal: true }]),
      ),
    ).toEqual({ finals: ['hello world'], interim: '' });
  });

  it('keeps finals in order and the trailing partial separate', () => {
    const state = applyDeviceSpeechResult(
      { finals: [], interim: '' },
      resultEvent([
        { transcript: 'the quick brown', isFinal: true },
        { transcript: 'fox jumps', isFinal: true },
      ]),
    );
    expect(state).toEqual({
      finals: ['the quick brown', 'fox jumps'],
      interim: '',
    });

    const next = applyDeviceSpeechResult(
      state,
      resultEvent(
        [
          { transcript: 'the quick brown', isFinal: true },
          { transcript: 'fox jumps', isFinal: true },
          { transcript: 'over the', isFinal: false },
        ],
        2,
      ),
    );
    expect(next).toEqual({
      finals: ['the quick brown', 'fox jumps'],
      interim: 'over the',
    });
  });

  it('starts reading at resultIndex so finalized results are never duplicated', () => {
    const state = applyDeviceSpeechResult(
      { finals: ['one', 'two'], interim: '' },
      resultEvent(
        [
          { transcript: 'one', isFinal: true },
          { transcript: 'two', isFinal: true },
          { transcript: 'three', isFinal: true },
        ],
        2,
      ),
    );
    expect(state).toEqual({ finals: ['one', 'two', 'three'], interim: '' });
  });

  it('ignores empty final transcriptions', () => {
    expect(
      applyDeviceSpeechResult(
        { finals: ['kept'], interim: 'pending' },
        resultEvent([{ transcript: '   ', isFinal: true }]),
      ),
    ).toEqual({ finals: ['kept'], interim: '' });
  });

  it('returns the same state when the event has no changed results', () => {
    const state = { finals: ['one'], interim: 'two' };
    expect(
      applyDeviceSpeechResult(state, resultEvent([], 0)),
    ).toBe(state);
    expect(
      applyDeviceSpeechResult(
        state,
        resultEvent([{ transcript: 'one', isFinal: true }], 1),
      ),
    ).toBe(state);
  });
});

describe('device speech error copy', () => {
  it('maps every error kind to one short Vietnamese hint', () => {
    expect(deviceSpeechErrorMessage('pack-missing')).toBe(
      DEVICE_SPEECH_PACK_MISSING_COPY,
    );
    expect(deviceSpeechErrorMessage('unsupported')).toBe(
      DEVICE_SPEECH_UNSUPPORTED_COPY,
    );
    expect(deviceSpeechErrorMessage('not-allowed')).toBe(
      DEVICE_SPEECH_NOT_ALLOWED_COPY,
    );
    expect(deviceSpeechErrorMessage('audio-capture')).toBe(
      DEVICE_SPEECH_AUDIO_CAPTURE_COPY,
    );
    expect(deviceSpeechErrorMessage('network')).toBe(
      DEVICE_SPEECH_NETWORK_COPY,
    );
    expect(deviceSpeechErrorMessage('aborted')).toBe(
      DEVICE_SPEECH_ABORTED_COPY,
    );
  });

  it('keeps the local recording promise in every failure hint', () => {
    for (const copy of [
      DEVICE_SPEECH_PACK_MISSING_COPY,
      DEVICE_SPEECH_UNSUPPORTED_COPY,
      DEVICE_SPEECH_POLICY_BLOCKED_COPY,
      DEVICE_SPEECH_NOT_ALLOWED_COPY,
      DEVICE_SPEECH_AUDIO_CAPTURE_COPY,
      DEVICE_SPEECH_NETWORK_COPY,
    ]) {
      expect(copy).toContain('bản ghi vẫn nằm trên máy');
    }
  });

  it('recognises a Permissions-Policy block inside the in-page iframe', () => {
    for (const code of ['not-allowed', 'service-not-allowed']) {
      expect(isDeviceSpeechPolicyBlocked(code)).toBe(true);
    }
    for (const code of ['audio-capture', 'network', 'aborted', '', null]) {
      expect(isDeviceSpeechPolicyBlocked(code)).toBe(false);
    }
    expect(DEVICE_SPEECH_POLICY_BLOCKED_COPY).toContain('Permissions-Policy');
    expect(DEVICE_SPEECH_POLICY_BLOCKED_COPY).toContain(
      'side panel',
    );
  });

  it('maps Web Speech error codes to the hint kinds', () => {
    expect(deviceSpeechErrorKindFromCode('not-allowed')).toBe('not-allowed');
    expect(deviceSpeechErrorKindFromCode('service-not-allowed')).toBe(
      'not-allowed',
    );
    expect(deviceSpeechErrorKindFromCode('audio-capture')).toBe(
      'audio-capture',
    );
    expect(deviceSpeechErrorKindFromCode('network')).toBe('network');
    expect(deviceSpeechErrorKindFromCode('aborted')).toBe('aborted');
    expect(deviceSpeechErrorKindFromCode('language-not-supported')).toBe(
      'pack-missing',
    );
  });

  it('returns null for codes that are not shown as errors', () => {
    for (const code of ['no-speech', 'bad-grammar', 'unknown', '', null]) {
      expect(deviceSpeechErrorKindFromCode(code)).toBeNull();
    }
  });
});

describe('device restart bound', () => {
  it('allows a bounded number of restarts without a result', () => {
    expect(DEVICE_SPEECH_RESTART_DELAY_MS).toBe(150);

    for (
      let restarts = 0;
      restarts < DEVICE_SPEECH_MAX_RESTARTS;
      restarts += 1
    ) {
      expect(deviceRestartDecision(restarts)).toBe('restart');
    }
    expect(deviceRestartDecision(DEVICE_SPEECH_MAX_RESTARTS)).toBe('stop');
    expect(deviceRestartDecision(DEVICE_SPEECH_MAX_RESTARTS + 1)).toBe('stop');
  });
});

describe('probeDeviceSpeechAvailability', () => {
  it('reports unsupported without the on-device engine', async () => {
    await expect(probeDeviceSpeechAvailability({})).resolves.toBe(
      'unsupported',
    );
    await expect(
      probeDeviceSpeechAvailability(
        globalsWith(
          'SpeechRecognition',
          fakeConstructor({ available: true }),
        ),
      ),
    ).resolves.toBe('unsupported');
  });

  it('reports unavailable without the static probe', async () => {
    await expect(
      probeDeviceSpeechAvailability(
        globalsWith(
          'SpeechRecognition',
          fakeConstructor({ processLocally: true }),
        ),
      ),
    ).resolves.toBe('unavailable');
  });

  it('normalises the engine reply and treats failures as unavailable', async () => {
    const ctor = fakeConstructor({
      processLocally: true,
      available: true,
    });
    await expect(
      probeDeviceSpeechAvailability(globalsWith('SpeechRecognition', ctor)),
    ).resolves.toBe('available');

    const malformed = fakeConstructor({
      processLocally: true,
      available: true,
    });
    Object.assign(malformed, { available: async () => 'ready' });
    await expect(
      probeDeviceSpeechAvailability(
        globalsWith('SpeechRecognition', malformed),
      ),
    ).resolves.toBe('unsupported');

    const rejected = fakeConstructor({
      processLocally: true,
      available: true,
    });
    Object.assign(rejected, {
      available: async () => {
        throw new Error('nope');
      },
    });
    await expect(
      probeDeviceSpeechAvailability(
        globalsWith('SpeechRecognition', rejected),
      ),
    ).resolves.toBe('unavailable');
  });
});

describe('probeDeviceSpeech', () => {
  it('falls back to the default quality when dictation is unavailable', async () => {
    const calls: Array<{ quality?: string }> = [];
    const ctor = fakeConstructor({
      processLocally: true,
      available: true,
    });
    Object.assign(ctor, {
      available: async (options: { quality?: string }) => {
        calls.push(options);
        return options.quality === 'dictation' ? 'unavailable' : 'downloadable';
      },
    });
    await expect(
      probeDeviceSpeech(globalsWith('SpeechRecognition', ctor)),
    ).resolves.toEqual({
      availability: 'downloadable',
      quality: 'command',
    });
    expect(calls.map((call) => call.quality)).toEqual([
      'dictation',
      'command',
    ]);
  });

  it('keeps dictation when Chrome supports it', async () => {
    const ctor = fakeConstructor({
      processLocally: true,
      available: true,
    });
    Object.assign(ctor, {
      available: async (options: { quality?: string }) =>
        options.quality === 'dictation' ? 'downloadable' : 'unavailable',
    });
    await expect(
      probeDeviceSpeech(globalsWith('SpeechRecognition', ctor)),
    ).resolves.toEqual({
      availability: 'downloadable',
      quality: 'dictation',
    });
  });
});

describe('resolveDeviceSpeechSupport', () => {
  it('reports no engine when neither constructor exists', () => {
    expect(resolveDeviceSpeechSupport({})).toEqual({
      ctor: null,
      supported: false,
      processLocally: false,
      available: false,
      install: false,
      onDevice: false,
    });
  });

  it('ignores globals that are not constructors', () => {
    const support = resolveDeviceSpeechSupport({
      SpeechRecognition: {},
      webkitSpeechRecognition: 'nope',
    });
    expect(support.ctor).toBeNull();
    expect(support.supported).toBe(false);
    expect(support.onDevice).toBe(false);
  });

  it('accepts the WebKit-prefixed constructor', () => {
    const ctor = fakeConstructor({
      processLocally: true,
      available: true,
      install: true,
    });
    const support = resolveDeviceSpeechSupport(
      globalsWith('webkitSpeechRecognition', ctor),
    );
    expect(support.ctor).toBe(ctor);
    expect(support.supported).toBe(true);
    expect(support.processLocally).toBe(true);
    expect(support.available).toBe(true);
    expect(support.install).toBe(true);
    expect(support.onDevice).toBe(true);
  });

  it('prefers the standard constructor over the prefixed one', () => {
    const standard = fakeConstructor({ processLocally: true });
    const prefixed = fakeConstructor({ processLocally: true });
    const support = resolveDeviceSpeechSupport({
      SpeechRecognition: standard,
      webkitSpeechRecognition: prefixed,
    });
    expect(support.ctor).toBe(standard);
  });

  it('requires processLocally for the on-device engine', () => {
    const support = resolveDeviceSpeechSupport(
      globalsWith(
        'SpeechRecognition',
        fakeConstructor({ available: true, install: true }),
      ),
    );
    expect(support.supported).toBe(true);
    expect(support.processLocally).toBe(false);
    expect(support.onDevice).toBe(false);
  });

  it('reports the on-device statics independently', () => {
    const support = resolveDeviceSpeechSupport(
      globalsWith(
        'SpeechRecognition',
        fakeConstructor({ processLocally: true, available: true }),
      ),
    );
    expect(support.onDevice).toBe(true);
    expect(support.available).toBe(true);
    expect(support.install).toBe(false);
  });
});
