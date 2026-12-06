export { providerSupportsAudioInput, providerSupportsTts } from './capabilities';
export {
  bytesToBase64,
  isWithinGeminiInlineAudioLimit,
  transcribeAiAudio,
} from './audio';
export * from './client';
export * from './manual-endpoint';
export * from './providers';
export {
  GEMINI_TTS_MODEL_ID,
  GEMINI_TTS_MODELS,
  geminiTtsUrl,
  resolveGeminiTtsModel,
  synthesizeGeminiSpeech,
  type GeminiTtsModel,
  type GeminiTtsModelId,
} from './tts';
export * from './types';
export {
  DEFAULT_GEMINI_TTS_VOICE,
  GEMINI_TTS_VOICES,
  resolveGeminiTtsVoice,
  type GeminiTtsVoice,
} from './voices';
