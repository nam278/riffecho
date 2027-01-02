import { Clapperboard, Eye, Radio } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';

import { EmptyState } from '@/components/EmptyState';
import { LessonView } from '@/components/lesson/LessonView';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ScrollArea } from '@/components/ui/scroll-area';
import { DictationEmptyState } from '@/features/dictation/components/DictationEmptyState';
import { DictationSummary } from '@/features/dictation/components/DictationSummary';
import { PanelLookupInput } from '@/features/lookup/components/PanelLookupInput';
import { QuizPanel } from '@/components/quiz/QuizPanel';
import { quizContextSentences } from '@/lib/quiz';
import { SegmentList } from '@/features/transcript/components/SegmentList';

import { useSquashed } from '../hooks/useSquashed';
import { captionLoadFailed } from '../rules';
import type { PanelController } from '../use-panel-controller';
import { LoadingRiffs } from './loading-riffs';

type PanelContentProps = {
  panel: PanelController;
  failureAlert: ReactNode;
  manualPanel: ReactNode;
};

export function PanelContent({
  panel,
  failureAlert,
  manualPanel,
}: PanelContentProps) {
  const {
    autoScrollPreference,
    btw,
    controlsDisabled,
    dictation,
    handleSegmentSelect,
    handleVisibleChange,
    lesson,
    lookup,
    lookupPreference,
    modeCapabilities,
    sentenceExplain,
    segmentTranslations,
    session,
    view,
    watchSegmentId,
  } = panel;

  // The pinned practice card can take the whole panel height.
  const [mainRef, squashed] = useSquashed();

  // Transcript rows holding an open lookup / explanation anchor stay mounted
  // while the list is windowed so the card keeps following the selected text
  // (Hard rule 13).
  const pinnedRowIds = useMemo(() => {
    const ids = new Set<string>();
    for (const card of lookup.cards) {
      if (card.anchor.rowId) ids.add(card.anchor.rowId);
    }
    if (sentenceExplain?.anchor.rowId) ids.add(sentenceExplain.anchor.rowId);
    return [...ids];
  }, [lookup.cards, sentenceExplain]);

  // Nghe chép hides the persistent lookup/`/btw` input for the whole mode.
  const showLookupInput =
    !modeCapabilities.dictation &&
    (lookupPreference.enabled || btw.enabled);

  const content = (() => {
    if (view.status === 'no-youtube-tab') {
      return <EmptyState kind="no-youtube-tab" onRetry={session.refresh} />;
    }
    if (view.status === 'content-unavailable') {
      return <EmptyState kind="content-unavailable" onRetry={session.refresh} />;
    }
    if (view.status === 'no-video') {
      return <EmptyState kind="no-video" onRetry={session.refresh} />;
    }
    if (view.status === 'live-unsupported' || view.isLive) {
      return (
        <Alert
          className="comic-panel border-2 border-foreground bg-destructive/10"
          variant="destructive"
        >
          <Radio aria-hidden="true" />
          <AlertTitle className="text-sm font-black">Video live chưa hỗ trợ</AlertTitle>
          <AlertDescription className="text-sm">
            Loop cần video có thể tua. Mở một video đã phát xong hoặc bản ghi để luyện.
          </AlertDescription>
        </Alert>
      );
    }
    if (view.status === 'error') {
      return (
        <EmptyState
          detail={
            view.routeError ? `Chi tiết kỹ thuật: ${view.routeError}` : null
          }
          kind="error"
          onRetry={session.refresh}
        />
      );
    }
    if (view.status === 'loading' || view.transcriptLoading) {
      return <LoadingRiffs />;
    }
    if (modeCapabilities.phrases) {
      return (
        <LessonView
          actions={lesson.actions}
          captions={lesson.captions}
          captionsFailed={captionLoadFailed(view.failure)}
          copyPrompt={lesson.copyPrompt}
          onOpenSettings={panel.openLessonSettings}
          onPlay={lesson.togglePlay}
          onPractise={lesson.practise}
          playDisabled={lesson.playDisabled}
          playingKey={lesson.playingKey}
          setup={lesson.setup}
          state={lesson.state}
        />
      );
    }
    if (view.status === 'manual') {
      if (modeCapabilities.dictation) {
        return (
          <DictationEmptyState
            onSwitchToPractice={() => panel.handleModeChange('practice')}
          />
        );
      }
      if (!modeCapabilities.drill) {
        return (
          <Alert className="comic-panel border-2 border-foreground bg-secondary/50">
            <Eye aria-hidden="true" />
            <AlertTitle className="text-sm font-black">
              Xem cần phụ đề
            </AlertTitle>
            <AlertDescription className="text-sm">
              Video này không có transcript để highlight câu. Chuyển sang Luyện
              để luyện bằng A/B thủ công.
            </AlertDescription>
          </Alert>
        );
      }
      return (
        <>
          {failureAlert}
          <div id="manual-ab-inline">{manualPanel}</div>
        </>
      );
    }

    if (modeCapabilities.dictation) {
      return (
        <>
          {failureAlert}
          {view.segments && view.segments.length > 0 ? (
            <SegmentList
              activeId={dictation.session?.currentSegmentId ?? null}
              autoScroll
              checkedIds={dictation.checkedIds}
              concealed
              onSelect={handleSegmentSelect}
              playingId={dictation.session?.currentSegmentId ?? null}
              progress={view.progress}
              revealedIds={dictation.revealedIds}
              segments={view.segments}
              skippedIds={dictation.skippedIds}
            />
          ) : (
            <LoadingRiffs />
          )}
          {dictation.complete ? (
            <DictationSummary
              disabled={controlsDisabled}
              onRestart={dictation.restart}
              summary={dictation.summary}
            />
          ) : null}
        </>
      );
    }

    return (
      <>
        {failureAlert}
        {view.segments && view.segments.length > 0 ? (
          <SegmentList
            activeId={view.activeSegmentId}
            transcriptStyle={panel.transcriptStylePreference.style}
            autoScroll={
              modeCapabilities.continuousPlayback &&
              autoScrollPreference.enabled &&
              lookup.cards.length === 0 &&
              sentenceExplain === null
            }
            onSelect={handleSegmentSelect}
            onVisibleChange={handleVisibleChange}
            pending={segmentTranslations.pending}
            pinnedIds={pinnedRowIds}
            playingId={
              modeCapabilities.continuousPlayback ? watchSegmentId : null
            }
            progress={view.progress}
            segments={view.segments}
            translations={segmentTranslations.translations}
          />
        ) : (
          <LoadingRiffs />
        )}
      </>
    );
  })();

  return (
    <main
      className="flex min-h-0 flex-1 flex-col overflow-hidden data-recap:min-h-28"
      // The recap is in here: the pinned card gives it room by scrolling its
      // own answer.
      data-recap={
        modeCapabilities.dictation && dictation.complete ? '' : undefined
      }
      ref={mainRef}
      {...(squashed ? { inert: '' } : {})}
    >
      {view.isAd ? (
        <div className="shrink-0 px-3 pt-2">
          <Alert className="comic-panel border-2 border-foreground bg-secondary/60">
            <Clapperboard aria-hidden="true" />
            <AlertTitle className="text-sm font-black">Đang quảng cáo</AlertTitle>
            <AlertDescription className="text-sm">
              {modeCapabilities.phrases
                ? 'Bài học vẫn mở. Nghe lại được sau quảng cáo.'
                : modeCapabilities.drill
                ? 'Tạm dừng luyện. Panel sẽ chạy lại sau quảng cáo.'
                : modeCapabilities.dictation
                  ? 'Video tiếp tục sau quảng cáo. Panel giữ nguyên câu đang nghe.'
                  : 'Video tiếp tục sau quảng cáo. Panel giữ nguyên câu đang xem.'}
            </AlertDescription>
          </Alert>
        </div>
      ) : null}

      {showLookupInput ? (
        <PanelLookupInput
          btwEnabled={btw.enabled}
          lookupEnabled={lookupPreference.enabled}
          onBtw={btw.openWith}
          onSubmit={lookup.submitRoot}
        />
      ) : null}

      <ScrollArea className="min-h-0 flex-1">
        <div className="flex min-h-full flex-col gap-3 px-3 py-3">{content}</div>
      </ScrollArea>

      {modeCapabilities.continuousPlayback &&
      view.segments &&
      view.segments.length > 0 ? (
        <div className="shrink-0 border-t-2 border-foreground bg-card px-3 py-1.5">
          <QuizPanel
            className="max-h-[45dvh] overflow-y-auto"
            disabled={controlsDisabled}
            key={panel.presentVideoId ?? view.videoId ?? ''}
            onAsk={panel.askQuiz}
            sentences={quizContextSentences(
              view.segments,
              watchSegmentId ?? view.activeSegmentId,
            )}
          />
        </div>
      ) : null}
    </main>
  );
}
