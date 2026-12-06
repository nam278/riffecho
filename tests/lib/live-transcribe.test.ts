import { describe, expect, it } from 'vitest';

import { bytesToBase64 } from '@/lib/base64';
import {
  DEFAULT_LIVE_TRANSCRIBE_PROVIDER_ID,
  LIVE_TRANSCRIBE_MODEL,
  LIVE_TRANSCRIBE_MODEL_ID,
  LIVE_TRANSCRIBE_MODELS,
  LIVE_TRANSCRIBE_PROVIDERS,
  LIVE_TRANSCRIBE_SAMPLE_RATE,
  LIVE_TRANSCRIBE_TOKEN_URL,
  LIVE_TRANSCRIBE_WS_URL,
  applyLiveServerEvent,
  buildLiveAudioMessage,
  buildLiveAudioStreamEndMessage,
  buildLiveTranscribeSetupMessage,
  buildLiveTranscribeTokenRequest,
  createLiveTranscriptState,
  isLiveTranscribeTokenRequest,
  isLiveTranscribeTokenResponse,
  liveTranscribeSocketUrl,
  liveTranscriptText,
  parseLiveServerMessage,
  parseLiveTranscribeToken,
  resolveLiveTranscriptionModel,
  resolveLiveTranscriptionProvider,
  resolveLiveTranscriptionProviderId,
} from '@/lib/live-transcribe';

const NOW = new Date('2026-12-06T10:00:00.000Z');

describe('live transcription constants', () => {
  it('pins the dedicated model and constrained WebSocket endpoint', () => {
    expect(LIVE_TRANSCRIBE_MODEL_ID).toBe('gemini-3.5-transcribe-live');
    expect(LIVE_TRANSCRIBE_MODEL).toBe(
      'models/gemini-3.5-transcribe-live',
    );
    expect(LIVE_TRANSCRIBE_SAMPLE_RATE).toBe(16_000);
    expect(LIVE_TRANSCRIBE_WS_URL).toBe(
      'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained',
    );
  });

  it('puts the ephemeral token in the access_token query, encoded', () => {
    expect(liveTranscribeSocketUrl('authenticationTokens/a b')).toBe(
      `${LIVE_TRANSCRIBE_WS_URL}?access_token=authenticationTokens%2Fa%20b`,
    );
  });
});

describe('live provider and model catalogs', () => {
  it('offers follow-main and Gemini as the live provider choices', () => {
    expect(
      LIVE_TRANSCRIBE_PROVIDERS.map(({ id, label }) => ({ id, label })),
    ).toEqual([
      { id: 'selected', label: 'Theo provider AI' },
      { id: 'gemini', label: 'Google Gemini' },
    ]);
    expect(DEFAULT_LIVE_TRANSCRIBE_PROVIDER_ID).toBe('selected');
  });

  it('offers the single documented live model with its default label', () => {
    expect(
      LIVE_TRANSCRIBE_MODELS.map(({ id, label }) => ({ id, label })),
    ).toEqual([
      {
        id: 'gemini-3.5-transcribe-live',
        label: 'Gemini 3.5 Transcribe Live',
      },
    ]);
    expect(LIVE_TRANSCRIBE_MODELS[0]?.hint).toContain('Mặc định');
  });

  it('resolves selected to the main provider', () => {
    expect(
      resolveLiveTranscriptionProvider({
        aiProvider: 'gemini',
        aiLiveProvider: 'selected',
      }).id,
    ).toBe('gemini');
    expect(
      resolveLiveTranscriptionProvider({
        aiProvider: 'opencode-go',
        aiLiveProvider: 'selected',
      }).id,
    ).toBe('opencode-go');
    expect(
      resolveLiveTranscriptionProvider({
        aiProvider: 'manual',
        aiManualBaseUrl: 'https://localhost:8080/v1',
        aiLiveProvider: 'selected',
      }),
    ).toMatchObject({
      id: 'manual',
      chatBaseUrl: 'https://localhost:8080/v1',
    });
  });

  it('pins Gemini when the live provider is Gemini', () => {
    expect(
      resolveLiveTranscriptionProvider({
        aiProvider: 'opencode-go',
        aiLiveProvider: 'gemini',
      }),
    ).toMatchObject({ id: 'gemini', label: 'Google Gemini' });
  });

  it('treats an empty or unknown provider as selected', () => {
    for (const value of ['', '   ', 'future-live-provider', undefined]) {
      expect(
        resolveLiveTranscriptionProvider({
          aiProvider: 'opencode-go',
          aiLiveProvider: value,
        }).id,
      ).toBe('opencode-go');
      expect(resolveLiveTranscriptionProviderId(value)).toBe('selected');
    }
  });

  it('resolves unknown or empty live models to the documented default', () => {
    for (const value of [
      '',
      '   ',
      'retired-live-model',
      undefined,
      null,
    ]) {
      expect(resolveLiveTranscriptionModel(value)).toBe(
        'gemini-3.5-transcribe-live',
      );
    }
    expect(resolveLiveTranscriptionModel(' gemini-3.5-transcribe-live ')).toBe(
      'gemini-3.5-transcribe-live',
    );
  });
});

describe('buildLiveTranscribeTokenRequest', () => {
  it('locks the token to the transcription model and English audio', () => {
    const request = buildLiveTranscribeTokenRequest(NOW);

    expect(request.url).toBe(LIVE_TRANSCRIBE_TOKEN_URL);
    expect(request.body).toEqual({
      uses: 1,
      expireTime: '2026-12-06T10:30:00.000Z',
      newSessionExpireTime: '2026-12-06T10:01:00.000Z',
      bidiGenerateContentSetup: {
        model: LIVE_TRANSCRIBE_MODEL,
        generationConfig: { responseModalities: ['TEXT'] },
        inputAudioTranscription: { languageCodes: ['en-US'] },
      },
    });
  });

  it('locks the token to the resolved live model', () => {
    const request = buildLiveTranscribeTokenRequest(
      NOW,
      LIVE_TRANSCRIBE_MODEL_ID,
    );

    expect(
      (request.body.bidiGenerateContentSetup as Record<string, unknown>).model,
    ).toBe(LIVE_TRANSCRIBE_MODEL);
  });

  it('falls back to the documented live model for a stale id', () => {
    const request = buildLiveTranscribeTokenRequest(
      NOW,
      'retired-live-model',
    );

    expect(
      (request.body.bidiGenerateContentSetup as Record<string, unknown>).model,
    ).toBe(LIVE_TRANSCRIBE_MODEL);
  });

  it('never carries a key or learner content in the provisioning body', () => {
    const body = JSON.stringify(buildLiveTranscribeTokenRequest(NOW).body);

    expect(body).not.toContain('api-key');
    expect(body).not.toContain('apiKey');
    expect(body).not.toContain('transcript');
  });
});

describe('parseLiveTranscribeToken', () => {
  it('reads the short-lived token from the response name', () => {
    expect(
      parseLiveTranscribeToken({ name: 'authenticationTokens/abc123' }),
    ).toBe('authenticationTokens/abc123');
    expect(parseLiveTranscribeToken({ name: '  token  ' })).toBe('token');
  });

  it('treats a missing, empty or malformed token as absent', () => {
    expect(parseLiveTranscribeToken({})).toBeNull();
    expect(parseLiveTranscribeToken({ name: '' })).toBeNull();
    expect(parseLiveTranscribeToken({ name: '   ' })).toBeNull();
    expect(parseLiveTranscribeToken({ name: 42 })).toBeNull();
    expect(parseLiveTranscribeToken(null)).toBeNull();
    expect(parseLiveTranscribeToken('token')).toBeNull();
  });
});

describe('WebSocket message builders', () => {
  it('builds the setup message with the same locked config', () => {
    expect(buildLiveTranscribeSetupMessage()).toEqual({
      setup: {
        model: LIVE_TRANSCRIBE_MODEL,
        generationConfig: { responseModalities: ['TEXT'] },
        inputAudioTranscription: { languageCodes: ['en-US'] },
      },
    });
  });

  it('builds the first frame with the model returned by the token', () => {
    expect(
      buildLiveTranscribeSetupMessage(LIVE_TRANSCRIBE_MODEL_ID),
    ).toEqual({
      setup: {
        model: LIVE_TRANSCRIBE_MODEL,
        generationConfig: { responseModalities: ['TEXT'] },
        inputAudioTranscription: { languageCodes: ['en-US'] },
      },
    });
  });

  it('normalizes an unknown setup model to the documented default', () => {
    expect(buildLiveTranscribeSetupMessage('retired-live-model')).toEqual({
      setup: {
        model: LIVE_TRANSCRIBE_MODEL,
        generationConfig: { responseModalities: ['TEXT'] },
        inputAudioTranscription: { languageCodes: ['en-US'] },
      },
    });
  });

  it('keeps the token lock and the first frame on the same resolved model', () => {
    const modelId = resolveLiveTranscriptionModel('retired-live-model');
    const token = buildLiveTranscribeTokenRequest(NOW, modelId);
    const setup = buildLiveTranscribeSetupMessage(modelId);

    expect(
      (token.body.bidiGenerateContentSetup as Record<string, unknown>).model,
    ).toBe((setup.setup as Record<string, unknown>).model);
  });

  it('builds a base64 PCM realtime input at 16 kHz', () => {
    const pcm = new Uint8Array([0, 0, 1, 0]);

    expect(buildLiveAudioMessage(pcm)).toEqual({
      realtimeInput: {
        audio: {
          mimeType: 'audio/pcm;rate=16000',
          data: bytesToBase64(pcm),
        },
      },
    });
  });

  it('builds the explicit audio stream end', () => {
    expect(buildLiveAudioStreamEndMessage()).toEqual({
      realtimeInput: { audioStreamEnd: true },
    });
  });
});

describe('parseLiveServerMessage', () => {
  it('recognises setupComplete', () => {
    expect(parseLiveServerMessage('{"setupComplete":{}}')).toEqual({
      type: 'setup-complete',
    });
    expect(parseLiveServerMessage({ setupComplete: true })).toEqual({
      type: 'setup-complete',
    });
  });

  it('recognises interim and final input transcriptions', () => {
    expect(
      parseLiveServerMessage({
        serverContent: {
          interimInputTranscription: { text: 'Hel' },
        },
      }),
    ).toEqual({ type: 'interim', text: 'Hel' });
    expect(
      parseLiveServerMessage({
        serverContent: {
          inputTranscription: { text: 'Hello.' },
          turnComplete: true,
        },
      }),
    ).toEqual({ type: 'final', text: 'Hello.' });
  });

  it('recognises errors and goAway', () => {
    expect(
      parseLiveServerMessage({
        error: { code: 1007, message: 'Invalid payload' },
      }),
    ).toEqual({ type: 'error', message: 'Invalid payload' });
    expect(parseLiveServerMessage({ goAway: { timeLeft: '5s' } })).toEqual({
      type: 'go-away',
    });
  });

  it('ignores empty, unknown and malformed messages', () => {
    expect(parseLiveServerMessage('not json')).toBeNull();
    expect(parseLiveServerMessage({})).toBeNull();
    expect(
      parseLiveServerMessage({
        serverContent: { interimInputTranscription: { text: '  ' } },
      }),
    ).toBeNull();
  });
});

describe('live transcript accumulation', () => {
  it('shows the interim text until a final replaces it', () => {
    const state = applyLiveServerEvent(createLiveTranscriptState(), {
      type: 'interim',
      text: 'Hel',
    });
    expect(liveTranscriptText(state)).toBe('Hel');

    const final = applyLiveServerEvent(state, {
      type: 'final',
      text: 'Hello.',
    });
    expect(final.interim).toBe('');
    expect(final.finals).toEqual(['Hello.']);
    expect(liveTranscriptText(final)).toBe('Hello.');
  });

  it('appends multiple finals in order', () => {
    const first = applyLiveServerEvent(createLiveTranscriptState(), {
      type: 'final',
      text: 'Hello',
    });
    const second = applyLiveServerEvent(first, {
      type: 'final',
      text: 'there.',
    });

    expect(second.finals).toEqual(['Hello', 'there.']);
    expect(liveTranscriptText(second)).toBe('Hello there.');
  });

  it('keeps interim text after the finals while the learner speaks', () => {
    const state = applyLiveServerEvent(
      applyLiveServerEvent(createLiveTranscriptState(), {
        type: 'final',
        text: 'I want',
      }),
      { type: 'interim', text: 'to go' },
    );

    expect(liveTranscriptText(state)).toBe('I want to go');
  });
});

describe('runtime token message guards', () => {
  it('accepts the token request and success/failure responses', () => {
    expect(isLiveTranscribeTokenRequest({ type: 'LIVE_TRANSCRIBE_TOKEN' })).toBe(
      true,
    );
    expect(isLiveTranscribeTokenRequest({ type: 'LOOKUP_TTS' })).toBe(false);
    expect(
      isLiveTranscribeTokenResponse({
        ok: true,
        token: 'abc',
        modelId: 'gemini-3.5-transcribe-live',
      }),
    ).toBe(true);
    expect(
      isLiveTranscribeTokenResponse({ ok: false, reason: 'key-missing' }),
    ).toBe(true);
    expect(
      isLiveTranscribeTokenResponse({ ok: false, reason: 'unsupported' }),
    ).toBe(true);
    expect(isLiveTranscribeTokenResponse({ ok: false, reason: 'failed' })).toBe(
      true,
    );
  });

  it('rejects malformed token responses', () => {
    expect(isLiveTranscribeTokenResponse({ ok: true })).toBe(false);
    expect(
      isLiveTranscribeTokenResponse({
        ok: true,
        token: '  ',
        modelId: 'gemini-3.5-transcribe-live',
      }),
    ).toBe(false);
    expect(isLiveTranscribeTokenResponse({ ok: true, token: 'abc' })).toBe(
      false,
    );
    expect(
      isLiveTranscribeTokenResponse({
        ok: true,
        token: 'abc',
        modelId: 'retired-live-model',
      }),
    ).toBe(false);
    expect(
      isLiveTranscribeTokenResponse({
        ok: true,
        token: 'abc',
        modelId: ' models/gemini-3.5-transcribe-live ',
      }),
    ).toBe(false);
    expect(isLiveTranscribeTokenResponse({ ok: false, reason: 'empty' })).toBe(
      false,
    );
    expect(
      isLiveTranscribeTokenResponse({ ok: false, reason: 'not-configured' }),
    ).toBe(false);
    expect(isLiveTranscribeTokenResponse(null)).toBe(false);
  });
});
