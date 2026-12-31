/**
 * "Giải thích câu này" sheet (#222, mobile spec §6.10): offered over
 * the original article page when a settled selection is
 * sentence-like and AI is configured. On the shared bottom sheet
 * (the host hides the native WebView behind a snapshot while it is
 * open). States: offer (the selected sentence
 * plus the explicit Giải thích / Tra từ choice) → loading → answer
 * or the existing AI failure copy. Tapping Giải thích fires exactly
 * one BYOK request carrying only that sentence; closing aborts it
 * and drops any late result. A speaker (mirroring the extension
 * SentenceExplainCard) reads the selected sentence through the shared
 * lookup TTS path (Gemini when enabled+key → downloaded Kitten →
 * OS voice) only on tap. Nothing here persists anything.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';

import { Loader2, Sparkles, Volume2 } from 'lucide-react';

import { Button } from '@riff/components/ui/button';
import type { RiffStorage } from '@riff/lib/storage';

import { BottomSheet } from '@/app/BottomSheet';
import { mobileLocalTts } from '@/platform/kitten-tts';
import { nativeFetch } from '@/platform/native-http';
import {
  speakOnDevice,
  stopOnDeviceSpeech,
} from '@/platform/speech-synthesis';
import { playBase64Audio, unlockAudioContext } from '@/platform/tts-playback';
import {
  SENTENCE_EXPLAIN_FAILED_COPY,
  type ArticleSentenceExplanationOutcome,
} from '@/state/article-explain';
import {
  playLookupPronunciation,
  stopPlaybackSource,
  synthesizeMobileLookupTts,
  type LookupTtsSettingsSnapshot,
} from '@/state/lookup-tts';

/** Reader paragraphs are captured up to 1,000 chars; selections up to 500. */
const EXPLAIN_SPEAK_MAX_CHARS = 1000;

type ExplainSheetState =
  | { status: 'offer' }
  | { status: 'loading' }
  | { status: 'done'; text: string }
  | { status: 'error'; reason: string };

type ArticleExplainSheetProps = {
  /** The exact selected sentence being explained (display only). */
  sentence: string;
  /** Close and return to the live article page. */
  onClose: () => void;
  /** Used by the speaker's Gemini key lookup (never logs or stores it). */
  storage: Pick<RiffStorage, 'getAiKey'>;
  /** TTS settings snapshot; the speaker follows the shared lookup path. */
  ttsSettings: LookupTtsSettingsSnapshot;
  /**
   * Switch to the #220 lookup sheet for the same text instead of
   * explaining (the host swaps sheets without un-hiding the page).
   * Omitted when lookup is disabled on this surface: the button
   * hides, so the sheet can never dead-end with no destination.
   */
  onLookup?: (sentence: string) => void;
  /**
   * Run the one-shot explanation for `sentence`; resolves an
   * outcome (never throws for provider failures). The host wires
   * this to `explainArticleSentence` with the live settings.
   */
  onExplain: (signal?: AbortSignal) => Promise<ArticleSentenceExplanationOutcome>;
  triggerRef: RefObject<HTMLElement | null>;
};

export function ArticleExplainSheet({
  sentence,
  onClose,
  onLookup,
  onExplain,
  storage,
  triggerRef,
  ttsSettings,
}: ArticleExplainSheetProps) {
  const [state, setState] = useState<ExplainSheetState>({ status: 'offer' });
  const [speakLoading, setSpeakLoading] = useState(false);
  const [speakHint, setSpeakHint] = useState<string | null>(null);
  const [speakFailed, setSpeakFailed] = useState(false);
  const generationRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);
  const speakGenerationRef = useRef(0);
  const geminiSourceRef = useRef<unknown>(null);

  // Mount-only: unmount aborts any in-flight explanation/speech request,
  // stops audio and invalidates late results.
  useEffect(
    () => () => {
      generationRef.current += 1;
      controllerRef.current?.abort();
      controllerRef.current = null;
      speakGenerationRef.current += 1;
      stopPlaybackSource(geminiSourceRef.current);
      geminiSourceRef.current = null;
      stopOnDeviceSpeech();
    },
    [],
  );

  const speak = () => {
    const generation = ++speakGenerationRef.current;
    stopPlaybackSource(geminiSourceRef.current);
    geminiSourceRef.current = null;
    stopOnDeviceSpeech();
    setSpeakFailed(false);
    setSpeakHint(null);
    setSpeakLoading(true);
    // Unlock Web Audio synchronously inside the press gesture.
    unlockAudioContext();
    void (async () => {
      const outcome = await playLookupPronunciation(sentence, {
        requestTts: (value) =>
          synthesizeMobileLookupTts(value, {
            storage,
            settings: ttsSettings,
            fetchImpl: nativeFetch,
            maxLength: EXPLAIN_SPEAK_MAX_CHARS,
            localTts: mobileLocalTts,
          }),
        unlockAudio: unlockAudioContext,
        playGemini: (context, audioBase64) =>
          playBase64Audio(context, audioBase64),
        speakOnDevice,
        isStale: () => generation !== speakGenerationRef.current,
        onGeminiSource: (source) => {
          geminiSourceRef.current = source;
        },
      });
      if (generation !== speakGenerationRef.current) return;
      setSpeakLoading(false);
      setSpeakHint(outcome.hint);
      setSpeakFailed(outcome.via === 'failed');
    })();
  };

  const runExplain = () => {
    if (state.status === 'loading') return;
    const generation = ++generationRef.current;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ status: 'loading' });
    void (async () => {
      let outcome: ArticleSentenceExplanationOutcome;
      try {
        outcome = await onExplain(controller.signal);
      } catch {
        // The wired explainer maps provider failures to outcomes; a
        // throw here is outside that contract — still surface the
        // generic AI failure shape instead of hanging on loading.
        if (generation !== generationRef.current) return;
        setState({ status: 'error', reason: SENTENCE_EXPLAIN_FAILED_COPY });
        return;
      }
      if (generation !== generationRef.current) return;
      if (outcome.status === 'done') {
        setState({ status: 'done', text: outcome.text });
      } else {
        setState({ status: 'error', reason: outcome.reason });
      }
    })();
  };

  return (
    <BottomSheet
      action={
        <div className="flex shrink-0 flex-col items-end gap-0.5">
          <Button
            aria-busy={speakLoading}
            aria-label="Nghe phát âm câu đã chọn"
            className="min-h-11 min-w-11 shrink-0"
            disabled={speakLoading}
            onClick={speak}
            size="icon"
            type="button"
            variant="outline"
          >
            {speakLoading ? (
              <Loader2 aria-hidden="true" className="size-5 animate-spin" />
            ) : (
              <Volume2 aria-hidden="true" className="size-5" />
            )}
          </Button>
          {speakFailed ? (
            <span className="max-w-24 text-right text-[11px] leading-tight font-bold text-muted-foreground">
              Máy không phát được âm thanh
            </span>
          ) : speakHint !== null ? (
            <span className="max-w-28 text-right text-[11px] leading-tight font-bold text-muted-foreground">
              {speakHint}
            </span>
          ) : null}
        </div>
      }
      onClose={onClose}
      returnFocus={() => triggerRef.current}
      title="Giải thích câu này"
    >
      {(close) => (
        <>
          <div className="mt-1">
            <p className="text-[11px] font-black tracking-[0.1em] text-muted-foreground uppercase">
              Câu đã chọn
            </p>
            <p
              className="mt-1 border-2 border-foreground bg-accent px-2 py-1.5 text-sm leading-snug font-bold"
              lang="en"
            >
              {sentence}
            </p>
          </div>

          {state.status === 'offer' ? (
            <div className="mt-3 flex flex-col gap-2">
              <p className="text-xs leading-snug font-bold text-muted-foreground">
                Chỉ câu này được gửi tới nhà cung cấp AI đã cấu hình để
                giải thích nghĩa và điểm ngữ pháp đáng chú ý.
              </p>
              <div
                className={`grid w-full gap-2 ${
                  onLookup !== undefined ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                <Button
                  className="min-h-11 w-full min-w-0 gap-1 px-1.5 text-xs"
                  onClick={runExplain}
                  type="button"
                >
                  <Sparkles aria-hidden="true" className="size-3.5" />
                  Giải thích câu này
                </Button>
                {onLookup !== undefined ? (
                  <Button
                    className="min-h-11 w-full min-w-0 px-1.5 text-xs"
                    onClick={() => onLookup(sentence)}
                    type="button"
                    variant="outline"
                  >
                    Tra từ cụm này
                  </Button>
                ) : null}
              </div>
            </div>
          ) : state.status === 'loading' ? (
            <p
              aria-busy="true"
              className="mt-3 flex items-center gap-2 text-sm leading-snug font-bold text-muted-foreground"
              role="status"
            >
              <Loader2
                aria-hidden="true"
                className="size-4 shrink-0 animate-spin"
              />
              Đang giải thích…
            </p>
          ) : state.status === 'done' ? (
            <div className="mt-3 flex flex-col items-start gap-3">
              <p
                className="text-sm leading-relaxed font-bold whitespace-pre-line"
                lang="vi"
              >
                {state.text}
              </p>
              <Button
                className="min-h-11 px-4 text-sm"
                onClick={close}
                type="button"
                variant="outline"
              >
                Đóng
              </Button>
            </div>
          ) : (
            <div className="mt-3 flex flex-col items-start gap-3">
              <p className="text-sm leading-snug font-bold" role="alert">
                {state.reason}
              </p>
              <Button
                className="min-h-11 px-4 text-sm"
                onClick={close}
                type="button"
                variant="outline"
              >
                Đóng
              </Button>
            </div>
          )}
        </>
      )}
    </BottomSheet>
  );
}
