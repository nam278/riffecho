// @vitest-environment happy-dom
/**
 * Mobile local Kitten adapter: the shared lookup path passes the chosen
 * Kitten voice (`Settings.kittenTtsVoice`) to the engine and maps a missing
 * model to the `unavailable` fallback reason (which lets the OS voice run
 * with the visible hint).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  class FakeKittenTtsEngineError extends Error {
    constructor(
      readonly kind: 'model-missing' | 'failed',
      message: string = kind,
    ) {
      super(message);
      this.name = 'KittenTtsEngineError';
    }
  }
  return {
    synthesize: vi.fn(),
    FakeKittenTtsEngineError,
  };
});

vi.mock('@riff/lib/kitten-tts/engine', () => ({
  KittenTtsEngine: class {
    synthesize = fake.synthesize;
  },
  KittenTtsEngineError: fake.FakeKittenTtsEngineError,
}));

vi.mock('@riff/lib/kitten-tts/model', () => ({
  createIndexedDbKittenTtsStore: () => ({
    has: async () => false,
    read: async () => null,
    write: async () => undefined,
    clear: async () => undefined,
  }),
}));

import { mobileLocalTts } from '@/platform/kitten-tts';

beforeEach(() => {
  fake.synthesize.mockReset();
});

describe('mobileLocalTts', () => {
  it('forwards the chosen Kitten voice to the engine', async () => {
    fake.synthesize.mockResolvedValue({
      audioBase64: 'UklGRg==',
      mimeType: 'audio/wav',
    });

    const result = await mobileLocalTts.synthesize('hello', {
      voice: 'Serena',
    });

    expect(fake.synthesize).toHaveBeenCalledWith('hello', { voice: 'Serena' });
    expect(result).toEqual({
      ok: true,
      audioBase64: 'UklGRg==',
      mimeType: 'audio/wav',
    });
  });

  it('maps a missing model to unavailable for the OS fallback path', async () => {
    fake.synthesize.mockRejectedValue(
      new fake.FakeKittenTtsEngineError('model-missing'),
    );

    const result = await mobileLocalTts.synthesize('hello', {
      voice: 'Eleanor',
    });

    expect(result).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('maps any other engine failure to failed', async () => {
    fake.synthesize.mockRejectedValue(new Error('onnx boom'));

    const result = await mobileLocalTts.synthesize('hello');

    expect(result).toEqual({ ok: false, reason: 'failed' });
  });
});
