/**
 * Gemini prebuilt TTS voices (v1.30, ticket #109).
 *
 * The names are provider data. Unknown stored values resolve to the stable
 * default so a renamed/removed voice never breaks Settings or playback.
 */

export const GEMINI_TTS_VOICES = [
  'Zephyr',
  'Puck',
  'Charon',
  'Kore',
  'Fenrir',
  'Leda',
  'Orus',
  'Aoede',
  'Callirrhoe',
  'Autonoe',
  'Enceladus',
  'Iapetus',
  'Umbriel',
  'Algieba',
  'Despina',
  'Erinome',
  'Algenib',
  'Rasalgethi',
  'Laomedeia',
  'Achernar',
  'Alnilam',
  'Schedar',
  'Gacrux',
  'Pulcherrima',
  'Achird',
  'Zubenelgenubi',
  'Vindemiatrix',
  'Sadachbia',
  'Sadaltager',
  'Sulafat',
] as const;

export type GeminiTtsVoice = (typeof GEMINI_TTS_VOICES)[number];

export const DEFAULT_GEMINI_TTS_VOICE: GeminiTtsVoice = 'Kore';

const VOICE_SET: ReadonlySet<string> = new Set(GEMINI_TTS_VOICES);

export function isGeminiTtsVoice(value: unknown): value is GeminiTtsVoice {
  return typeof value === 'string' && VOICE_SET.has(value);
}

/** Stored voice -> a catalog member; empty/unknown values use Kore. */
export function resolveGeminiTtsVoice(
  value: string | null | undefined,
): GeminiTtsVoice {
  return isGeminiTtsVoice(value) ? value : DEFAULT_GEMINI_TTS_VOICE;
}
