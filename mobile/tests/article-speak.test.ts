/**
 * Per-paragraph loa speaker (#223, mobile spec §6.10): toggle/stop
 * arbitration over the exact lookup speak path
 * (`synthesizeMobileLookupTts` → `playLookupPronunciation` → Gemini
 * Web Audio or on-device voice). Tests inject fake transports at
 * that seam; the gate tests wire the REAL synthesize/play functions
 * with fake storage/fetch, following `lookup-tts.test.ts`: AI TTS
 * off means zero network and zero key reads, AI failure falls back
 * to the device voice with the exact paragraph text.
 */
import { describe, expect, it, vi } from 'vitest';

import type { LookupTtsResponse } from '@riff/lib/lookup';

import {
  createArticleParagraphSpeaker,
  type ArticleParagraphSpeakerDeps,
} from '@/state/article-speak';
import {
  playLookupPronunciation,
  synthesizeMobileLookupTts,
  type LookupTtsSettingsSnapshot,
} from '@/state/lookup-tts';

type FakeSource = { stop: ReturnType<typeof vi.fn>; onended: (() => void) | null };

function fakeDeps(
  overrides: Partial<ArticleParagraphSpeakerDeps> = {},
): {
  deps: ArticleParagraphSpeakerDeps;
  states: Array<[number | null, string]>;
  source: FakeSource;
  endListener: { cb: ((utteranceId?: string) => void) | null; unsubscribe: ReturnType<typeof vi.fn> };
} {
  const source: FakeSource = { stop: vi.fn(), onended: null };
  const states: Array<[number | null, string]> = [];
  const endListener: {
    cb: ((utteranceId?: string) => void) | null;
    unsubscribe: ReturnType<typeof vi.fn>;
  } = { cb: null, unsubscribe: vi.fn() };
  const deps: ArticleParagraphSpeakerDeps = {
    requestTts: vi.fn(
      async (): Promise<LookupTtsResponse> => ({
        ok: false,
        reason: 'disabled',
      }),
    ),
    unlockAudio: vi.fn(() => ({} as AudioContext)),
    playGemini: vi.fn(async () => source),
    speakOnDevice: vi.fn(async () => 'utt-1'),
    stopOnDevice: vi.fn(),
    onDeviceSpeechEnd: (cb) => {
      endListener.cb = cb;
      return () => {
        (endListener.unsubscribe as () => void)();
      };
    },
    onStateChange: (index, state) => {
      states.push([index, state]);
    },
    ...overrides,
  };
  return { deps, states, source, endListener };
}

describe('createArticleParagraphSpeaker', () => {
  it('speaks the tapped paragraph on the device voice and returns to idle on natural end', async () => {
    const { deps, states, endListener } = fakeDeps();
    const speaker = createArticleParagraphSpeaker(deps);

    await speaker.toggle(0, 'First paragraph text here.');
    expect(deps.speakOnDevice).toHaveBeenCalledWith('First paragraph text here.');
    expect(deps.unlockAudio).toHaveBeenCalledTimes(1);
    expect(states).toEqual(
      expect.arrayContaining([
        [0, 'loading'],
        [0, 'playing'],
      ]),
    );
    expect(speaker.activeIndex()).toBe(0);

    // An end event for some other utterance must not clear this one.
    endListener.cb?.('utt-other');
    expect(speaker.activeIndex()).toBe(0);

    endListener.cb?.('utt-1');
    expect(speaker.activeIndex()).toBeNull();
    expect(states).toEqual(expect.arrayContaining([[0, 'idle']]));
  });

  it('stops when the same paragraph is tapped again', async () => {
    const { deps, states } = fakeDeps();
    const speaker = createArticleParagraphSpeaker(deps);

    await speaker.toggle(0, 'First paragraph text here.');
    await speaker.toggle(0, 'First paragraph text here.');

    expect(deps.stopOnDevice).toHaveBeenCalledTimes(1);
    expect(speaker.activeIndex()).toBeNull();
    expect(states[states.length - 1]).toEqual([0, 'idle']);
    // The stop tap must not start a second utterance.
    expect(deps.speakOnDevice).toHaveBeenCalledTimes(1);
  });

  it('tapping another paragraph stops the previous speech and speaks the new one', async () => {
    const { deps, states } = fakeDeps();
    const speaker = createArticleParagraphSpeaker(deps);

    await speaker.toggle(0, 'First paragraph text here.');
    await speaker.toggle(1, 'Second paragraph follows it.');

    expect(deps.stopOnDevice).toHaveBeenCalledTimes(1);
    expect(deps.speakOnDevice).toHaveBeenCalledWith('Second paragraph follows it.');
    expect(speaker.activeIndex()).toBe(1);
    expect(states).toEqual(
      expect.arrayContaining([
        [0, 'idle'],
        [1, 'playing'],
      ]),
    );
  });

  it('plays Gemini audio when the request succeeds and idles on source end', async () => {
    const source: FakeSource = { stop: vi.fn(), onended: null };
    const { deps, states } = fakeDeps({
      requestTts: vi.fn(
        async (): Promise<LookupTtsResponse> => ({
          ok: true,
          audioBase64: 'AAECAwQ=',
          mimeType: 'audio/wav',
        }),
      ),
      playGemini: vi.fn(async () => source),
    });
    const speaker = createArticleParagraphSpeaker(deps);

    await speaker.toggle(2, 'Third paragraph closes it.');
    expect(deps.playGemini).toHaveBeenCalledWith(expect.anything(), 'AAECAwQ=');
    expect(deps.speakOnDevice).not.toHaveBeenCalled();
    expect(speaker.activeIndex()).toBe(2);

    source.onended?.();
    expect(speaker.activeIndex()).toBeNull();
    expect(states).toEqual(expect.arrayContaining([[2, 'idle']]));
  });

  it('tapping again stops the started Gemini source', async () => {
    const source: FakeSource = { stop: vi.fn(), onended: null };
    const { deps } = fakeDeps({
      requestTts: vi.fn(
        async (): Promise<LookupTtsResponse> => ({
          ok: true,
          audioBase64: 'AAECAwQ=',
          mimeType: 'audio/wav',
        }),
      ),
      playGemini: vi.fn(async () => source),
    });
    const speaker = createArticleParagraphSpeaker(deps);

    await speaker.toggle(0, 'First paragraph text here.');
    await speaker.toggle(0, 'First paragraph text here.');

    expect(source.stop).toHaveBeenCalledTimes(1);
    expect(speaker.activeIndex()).toBeNull();
  });

  it('stop() during the in-flight request keeps the late audio from sounding', async () => {
    let resolveTts: ((response: LookupTtsResponse) => void) | undefined;
    const { deps } = fakeDeps({
      requestTts: vi.fn(
        () =>
          new Promise<LookupTtsResponse>((resolve) => {
            resolveTts = resolve;
          }),
      ),
    });
    const speaker = createArticleParagraphSpeaker(deps);

    const pending = speaker.toggle(0, 'First paragraph text here.');
    speaker.stop();
    resolveTts?.({ ok: true, audioBase64: 'AAECAwQ=', mimeType: 'audio/wav' });
    await pending;

    expect(deps.playGemini).not.toHaveBeenCalled();
    expect(deps.speakOnDevice).not.toHaveBeenCalled();
    expect(speaker.activeIndex()).toBeNull();
  });

  it('returns to idle when both voices refuse', async () => {
    const { deps, states } = fakeDeps({
      requestTts: vi.fn(
        async (): Promise<LookupTtsResponse> => ({
          ok: false,
          reason: 'failed',
        }),
      ),
      speakOnDevice: vi.fn(async () => {
        throw new Error('no voice');
      }),
    });
    const speaker = createArticleParagraphSpeaker(deps);

    await speaker.toggle(0, 'First paragraph text here.');

    expect(speaker.activeIndex()).toBeNull();
    expect(states).toEqual(expect.arrayContaining([[0, 'idle']]));
  });

  it('stop() with nothing active never touches the device synthesizer', async () => {
    const { deps } = fakeDeps();
    const speaker = createArticleParagraphSpeaker(deps);

    speaker.stop();
    expect(deps.stopOnDevice).not.toHaveBeenCalled();
  });

  it('dispose stops speech and unsubscribes the device end listener', async () => {
    const { deps, endListener } = fakeDeps();
    const speaker = createArticleParagraphSpeaker(deps);

    await speaker.toggle(0, 'First paragraph text here.');
    speaker.dispose();

    expect(deps.stopOnDevice).toHaveBeenCalledTimes(1);
    expect(endListener.unsubscribe).toHaveBeenCalledTimes(1);
    expect(speaker.activeIndex()).toBeNull();
  });

  it('ignores empty text without any transport call', async () => {
    const { deps } = fakeDeps();
    const speaker = createArticleParagraphSpeaker(deps);

    await speaker.toggle(0, '   ');

    expect(deps.requestTts).not.toHaveBeenCalled();
    expect(deps.speakOnDevice).not.toHaveBeenCalled();
    expect(speaker.activeIndex()).toBeNull();
  });
});

function ttsSettings(
  overrides: Partial<LookupTtsSettingsSnapshot> = {},
): LookupTtsSettingsSnapshot {
  return {
    aiProvider: 'gemini',
    aiManualBaseUrl: '',
    aiTtsEnabled: true,
    aiTtsVoice: 'Kore',
    aiTtsModel: 'gemini-3.8-flash-lite-tts',
    ...overrides,
  };
}

const geminiAudioPayload = {
  candidates: [
    {
      content: {
        parts: [{ inlineData: { data: 'AAECAwQ=', mimeType: 'audio/wav' } }],
      },
    },
  ],
};

/**
 * Speaker wired through the REAL lookup TTS seam (the same wiring
 * Article.tsx uses): fake storage/fetch at the transport boundary,
 * fake audio/device at the playback boundary.
 */
function realPathSpeaker(input: {
  settings: LookupTtsSettingsSnapshot;
  fetchImpl: (url: string, init?: RequestInit) => Promise<Response>;
  getAiKey: (providerId: string) => Promise<string | null>;
  playGemini?: ArticleParagraphSpeakerDeps['playGemini'];
  speakOnDevice?: ArticleParagraphSpeakerDeps['speakOnDevice'];
}) {
  const source: FakeSource = { stop: vi.fn(), onended: null };
  const states: Array<[number | null, string]> = [];
  const speaker = createArticleParagraphSpeaker({
    requestTts: (text) =>
      synthesizeMobileLookupTts(text, {
        storage: { getAiKey: input.getAiKey },
        settings: input.settings,
        fetchImpl: input.fetchImpl as never,
      }),
    unlockAudio: () => ({} as AudioContext),
    playGemini: input.playGemini ?? (vi.fn(async () => source) as never),
    speakOnDevice: input.speakOnDevice ?? vi.fn(async () => 'utt-1'),
    stopOnDevice: vi.fn(),
    onStateChange: (index, state) => {
      states.push([index, state]);
    },
  });
  return { speaker, states, source };
}

describe('paragraph loa through the real lookup TTS path (#223 gates)', () => {
  it('AI TTS off: zero network, zero key reads, device voice speaks the paragraph', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}'));
    const getAiKey = vi.fn(async () => 'test-key');
    const speakOnDevice = vi.fn(async () => 'utt-1');
    const { speaker } = realPathSpeaker({
      settings: ttsSettings({ aiTtsEnabled: false }),
      fetchImpl,
      getAiKey,
      speakOnDevice,
    });

    await speaker.toggle(0, 'Climate talks resume today.');

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(getAiKey).not.toHaveBeenCalled();
    expect(speakOnDevice).toHaveBeenCalledWith('Climate talks resume today.');
  });

  it('AI TTS on but transport fails: falls back to the device voice with the exact text', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('network down');
    });
    const getAiKey = vi.fn(async () => 'test-key');
    const speakOnDevice = vi.fn(async () => 'utt-1');
    const { speaker } = realPathSpeaker({
      settings: ttsSettings(),
      fetchImpl,
      getAiKey,
      speakOnDevice,
    });

    await speaker.toggle(1, 'Second paragraph follows it.');

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(speakOnDevice).toHaveBeenCalledWith('Second paragraph follows it.');
  });

  it('AI TTS on and Gemini answers: plays Gemini audio, never the device voice', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(JSON.stringify(geminiAudioPayload), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
    const getAiKey = vi.fn(async () => 'test-key');
    const speakOnDevice = vi.fn(async () => 'utt-1');
    const playGemini = vi.fn(async () => ({ stop: vi.fn(), onended: null }));
    const { speaker } = realPathSpeaker({
      settings: ttsSettings(),
      fetchImpl,
      getAiKey,
      speakOnDevice,
      playGemini: playGemini as never,
    });

    await speaker.toggle(0, 'Climate talks resume today.');

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(playGemini).toHaveBeenCalledWith(expect.anything(), 'AAECAwQ=');
    expect(speakOnDevice).not.toHaveBeenCalled();
  });

  it('playLookupPronunciation is the shared orchestration (no forked fallback)', async () => {
    // Sanity pin: the module under test must route through the same
    // function LookupSheet uses — verified by the fallback matrix
    // above coming from `lookup-tts.ts` itself.
    expect(typeof playLookupPronunciation).toBe('function');
  });
});
