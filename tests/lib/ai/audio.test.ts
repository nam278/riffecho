import { describe, expect, it, vi } from 'vitest';

import {
  GEMINI_CHAT_BASE_URL,
  GEMINI_PROVIDER,
  MANUAL_AI_PROVIDER,
  OPENCODE_GO_PROVIDER,
  providerSupportsAudioInput,
  providerSupportsTts,
  type AiFetch,
  type AiModel,
} from '@/lib/ai';
import {
  buildAiAudioTranscriptRequest,
  bytesToBase64,
  isWithinGeminiInlineAudioLimit,
  normalizeAiTranscript,
  transcribeAiAudio,
} from '@/lib/ai/audio';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function geminiModel(overrides: Partial<AiModel> = {}): AiModel {
  return {
    id: 'gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
    providerId: 'gemini',
    efforts: ['low', 'medium', 'high'],
    baseUrl: GEMINI_CHAT_BASE_URL,
    inputPrice: null,
    outputPrice: null,
    ...overrides,
  };
}

describe('audio provider gate', () => {
  it('reads capability flags, not provider ids', () => {
    expect(providerSupportsAudioInput(GEMINI_PROVIDER)).toBe(true);
    expect(providerSupportsAudioInput(OPENCODE_GO_PROVIDER)).toBe(false);
    expect(providerSupportsAudioInput(MANUAL_AI_PROVIDER)).toBe(false);
    expect(providerSupportsTts(GEMINI_PROVIDER)).toBe(true);
    expect(providerSupportsTts(OPENCODE_GO_PROVIDER)).toBe(false);
    expect(providerSupportsTts(MANUAL_AI_PROVIDER)).toBe(false);
  });

  it('rejects an id-only clone that does not declare the capability', () => {
    expect(
      providerSupportsAudioInput({ ...GEMINI_PROVIDER, audioInput: undefined }),
    ).toBe(false);
    expect(
      providerSupportsTts({ ...GEMINI_PROVIDER, tts: undefined }),
    ).toBe(false);
  });
});

describe('buildAiAudioTranscriptRequest', () => {
  it('sends the transcript-only prompt and one WAV input_audio part', () => {
    const request = buildAiAudioTranscriptRequest({
      model: geminiModel(),
      effort: 'low',
      audioBase64: 'AAAA',
    });
    const body = request.body as {
      model: string;
      reasoning_effort?: string;
      messages: Array<{
        role: string;
        content: string | Array<Record<string, unknown>>;
      }>;
    };

    expect(request.url).toBe(`${GEMINI_CHAT_BASE_URL}/chat/completions`);
    expect(body.model).toBe('gemini-3.8-flash');
    expect(body.reasoning_effort).toBe('low');
    expect(body.messages[0]?.role).toBe('system');
    expect(body.messages[0]?.content).toContain('verbatim');
    expect(body.messages[0]?.content).toContain('English');
    expect(body.messages[1]?.role).toBe('user');
    expect(body.messages[1]?.content).toEqual([
      {
        type: 'text',
        text: expect.stringContaining('Transcribe'),
      },
      {
        type: 'input_audio',
        input_audio: { data: 'AAAA', format: 'wav' },
      },
    ]);
  });

  it('omits an effort the model does not advertise', () => {
    const request = buildAiAudioTranscriptRequest({
      model: geminiModel({ efforts: [] }),
      effort: 'low',
      audioBase64: 'AAAA',
    });

    expect(request.body).not.toHaveProperty('reasoning_effort');
  });
});

describe('normalizeAiTranscript', () => {
  it('trims whitespace, fences, labels and wrapping quotes', () => {
    expect(normalizeAiTranscript('  Hello there.  ')).toBe('Hello there.');
    expect(normalizeAiTranscript('```\nHello there.\n```')).toBe('Hello there.');
    expect(normalizeAiTranscript('Transcript: “Hello there.”')).toBe(
      'Hello there.',
    );
    expect(normalizeAiTranscript('(silence)')).toBeNull();
    expect(normalizeAiTranscript('[no speech]')).toBeNull();
    expect(normalizeAiTranscript('...')).toBeNull();
    expect(normalizeAiTranscript('   ')).toBeNull();
  });
});

describe('bytesToBase64', () => {
  it('encodes bytes with padding', () => {
    expect(bytesToBase64(new Uint8Array([0, 0, 0]))).toBe('AAAA');
    expect(bytesToBase64(new Uint8Array([255, 255, 255]))).toBe('////');
    expect(bytesToBase64(new Uint8Array([72, 105]))).toBe('SGk=');
    expect(bytesToBase64(new Uint8Array(0))).toBe('');
  });
});

describe('isWithinGeminiInlineAudioLimit', () => {
  it('keeps a normal take and rejects an oversized base64 request', () => {
    // 15 s mono 48 kHz 16-bit WAV is ~1.4 MB raw and ~1.9 MB base64.
    expect(isWithinGeminiInlineAudioLimit(15 * 48_000 * 2)).toBe(true);
    expect(isWithinGeminiInlineAudioLimit(20 * 1024 * 1024)).toBe(false);
    expect(isWithinGeminiInlineAudioLimit(0)).toBe(false);
  });
});

describe('transcribeAiAudio', () => {
  it('posts to Gemini, reads the transcript and returns usage', async () => {
    const fetchMock = vi.fn<AiFetch>().mockResolvedValue(
      jsonResponse({
        choices: [{ message: { content: '  “Hello there.”  ' } }],
        usage: { prompt_tokens: 12, completion_tokens: 3 },
      }),
    );

    const result = await transcribeAiAudio(
      GEMINI_PROVIDER,
      {
        apiKey: '  gemini-key  ',
        model: geminiModel(),
        effort: 'low',
        audioBase64: 'AAAA',
      },
      fetchMock,
    );

    expect(result).toEqual({
      text: 'Hello there.',
      model: 'gemini-3.8-flash',
      usage: { inputTokens: 12, outputTokens: 3, totalTokens: 15 },
    });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${GEMINI_CHAT_BASE_URL}/chat/completions`);
    expect(init).toMatchObject({
      method: 'POST',
      headers: expect.objectContaining({
        Authorization: 'Bearer gemini-key',
        'Content-Type': 'application/json',
      }),
    });
    const body = JSON.parse(String(init?.body)) as {
      messages: Array<{ role: string; content: unknown }>;
    };
    expect(body.messages[1]?.content).toContainEqual({
      type: 'input_audio',
      input_audio: { data: 'AAAA', format: 'wav' },
    });
  });

  it('turns a silence marker into an empty transcript', async () => {
    const fetchMock = vi.fn<AiFetch>().mockResolvedValue(
      jsonResponse({
        choices: [{ message: { content: '[silence]' } }],
      }),
    );

    const result = await transcribeAiAudio(
      GEMINI_PROVIDER,
      { apiKey: 'key', model: geminiModel(), audioBase64: 'AAAA' },
      fetchMock,
    );
    expect(result.text).toBeNull();
  });

  it('maps a whitespace-only response to the empty failure', async () => {
    const fetchMock = vi.fn<AiFetch>().mockResolvedValue(
      jsonResponse({ choices: [{ message: { content: '   ' } }] }),
    );

    await expect(
      transcribeAiAudio(
        GEMINI_PROVIDER,
        { apiKey: 'key', model: geminiModel(), audioBase64: 'AAAA' },
        fetchMock,
      ),
    ).rejects.toMatchObject({ kind: 'empty' });
  });

  it('refuses another provider without calling fetch', async () => {
    const fetchMock = vi.fn<AiFetch>();

    await expect(
      transcribeAiAudio(
        OPENCODE_GO_PROVIDER,
        { apiKey: 'key', model: geminiModel(), audioBase64: 'AAAA' },
        fetchMock,
      ),
    ).rejects.toMatchObject({ kind: 'failed' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects empty audio without calling fetch', async () => {
    const fetchMock = vi.fn<AiFetch>();

    await expect(
      transcribeAiAudio(
        GEMINI_PROVIDER,
        { apiKey: 'key', model: geminiModel(), audioBase64: '   ' },
        fetchMock,
      ),
    ).rejects.toMatchObject({ kind: 'empty' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
