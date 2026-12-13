/**
 * Tra từ sheet (#183, mobile spec §6.8/§8.7): manual query input plus
 * the looked-up word/phrase — opened from a transcript selection or
 * the header Tra từ button, with the picked text prefilled and already
 * running. Same bottom-sheet pattern as the Dịch sheet (drag handle,
 * backdrop close, Escape dismisses, focus returns to the trigger).
 * The speaker only sounds on press: Gemini TTS when the AI-tab toggle,
 * provider and stored key allow it, otherwise the OS en-US voice, with
 * one short hint after a fallback. `#183` results are never persisted
 * (the shared lookup session cache is memory-only) and opening the
 * sheet never speaks.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';

import {
  ChevronLeft,
  Languages,
  Loader2,
  RefreshCw,
  Volume2,
  X,
} from 'lucide-react';

import { Button } from '@riff/components/ui/button';
import { Input } from '@riff/components/ui/input';
import {
  LookupError,
  isSingleWord,
  normalizeLookupText,
  type LookupErrorCode,
  type LookupResult,
} from '@riff/lib/lookup';
import type { RiffStorage } from '@riff/lib/storage';

import { nativeFetch } from '@/platform/native-http';
import {
  speakOnDevice,
  stopOnDeviceSpeech,
} from '@/platform/speech-synthesis';
import { playBase64Audio, unlockAudioContext } from '@/platform/tts-playback';
import { parseBtwCommand } from '@/state/btw';
import {
  lookupErrorCopy,
  lookupErrorRetryable,
  lookupGlossHintCopy,
  lookupGlossSourceLabel,
} from '@/state/lookup-copy';
import {
  playLookupPronunciation,
  synthesizeMobileLookupTts,
  type LookupTtsSettingsSnapshot,
} from '@/state/lookup-tts';

type LookupSheetState =
  | { status: 'idle' }
  | { status: 'loading'; text: string }
  | { status: 'ready'; result: LookupResult }
  | { status: 'error'; text: string; error: LookupErrorCode };

/** One level of the nested-lookup stack (tra trên tra từ). */
type LookupFrame = {
  state: LookupSheetState;
  draft: string;
  /**
   * True when the frame was pushed while only the dictionary partial
   * was showing (gloss still in flight): backing into it re-runs the
   * lookup instead of restoring a gloss-less snapshot forever.
   */
  pending?: boolean;
};

const MAX_NESTED_DEPTH = 5;

type LookupSheetProps = {
  storage: RiffStorage;
  /** Prefilled query (transcript selection or manual open). */
  initialText: string;
  onClose: () => void;
  triggerRef: RefObject<HTMLElement | null>;
  /**
   * Bound to the Player's settings snapshot (dict + AI gloss). The
   * optional callback receives dictionary definitions as soon as they
   * land, while a slower AI gloss is still pending.
   */
  lookup: (
    text: string,
    onDictionaryReady?: (partial: LookupResult) => void,
  ) => Promise<LookupResult>;
  ttsSettings: LookupTtsSettingsSnapshot;
  /**
   * `/btw <question>` typed here opens the chat instead of looking up
   * (#184); null while `/btw` is locked, so the sheet shows a hint
   * and sends nothing.
   */
  onBtwCommand: ((question: string) => void) | null;
};

export function LookupSheet({
  storage,
  initialText,
  onClose,
  triggerRef,
  lookup,
  ttsSettings,
  onBtwCommand,
}: LookupSheetProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(initialText);
  // A prefilled query shows its loading row on the very first frame —
  // the sheet must never mount into the idle hint and only start
  // working after the mount effect fires.
  const [state, setState] = useState<LookupSheetState>(() => {
    const text = normalizeLookupText(initialText);
    return text.length > 0 && parseBtwCommand(initialText) === null
      ? { status: 'loading', text }
      : { status: 'idle' };
  });
  const [history, setHistory] = useState<LookupFrame[]>([]);
  /** True while the shown result is a dictionary partial (gloss pending). */
  const [glossPending, setGlossPending] = useState(false);
  const [speakLoading, setSpeakLoading] = useState(false);
  const [speakHint, setSpeakHint] = useState<string | null>(null);
  const [speakFailed, setSpeakFailed] = useState(false);
  const [btwHint, setBtwHint] = useState(false);
  const generationRef = useRef(0);
  const speakGenerationRef = useRef(0);
  const geminiSourceRef = useRef<unknown>(null);
  const lookupRef = useRef(lookup);
  // Sync after commit, not during render (#185 review).
  useEffect(() => {
    lookupRef.current = lookup;
  });
  const runRef = useRef<(text: string) => void>(() => undefined);

  const stopSpeech = () => {
    const source = geminiSourceRef.current;
    geminiSourceRef.current = null;
    if (
      source !== null &&
      typeof source === 'object' &&
      'stop' in source &&
      typeof (source as { stop: unknown }).stop === 'function'
    ) {
      try {
        (source as { stop: () => void }).stop();
      } catch {
        // Already ended.
      }
    }
    stopOnDeviceSpeech();
  };

  const runLookup = (rawText: string) => {
    const text = normalizeLookupText(rawText);
    const generation = ++generationRef.current;
    // A new query supersedes any in-flight speaker press too: its
    // audio must not start over the new lookup (review #183).
    speakGenerationRef.current += 1;
    stopSpeech();
    setSpeakLoading(false);
    setSpeakHint(null);
    setSpeakFailed(false);
    setGlossPending(false);
    if (text.length === 0) {
      setState({ status: 'error', text, error: 'empty' });
      return;
    }
    setState({ status: 'loading', text });
    void (async () => {
      try {
        const result = await lookupRef.current(text, (partial) => {
          // Dictionary landed while the gloss is still in flight:
          // show definitions now; the final result replaces this.
          if (generation === generationRef.current) {
            setGlossPending(true);
            setState({ status: 'ready', result: partial });
          }
        });
        if (generation !== generationRef.current) return;
        setGlossPending(false);
        setState({ status: 'ready', result });
      } catch (error) {
        if (generation !== generationRef.current) return;
        setGlossPending(false);
        const code: LookupErrorCode =
          error instanceof LookupError ? error.code : 'failed';
        setState({ status: 'error', text, error: code });
      }
    })();
  };
  // Sync after commit, not during render (#185 review); declared
  // before the mount effect below so a prefilled run sees it.
  useEffect(() => {
    runRef.current = runLookup;
  });

  // Mount-only: focus the input for a manual open (a prefilled search
  // runs at once and must not pop the keyboard over the result);
  // auto-run a prefilled selection; stop speech on unmount. A prefilled
  // `/btw …` (Home input or Player selection) hands off to the chat
  // instead of looking up — never fire a dictionary/AI request with it
  // (#184 review); while `/btw` is locked it only shows the hint.
  useEffect(() => {
    const btw = parseBtwCommand(draft);
    if (btw !== null) {
      if (onBtwCommand !== null) {
        onBtwCommand(btw.question);
      } else {
        setBtwHint(true);
        inputRef.current?.focus();
      }
    } else if (normalizeLookupText(draft).length > 0) {
      closeRef.current?.focus();
      runRef.current(draft);
    } else {
      inputRef.current?.focus();
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      generationRef.current += 1;
      speakGenerationRef.current += 1;
      stopSpeech();
      triggerRef.current?.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = () => {
    // `/btw …` in the lookup box opens the chat instead (#184), like
    // the extension panel input; while `/btw` is locked it only hints.
    const btw = parseBtwCommand(draft);
    if (btw !== null) {
      if (onBtwCommand !== null) {
        onBtwCommand(btw.question);
      } else {
        setBtwHint(true);
      }
      return;
    }
    const text = normalizeLookupText(draft);
    if (state.status === 'ready' && text === state.result.text) return;
    if (state.status === 'loading' && text === state.text) return;
    runLookup(text);
  };

  const speak = (text: string) => {
    const generation = ++speakGenerationRef.current;
    stopSpeech();
    setSpeakFailed(false);
    setSpeakHint(null);
    setSpeakLoading(true);
    // Unlock Web Audio synchronously inside the press gesture.
    unlockAudioContext();
    void (async () => {
      const outcome = await playLookupPronunciation(text, {
        requestTts: (value) =>
          synthesizeMobileLookupTts(value, {
            storage,
            settings: ttsSettings,
            fetchImpl: nativeFetch,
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

  // Nested lookup (tra trên tra từ): tapping a word inside the
  // definitions/examples pushes the current frame and looks that word
  // up in place; the back button restores the previous result as-is
  // (no refetch). Depth is capped so definition chains cannot wander
  // forever; past the cap a tap simply replaces the current level.
  const frameText = (frame: LookupFrame): string =>
    frame.state.status === 'ready'
      ? frame.state.result.text
      : frame.state.status === 'loading' || frame.state.status === 'error'
        ? frame.state.text
        : normalizeLookupText(frame.draft);
  const currentText =
    state.status === 'ready'
      ? state.result.text
      : state.status === 'loading' || state.status === 'error'
        ? state.text
        : normalizeLookupText(draft);
  const trail = [...history.map(frameText), currentText]
    .filter((text) => text.length > 0)
    .join(' › ');
  const openNestedLookup = (rawWord: string) => {
    const word = normalizeLookupText(rawWord);
    if (word.length === 0 || word.toLowerCase() === currentText.toLowerCase()) {
      return;
    }
    setHistory((frames) =>
      frames.length >= MAX_NESTED_DEPTH
        ? frames
        : [...frames, { state, draft, pending: glossPending }],
    );
    setDraft(word);
    setBtwHint(false);
    runLookup(word);
  };
  const goBack = () => {
    const previous = history[history.length - 1];
    if (previous === undefined) {
      return;
    }
    // Invalidate any in-flight nested lookup/speech before restoring.
    generationRef.current += 1;
    speakGenerationRef.current += 1;
    stopSpeech();
    setSpeakLoading(false);
    setSpeakHint(null);
    setSpeakFailed(false);
    setBtwHint(false);
    setGlossPending(false);
    setHistory((frames) => frames.slice(0, -1));
    if (previous.pending === true) {
      // The frame was a dictionary partial whose gloss was discarded
      // when the nested lookup superseded it: re-run instead of
      // restoring a permanently gloss-less snapshot. Re-run the
      // framed result's own text, not the (user-editable) draft.
      const rerunText = frameText(previous);
      setDraft(rerunText);
      runLookup(rerunText);
      return;
    }
    setState(previous.state);
    setDraft(previous.draft);
  };

  const readyText = state.status === 'ready' ? state.result.text : null;

  return (
    <div
      aria-labelledby="lookup-sheet-title"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
    >
      <button
        aria-hidden="true"
        className="absolute inset-0 bg-foreground/40"
        onClick={onClose}
        tabIndex={-1}
        type="button"
      />
      <div className="relative max-h-[85dvh] w-full max-w-[560px] overflow-y-auto rounded-t-2xl border-2 border-b-0 border-foreground bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-foreground/30"
        />
        <button
          aria-label="Đóng"
          className="absolute top-2 right-2 grid min-h-11 min-w-11 place-items-center rounded-md"
          onClick={onClose}
          ref={closeRef}
          type="button"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
        <div className="flex items-center gap-1 pr-12">
          {history.length > 0 ? (
            <button
              aria-label="Quay lại tra từ trước"
              className="btn-press grid min-h-11 min-w-11 place-items-center rounded-md"
              onClick={goBack}
              type="button"
            >
              <ChevronLeft aria-hidden="true" className="size-5" />
            </button>
          ) : null}
          <p
            className="flex-1 text-base leading-snug font-black"
            id="lookup-sheet-title"
          >
            Tra từ
          </p>
        </div>
        {history.length > 0 && trail.length > 0 ? (
          <p className="mt-1 text-xs leading-snug font-bold text-muted-foreground">
            {trail}
          </p>
        ) : null}
        {speakFailed ? (
          <p className="mt-1 text-[11px] leading-snug font-bold text-muted-foreground">
            Máy không phát được âm thanh
          </p>
        ) : speakHint !== null ? (
          <p className="mt-1 text-[11px] leading-snug font-bold text-muted-foreground">
            {speakHint}
          </p>
        ) : null}

        <form
          className="mt-3 flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <Input
            aria-label="Từ hoặc cụm cần tra"
            autoComplete="off"
            className="min-h-11 min-w-0 flex-1 border-2 border-foreground text-base font-bold"
            onChange={(event) => {
              setDraft(event.target.value);
              setBtwHint(false);
            }}
            onFocus={(event) =>
              event.currentTarget.scrollIntoView({ block: 'nearest' })
            }
            placeholder="Nhập từ hoặc cụm tiếng Anh…"
            ref={inputRef}
            spellCheck={false}
            value={draft}
          />
          {readyText !== null ? (
            <Button
              aria-busy={speakLoading}
              aria-label={`Nghe phát âm ${readyText}`}
              className="min-h-11 min-w-11 shrink-0"
              disabled={speakLoading}
              onClick={() => speak(readyText)}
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
          ) : null}
          <Button className="min-h-11 shrink-0 px-3 text-sm" type="submit">
            Tra
          </Button>
        </form>

        {btwHint ? (
          <p
            className="mt-2 text-xs leading-snug font-bold text-muted-foreground"
            role="status"
          >
            Chưa mở được /btw ở đây — kiểm tra Cài đặt → AI (bật “Bật /btw
            hỏi AI”, key và model).
          </p>
        ) : null}

        <div className="mt-3">
          {state.status === 'idle' ? (
            <p className="text-sm leading-snug font-bold text-muted-foreground" role="status">
              Chọn một từ trong transcript hoặc nhập tay rồi bấm Tra.
            </p>
          ) : state.status === 'loading' ? (
            <p
              aria-busy="true"
              className="flex items-center gap-2 text-sm leading-snug font-bold text-muted-foreground"
              role="status"
            >
              <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin" />
              Đang tra “{state.text}”…
            </p>
          ) : state.status === 'error' ? (
            <div className="flex flex-col items-start gap-2">
              <p className="text-sm leading-snug font-bold" role="alert">
                {lookupErrorCopy(state.error)}
              </p>
              {lookupErrorRetryable(state.error) ? (
                <Button
                  className="min-h-11 px-3 text-sm"
                  onClick={() => runLookup(state.text)}
                  type="button"
                  variant="outline"
                >
                  <RefreshCw aria-hidden="true" className="size-4" />
                  Thử lại
                </Button>
              ) : null}
            </div>
          ) : (
            <LookupResultBody
              glossPending={glossPending}
              onWordTap={openNestedLookup}
              result={state.result}
              translateSentence={lookup}
            />
          )}
        </div>


      </div>
    </div>
  );
}

const LOOKUP_WORD_TOKEN =
  /^[\p{L}][\p{L}\p{N}'’-]*(?:-[\p{L}][\p{L}\p{N}'’-]*)?$/u;

/**
 * Definition/example text with every English word tappable for a
 * nested lookup (tra trên tra từ): words render as dotted-underline
 * buttons, everything else (spaces, punctuation) stays plain text.
 */
function LookupWords({
  onWordTap,
  text,
}: {
  onWordTap: (word: string) => void;
  text: string;
}) {
  const parts = text.split(
    /([\p{L}][\p{L}\p{N}'’-]*(?:-[\p{L}][\p{L}\p{N}'’-]*)?)/u,
  );
  return (
    <>
      {parts.map((part, index) =>
        part.length === 0 ? null : LOOKUP_WORD_TOKEN.test(part) ? (
          <button
            aria-label={`Tra tiếp từ ${part}`}
            className="underline decoration-dotted underline-offset-2"
            key={index}
            onClick={() => onWordTap(part)}
            type="button"
          >
            {part}
          </button>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

type ExampleTranslationState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; translation: string; shown: boolean }
  | { status: 'error'; message: string };

/**
 * Per-example "Dịch sang tiếng Việt" toggle (owner 2026-12-13, both
 * platforms): translates the example sentence through the sheet's own
 * lookup/gloss route on demand and shows the Vietnamese translation
 * right under the sentence. Nothing is persisted; repeat presses use
 * the lookup session cache.
 */
function ExampleTranslation({
  example,
  translateSentence,
}: {
  example: string;
  translateSentence: (text: string) => Promise<LookupResult>;
}) {
  const [state, setState] = useState<ExampleTranslationState>({
    status: 'idle',
  });
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const toggle = () => {
    if (state.status === 'loading') {
      return;
    }
    if (state.status === 'ready') {
      setState({ ...state, shown: !state.shown });
      return;
    }
    setState({ status: 'loading' });
    void (async () => {
      try {
        const result = await translateSentence(example);
        if (!mountedRef.current) {
          return;
        }
        if (result.translation !== null) {
          setState({
            status: 'ready',
            translation: result.translation,
            shown: true,
          });
        } else {
          setState({
            status: 'error',
            message:
              result.glossHint !== null
                ? lookupGlossHintCopy(result.glossHint)
                : 'Chưa dịch được câu này.',
          });
        }
      } catch (error) {
        if (!mountedRef.current) {
          return;
        }
        setState({
          status: 'error',
          message:
            error instanceof LookupError
              ? lookupErrorCopy(error.code)
              : 'Chưa dịch được câu này.',
        });
      }
    })();
  };

  const label =
    state.status === 'loading'
      ? 'Đang dịch…'
      : state.status === 'ready' && state.shown
        ? 'Ẩn bản dịch'
        : state.status === 'ready'
          ? 'Hiện bản dịch'
          : 'Dịch sang tiếng Việt';

  return (
    <span className="mt-0.5 flex flex-col items-start gap-1">
      <Button
        className="h-8 px-2 text-xs"
        disabled={state.status === 'loading'}
        onClick={toggle}
        size="xs"
        type="button"
        variant="outline"
      >
        {state.status === 'loading' ? (
          <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
        ) : (
          <Languages aria-hidden="true" className="size-3.5" />
        )}
        {label}
      </Button>
      {state.status === 'ready' && state.shown ? (
        <span className="text-sm leading-relaxed font-bold" lang="vi">
          {state.translation}
        </span>
      ) : null}
      {state.status === 'error' ? (
        <span className="text-xs leading-snug font-bold text-muted-foreground">
          {state.message}
        </span>
      ) : null}
    </span>
  );
}

function LookupResultBody({
  glossPending = false,
  onWordTap,
  result,
  translateSentence,
}: {
  /** Dictionary partial: no-gloss copy would be a false definitive. */
  glossPending?: boolean;
  onWordTap: (word: string) => void;
  result: LookupResult;
  translateSentence: (text: string) => Promise<LookupResult>;
}) {
  const single = isSingleWord(result.text);
  return (
    <div className="flex flex-col gap-2">
      {result.translation ? (
        <p
          className="border-2 border-foreground bg-accent px-2 py-1.5 text-sm leading-snug font-black"
          lang="vi"
        >
          {result.translation}
        </p>
      ) : null}

      {result.phonetic ? (
        <span className="font-mono text-xs font-bold text-muted-foreground">
          {result.phonetic}
        </span>
      ) : null}

      {result.definitions.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {result.definitions.map((definition, index) => (
            <li
              className="flex flex-col gap-0.5 text-sm leading-snug"
              key={`${definition.partOfSpeech}-${index}`}
            >
              <span className="text-[11px] font-black tracking-[0.1em] text-muted-foreground uppercase">
                {definition.partOfSpeech}
              </span>
              <span className="text-base leading-relaxed font-bold">
                <LookupWords onWordTap={onWordTap} text={definition.definition} />
              </span>
              {definition.example ? (
                <>
                  <span className="text-sm leading-relaxed text-muted-foreground italic">
                    “
                    <LookupWords
                      onWordTap={onWordTap}
                      text={definition.example}
                    />
                    ”
                  </span>
                  <ExampleTranslation
                    example={definition.example}
                    key={definition.example}
                    translateSentence={translateSentence}
                  />
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {!result.translation && !glossPending && result.definitions.length === 0 && single ? (
        <p className="text-[11px] leading-snug font-bold text-muted-foreground">
          Không tìm thấy trong từ điển. {lookupGlossHintCopy(result.glossHint)}
        </p>
      ) : !result.translation && !glossPending ? (
        <p className="text-[11px] leading-snug font-bold text-muted-foreground">
          {lookupGlossHintCopy(result.glossHint)}
        </p>
      ) : null}

      <p className="text-[11px] font-bold text-muted-foreground">
        {single ? 'Tra từ · dictionaryapi.dev' : 'Tra cụm'}
        {' · nghĩa VI: '}
        {glossPending
          ? 'đang tra…'
          : lookupGlossSourceLabel(result.glossSource)}{' '}
        · phát âm theo Cài đặt AI
      </p>
    </div>
  );
}
