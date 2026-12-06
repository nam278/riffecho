import { describe, expect, it, vi } from 'vitest';

import {
  GEMINI_PROVIDER,
  OPENCODE_GO_PROVIDER,
  type AiFetch,
} from '@/lib/ai';
import {
  GEMINI_TTS_MODEL_ID,
  GEMINI_TTS_MODELS,
  buildGeminiTtsRequest,
  normalizeGeminiTtsAudio,
  parseGeminiTtsResponse,
  resolveGeminiTtsModel,
  synthesizeGeminiSpeech,
} from '@/lib/ai/tts';
import { base64ToBytes, bytesToBase64 } from '@/lib/base64';
import {
  DEFAULT_GEMINI_TTS_VOICE,
  GEMINI_TTS_VOICES,
  isGeminiTtsVoice,
  resolveGeminiTtsVoice,
} from '@/lib/ai/voices';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('Gemini TTS model catalog', () => {
  it('lists the two documented models with Flash-Lite as the default', () => {
    expect(GEMINI_TTS_MODELS.map((model) => model.id)).toEqual([
      'gemini-3.8-flash-lite-tts',
      'gemini-3.8-flash-tts',
    ]);
    expect(GEMINI_TTS_MODEL_ID).toBe('gemini-3.8-flash-lite-tts');
    expect(GEMINI_TTS_MODELS[0]?.id).toBe(GEMINI_TTS_MODEL_ID);
    expect(GEMINI_TTS_MODELS[0]?.hint).toContain('Mặc định');
    expect(GEMINI_TTS_MODELS[1]?.hint).toContain('Chất lượng');
  });

  it('resolves known, empty and unknown stored models', () => {
    expect(resolveGeminiTtsModel('gemini-3.8-flash-tts')).toBe(
      'gemini-3.8-flash-tts',
    );
    expect(resolveGeminiTtsModel('not-a-model')).toBe(GEMINI_TTS_MODEL_ID);
    expect(resolveGeminiTtsModel('')).toBe(GEMINI_TTS_MODEL_ID);
    expect(resolveGeminiTtsModel('   ')).toBe(GEMINI_TTS_MODEL_ID);
    expect(resolveGeminiTtsModel(undefined)).toBe(GEMINI_TTS_MODEL_ID);
    expect(resolveGeminiTtsModel(null)).toBe(GEMINI_TTS_MODEL_ID);
  });
});

describe('Gemini TTS voice catalog', () => {
  it('lists the 30 prebuilt voices with Kore as the default', () => {
    expect(GEMINI_TTS_VOICES).toHaveLength(30);
    expect(GEMINI_TTS_VOICES).toContain('Kore');
    expect(GEMINI_TTS_VOICES).toContain('Zephyr');
    expect(GEMINI_TTS_VOICES).toContain('Sulafat');
    expect(DEFAULT_GEMINI_TTS_VOICE).toBe('Kore');
  });

  it('resolves unknown or empty stored voices to Kore', () => {
    expect(isGeminiTtsVoice('Puck')).toBe(true);
    expect(isGeminiTtsVoice('puck')).toBe(false);
    expect(isGeminiTtsVoice(42)).toBe(false);
    expect(resolveGeminiTtsVoice('Puck')).toBe('Puck');
    expect(resolveGeminiTtsVoice('not-a-voice')).toBe('Kore');
    expect(resolveGeminiTtsVoice('')).toBe('Kore');
    expect(resolveGeminiTtsVoice(undefined)).toBe('Kore');
  });
});

describe('buildGeminiTtsRequest', () => {
  it('builds a native generateContent TTS body with AUDIO output', () => {
    const request = buildGeminiTtsRequest('  Have a wonderful day!  ', 'Kore');

    expect(request.url).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TTS_MODEL_ID}:generateContent`,
    );
    expect(request.body.contents).toEqual([
      { role: 'user', parts: [{ text: 'Have a wonderful day!' }] },
    ]);
    expect(request.body.generationConfig).toEqual({
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    });
  });

  it('uses the chosen model in the URL and defaults unknown ids', () => {
    const selected = buildGeminiTtsRequest(
      'Hello.',
      'Kore',
      'gemini-3.8-flash-tts',
    );
    expect(selected.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent',
    );

    const omitted = buildGeminiTtsRequest('Hello.', 'Kore');
    expect(omitted.url).toContain(
      `/models/${GEMINI_TTS_MODEL_ID}:generateContent`,
    );

    const stale = buildGeminiTtsRequest('Hello.', 'Kore', 'retired-tts');
    expect(stale.url).toContain(
      `/models/${GEMINI_TTS_MODEL_ID}:generateContent`,
    );
  });

  it('resolves an unknown voice to the default before building', () => {
    const request = buildGeminiTtsRequest('Hello.', 'not-a-voice');

    expect(request.body.generationConfig).toMatchObject({
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: DEFAULT_GEMINI_TTS_VOICE },
        },
      },
    });
  });
});

describe('parseGeminiTtsResponse', () => {
  it('reads the first inline audio part', () => {
    expect(
      parseGeminiTtsResponse({
        candidates: [
          {
            content: {
              parts: [
                { text: 'ignored' },
                { inlineData: { mimeType: 'audio/wav', data: 'QUJD' } },
              ],
            },
          },
        ],
      }),
    ).toEqual({ audioBase64: 'QUJD', mimeType: 'audio/wav' });
  });

  it('treats missing or empty audio as the empty failure', () => {
    expect(() => parseGeminiTtsResponse({})).toThrowError(
      expect.objectContaining({ kind: 'empty' }),
    );
    expect(() =>
      parseGeminiTtsResponse({
        candidates: [
          { content: { parts: [{ inlineData: { data: '   ' } }] } },
        ],
      }),
    ).toThrowError(expect.objectContaining({ kind: 'empty' }));
  });
});

describe('normalizeGeminiTtsAudio', () => {
  it('passes a WAV response through unchanged', () => {
    const wav = bytesToBase64(new Uint8Array([82, 73, 70, 70]));

    expect(normalizeGeminiTtsAudio(wav, 'audio/wav')).toEqual({
      audioBase64: wav,
      mimeType: 'audio/wav',
    });
  });

  it('wraps raw L16 PCM in a WAV container at the advertised rate', () => {
    const pcm = new Uint8Array([0x34, 0x12, 0x78, 0x56]);
    const normalized = normalizeGeminiTtsAudio(
      bytesToBase64(pcm),
      'audio/L16;codec=pcm;rate=16000',
    );
    const wavBytes = base64ToBytes(normalized.audioBase64);
    const view = new DataView(
      wavBytes.buffer,
      wavBytes.byteOffset,
      wavBytes.byteLength,
    );

    expect(normalized.mimeType).toBe('audio/wav');
    expect(wavBytes.byteLength).toBe(44 + 4);
    expect(String.fromCharCode(...wavBytes.subarray(0, 4))).toBe('RIFF');
    expect(view.getUint32(24, true)).toBe(16_000);
    expect(view.getUint32(40, true)).toBe(4);
    expect(view.getInt16(44, true)).toBe(0x1234);
    expect(view.getInt16(46, true)).toBe(0x5678);
  });

  it('keeps little-endian PCM sample bytes unchanged in the WAV data', () => {
    const normalized = normalizeGeminiTtsAudio(
      bytesToBase64(new Uint8Array([0x01, 0x00, 0xff, 0xff])),
      'audio/L16;codec=pcm;rate=24000',
    );
    const bytes = base64ToBytes(normalized.audioBase64);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    expect(bytes[44]).toBe(0x01);
    expect(bytes[45]).toBe(0x00);
    expect(view.getInt16(44, true)).toBe(1);
    expect(view.getInt16(46, true)).toBe(-1);
  });

  it('defaults L16 to 24 kHz and drops an odd trailing byte', () => {
    const normalized = normalizeGeminiTtsAudio(
      bytesToBase64(new Uint8Array([1, 0, 2])),
      'audio/l16',
    );
    const wavBytes = base64ToBytes(normalized.audioBase64);
    const view = new DataView(wavBytes.buffer);

    expect(view.getUint32(24, true)).toBe(24_000);
    expect(view.getUint32(40, true)).toBe(2);
  });

  it('leaves another mime for decodeAudioData and rejects empty data', () => {
    expect(normalizeGeminiTtsAudio('QUJD', 'audio/mpeg')).toEqual({
      audioBase64: 'QUJD',
      mimeType: 'audio/mpeg',
    });
    expect(() => normalizeGeminiTtsAudio('   ', 'audio/wav')).toThrowError(
      expect.objectContaining({ kind: 'empty' }),
    );
  });
});

describe('synthesizeGeminiSpeech', () => {
  const WAV_BASE64 = 'UklGRg==';

  it('posts to the native endpoint with the key header, never in the URL', async () => {
    const fetchMock = vi.fn<AiFetch>().mockResolvedValue(
      jsonResponse({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: 'audio/wav',
                    data: WAV_BASE64,
                  },
                },
              ],
            },
          },
        ],
      }),
    );

    const result = await synthesizeGeminiSpeech(
      GEMINI_PROVIDER,
      { apiKey: '  gemini-key  ', text: 'Hi', voice: 'Puck' },
      fetchMock,
    );

    expect(result).toMatchObject({
      audioBase64: WAV_BASE64,
      mimeType: 'audio/wav',
    });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TTS_MODEL_ID}:generateContent`,
    );
    expect(String(url)).not.toContain('gemini-key');
    expect(init).toMatchObject({
      method: 'POST',
      headers: expect.objectContaining({
        'x-goog-api-key': 'gemini-key',
        'Content-Type': 'application/json',
      }),
    });
    expect(JSON.parse(String(init?.body))).toMatchObject({
      contents: [{ role: 'user', parts: [{ text: 'Hi' }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } },
        },
      },
    });
  });

  it('posts to the selected model and falls back for an unknown id', async () => {
    const fetchMock = vi
      .fn<AiFetch>()
      .mockImplementation(async () =>
        jsonResponse({
          candidates: [
            { content: { parts: [{ inlineData: { data: WAV_BASE64 } }] } },
          ],
        }),
      );

    await synthesizeGeminiSpeech(
      GEMINI_PROVIDER,
      {
        apiKey: 'key',
        text: 'Hi',
        voice: 'Kore',
        model: 'gemini-3.8-flash-tts',
      },
      fetchMock,
    );
    await synthesizeGeminiSpeech(
      GEMINI_PROVIDER,
      {
        apiKey: 'key',
        text: 'Hi',
        voice: 'Kore',
        model: 'retired-tts',
      },
      fetchMock,
    );

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent',
    );
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TTS_MODEL_ID}:generateContent`,
    );
  });

  it('refuses a provider without the TTS capability', async () => {
    const fetchMock = vi.fn<AiFetch>();

    await expect(
      synthesizeGeminiSpeech(
        OPENCODE_GO_PROVIDER,
        { apiKey: 'key', text: 'Hi', voice: 'Kore' },
        fetchMock,
      ),
    ).rejects.toMatchObject({ kind: 'failed' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses an empty key or text without calling fetch', async () => {
    const fetchMock = vi.fn<AiFetch>();

    await expect(
      synthesizeGeminiSpeech(
        GEMINI_PROVIDER,
        { apiKey: '   ', text: 'Hi', voice: 'Kore' },
        fetchMock,
      ),
    ).rejects.toMatchObject({ kind: 'not-configured' });
    await expect(
      synthesizeGeminiSpeech(
        GEMINI_PROVIDER,
        { apiKey: 'key', text: '   ', voice: 'Kore' },
        fetchMock,
      ),
    ).rejects.toMatchObject({ kind: 'empty' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps a provider status to the shared adapter failure', async () => {
    const fetchMock = vi.fn<AiFetch>().mockResolvedValue(
      jsonResponse({ error: { message: 'quota exhausted' } }, 429),
    );

    await expect(
      synthesizeGeminiSpeech(
        GEMINI_PROVIDER,
        { apiKey: 'key', text: 'Hi', voice: 'Kore' },
        fetchMock,
      ),
    ).rejects.toMatchObject({ kind: 'rate-limited', status: 429 });
  });

  it('maps a network failure to the shared adapter failure', async () => {
    const fetchMock = vi
      .fn<AiFetch>()
      .mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(
      synthesizeGeminiSpeech(
        GEMINI_PROVIDER,
        { apiKey: 'key', text: 'Hi', voice: 'Kore' },
        fetchMock,
      ),
    ).rejects.toMatchObject({ kind: 'network' });
  });

  it('leaves an abort as caller control flow, not a provider failure', async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn<AiFetch>((_url, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    });

    const pending = synthesizeGeminiSpeech(
      GEMINI_PROVIDER,
      {
        apiKey: 'key',
        text: 'Hi',
        voice: 'Kore',
        signal: controller.signal,
      },
      fetchMock,
    );
    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});
