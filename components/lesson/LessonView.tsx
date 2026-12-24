/**
 * The Mẫu câu tab (#261), the same in both apps. Presentational: the lesson
 * runner's state comes in, every tap goes out. Only the copying happens here.
 */
import { Copy, MessageSquareQuote, Plus, RefreshCw, Settings2, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { copyText } from '@/components/copy-text';
import { EmptyStateCard } from '@/components/EmptyStateCard';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { LessonSaid } from '@/lib/lesson';
import type { LessonRunner, LessonState } from '@/lib/lesson-runner';
import { cn } from '@/lib/utils';

import { lessonFailureCopy } from './copy';
import {
  capitalised,
  GrammarCard,
  PhraseCard,
  type LessonSize,
} from './LessonCards';
import { LessonFailureNote, LessonLoading, lessonButton } from './LessonStates';
import {
  AFTER_REMOVAL,
  useLessonFocus,
  type LessonAction,
} from './use-lesson-focus';

export type { LessonSize };

export type LessonViewProps = {
  state: LessonState;
  /** Whether lessons can be asked for, and of whom; null while checked. */
  setup: { configured: boolean; providerLabel: string } | null;
  /** False without sentences: nothing can be asked. */
  captions: boolean;
  /** The captions did not load, which is not a video without any. */
  captionsFailed?: boolean;
  /** The `onPlay` key whose sentence is playing. */
  playingKey: string | null;
  /** No video to play, or an ad owns it. */
  playDisabled: boolean;
  /** The lesson runner itself. */
  actions: Pick<LessonRunner, 'create' | 'more' | 'stop' | 'remove' | 'retry'>;
  /** To the Mẫu câu group of the settings. */
  onOpenSettings: () => void;
  /** The prompt for another AI, built at the tap. */
  copyPrompt: () => string;
  /** Play the sentence, or stop it when `key` is the playing one. */
  onPlay: (key: string, item: LessonSaid) => void;
  onPractise: (item: LessonSaid) => void;
  /**
   * Lets the system back gesture close the removal question; returns the
   * release.
   */
  holdBack?: (close: () => void) => () => void;
  size?: LessonSize;
};

const COPIED_MS = 2000;
const HEADING = 'comic-title text-xl leading-none';
const NOTE = 'text-center text-[11px] leading-snug font-bold text-muted-foreground';

export function LessonView({
  state,
  setup,
  captions,
  captionsFailed = false,
  playingKey,
  playDisabled,
  actions,
  onOpenSettings,
  copyPrompt,
  onPlay,
  onPractise,
  holdBack,
  size = 'compact',
}: LessonViewProps) {
  const { lesson, status, error, added, restoring } = state;
  const loading = status === 'loading';
  const [copied, setCopied] = useState<{ key: string; ok: boolean } | null>(
    null,
  );
  const [confirming, setConfirming] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const { press, removed } = useLessonFocus(state, host);
  const ask = (action: LessonAction, run: () => void) => () => {
    press(action);
    run();
  };

  useEffect(() => {
    if (copied === null) return;
    const timer = window.setTimeout(() => setCopied(null), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(
    () => (confirming ? holdBack?.(() => setConfirming(false)) : undefined),
    [confirming, holdBack],
  );

  useEffect(() => {
    if (added === null || added.phrases + added.grammar === 0) return;
    host.current
      ?.querySelector('[data-lesson-new]')
      ?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [added]);

  const copy = (key: string, text: string, near: HTMLElement) => {
    void copyText(text, near).then((ok) => setCopied({ key, ok }));
  };

  const provider = setup?.providerLabel ?? 'AI';
  const unconfigured = setup !== null && !setup.configured;
  const failure = error === null ? null : lessonFailureCopy(error, provider);
  const nothingNew = added !== null && added.phrases + added.grammar === 0;
  const exhausted =
    lesson !== null && captions && !restoring && !loading && !state.canAddMore;
  const note = exhausted
    ? 'Đã lấy hết câu hay trong video này'
    : nothingNew
      ? 'Phần này hết câu mới'
      : null;
  const unsaved =
    state.unsaved && lesson !== null
      ? 'Chưa lưu được bài vào máy. Bài vẫn hiện cho tới khi đổi video.'
      : null;

  const announcement = [
    removed ? 'Đã xoá bài học' : null,
    loading ? 'Đang soạn bài' : null,
    failure?.message,
    note,
    added && !nothingNew
      ? `Đã thêm ${added.phrases} câu, ${added.grammar} mẫu ngữ pháp`
      : null,
    lesson && !loading && !failure && !added
      ? `Bài học có ${lesson.phrases.length} câu giao tiếp, ${lesson.grammar.length} mẫu ngữ pháp`
      : null,
    unsaved,
    copied ? (copied.ok ? 'Đã chép' : 'Không chép được') : null,
  ]
    .filter(Boolean)
    .join('. ');

  const promptButton = (
    <Button
      className={lessonButton(size)}
      data-lesson-focus="prompt"
      onClick={(event) => copy('prompt', copyPrompt(), event.currentTarget)}
      type="button"
      variant="outline"
    >
      <Copy aria-hidden="true" />
      {copied?.key === 'prompt'
        ? copied.ok
          ? 'Đã chép prompt'
          : 'Không chép được'
        : 'Chép prompt cho AI khác'}
    </Button>
  );
  const setupButton = (
    <Button
      className={lessonButton(size)}
      data-lesson-focus="setup"
      onClick={onOpenSettings}
      type="button"
    >
      <Settings2 aria-hidden="true" />
      Cài AI cho Mẫu câu
    </Button>
  );
  const failureNote = failure ? (
    <LessonFailureNote
      message={failure.message}
      onOpenSettings={failure.settings ? onOpenSettings : undefined}
      onRetry={actions.retry}
      size={size}
    />
  ) : null;
  const sends = (action: string) =>
    `${action} gửi tiêu đề, kênh và một phần phụ đề của video tới ${provider}.`;

  const body = () => {
    if (lesson === null) {
      if (restoring) {
        return (
          <div aria-busy="true" className="flex flex-col gap-2">
            <Skeleton className="h-24 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
        );
      }
      if (loading) {
        return <LessonLoading onStop={actions.stop} size={size} />;
      }
      if (failure) {
        return (
          <>
            {failureNote}
            {promptButton}
          </>
        );
      }
      return (
        <EmptyStateCard
          description={
            captions
              ? 'Rút câu giao tiếp và ngữ pháp có thật trong video, rồi nghe lại và nói theo.'
              : `${
                  captionsFailed
                    ? 'Chưa tải được phụ đề nên chưa tạo được bài.'
                    : 'Video này không có phụ đề nên không tạo được bài.'
                } Bạn vẫn chép được prompt để hỏi AI khác.`
          }
          icon={MessageSquareQuote}
          title="Mẫu câu"
        >
          <div className="mt-3 flex flex-col gap-2">
            {!captions ? null : unconfigured ? (
              setupButton
            ) : (
              <Button
                className={lessonButton(size)}
                data-lesson-focus="create"
                disabled={setup === null}
                onClick={ask('create', actions.create)}
                type="button"
              >
                <Sparkles aria-hidden="true" />
                Tạo bài học
              </Button>
            )}
            {promptButton}
            {captions ? (
              <p className={NOTE}>
                {unconfigured ? 'Chưa cài AI cho Mẫu câu.' : sends('Tạo bài học')}{' '}
                Chép prompt không gửi gì.
              </p>
            ) : null}
          </div>
        </EmptyStateCard>
      );
    }

    const newFrom = (total: number, count: number | undefined) =>
      total - (count ?? 0);
    const newPhrase = newFrom(lesson.phrases.length, added?.phrases);
    const newPoint = newFrom(lesson.grammar.length, added?.grammar);
    const canAsk = captions && !unconfigured;

    return (
      <>
        <h2 className={HEADING} data-lesson-focus="heading" tabIndex={-1}>
          Câu giao tiếp · {lesson.phrases.length}
        </h2>
        {lesson.phrases.map((phrase, index) => {
          const key = `phrase:${phrase.en}`;
          return (
            <PhraseCard
              copied={copied?.key === key && copied.ok}
              isNew={index >= newPhrase}
              key={key}
              onCopy={(near) => copy(key, capitalised(phrase.en), near)}
              onPlay={() => onPlay(key, phrase)}
              onPractise={captions ? () => onPractise(phrase) : undefined}
              phrase={phrase}
              playDisabled={playDisabled}
              playing={playingKey === key}
              size={size}
            />
          );
        })}
        {lesson.grammar.length > 0 ? (
          <h2 className={cn(HEADING, 'mt-1')}>
            Ngữ pháp · {lesson.grammar.length}
          </h2>
        ) : null}
        {lesson.grammar.map((grammar, index) => {
          const key = `grammar:${grammar.pattern}`;
          return (
            <GrammarCard
              grammar={grammar}
              isNew={index >= newPoint}
              key={key}
              onPlay={() => onPlay(key, grammar)}
              playDisabled={playDisabled}
              playing={playingKey === key}
              size={size}
            />
          );
        })}

        <div className="mt-1 flex flex-col gap-2">
          {failureNote}
          {note ? <p className={NOTE}>{note}</p> : null}
          {unsaved ? <p className={cn(NOTE, 'text-destructive')}>{unsaved}</p> : null}
          {loading ? (
            <LessonLoading onStop={actions.stop} size={size} />
          ) : unconfigured && captions ? (
            setupButton
          ) : canAsk && state.canAddMore ? (
            <Button
              className={lessonButton(size)}
              data-lesson-focus="more"
              disabled={setup === null || restoring}
              onClick={ask('more', actions.more)}
              type="button"
            >
              <Plus aria-hidden="true" />
              Thêm câu
            </Button>
          ) : null}
          {promptButton}
          {canAsk ? (
            <p className={NOTE}>
              {sends(state.canAddMore ? 'Thêm câu và Tạo lại' : 'Tạo lại')}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-center gap-x-2">
            {canAsk && !loading ? (
              <Button
                className={cn(
                  'font-black text-muted-foreground',
                  size === 'touch' && 'h-auto min-h-11',
                )}
                data-lesson-focus="redo"
                disabled={setup === null || restoring}
                onClick={ask('redo', actions.create)}
                size="xs"
                type="button"
                variant="ghost"
              >
                <RefreshCw aria-hidden="true" />
                Tạo lại
              </Button>
            ) : null}
            <Button
              className={cn(
                'font-black text-muted-foreground',
                size === 'touch' && 'h-auto min-h-11',
              )}
              data-lesson-focus="remove"
              disabled={restoring}
              onClick={() => setConfirming(true)}
              size="xs"
              type="button"
              variant="ghost"
            >
              <Trash2 aria-hidden="true" />
              Xoá bài học
            </Button>
          </div>
          <p className={NOTE}>Soạn bằng {lesson.model}</p>
        </div>
      </>
    );
  };

  return (
    <div className="flex flex-col gap-2" data-lookup-scope="" ref={host}>
      <p className="sr-only" role="status">
        {announcement}
      </p>
      {body()}
      <AlertDialog onOpenChange={setConfirming} open={confirming}>
        <AlertDialogContent
          // Gone by now with the lesson: what took its place gets the focus.
          finalFocus={() =>
            (state.lesson === null
              ? host.current?.querySelector<HTMLElement>(AFTER_REMOVAL.join())
              : null) ?? true
          }
          size="sm"
        >
          <AlertDialogHeader>
            <AlertDialogTitle className="font-black">
              Xoá bài học này?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Câu và ngữ pháp đã soạn cho video này sẽ mất.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(size === 'touch' && 'h-11')}>
              Huỷ
            </AlertDialogCancel>
            <AlertDialogAction
              className={cn(size === 'touch' && 'h-11')}
              onClick={ask('remove', actions.remove)}
              variant="destructive"
            >
              Xoá
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
