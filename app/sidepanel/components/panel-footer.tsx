import { ListChecks } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { quizContextSentences } from '@/lib/quiz';
import { GuidedDrillCard } from '@/features/drill/components/GuidedDrillCard';
import { DictationCard } from '@/features/dictation/components/DictationCard';
import { DictationGameHud } from '@/features/dictation-game/components/DictationGameHud';
import { PracticeProgress } from '@/features/session/components/PracticeProgress';
import { headerProgress } from '@/features/session/header-progress';
import { isRecorderActive } from '@/lib/recorder';

import type { PanelController } from '../use-panel-controller';

type PanelFooterProps = {
  panel: PanelController;
};

/** The pinned practice area: it gives way before the header does, and only
 *  scrolls itself when even its cards' own scrollers are at their limit. */
const PINNED =
  'flex min-h-0 flex-col gap-1.5 overflow-y-auto border-t-2 border-foreground bg-card px-3 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]';

export function PanelFooter({ panel }: PanelFooterProps) {
  const {
    activeSegment,
    activeTake,
    canRecord,
    checkGate,
    checkResult,
    controlsDisabled,
    dictation,
    dictationGame,
    sentenceReward,
    disabledReason,
    handleCheck,
    handleNext,
    handleOpenManual,
    handlePlay,
    handlePlayTake,
    handlePrevious,
    handleRecord,
    handleRetry,
    handleDictationRetry,
    handleSkip,
    inPageFrame,
    liveTranscript,
    manualDisabled,
    modeCapabilities,
    nextRiffId,
    onRecordInSidePanel,
    openScriptureLibrary,
    practiced,
    previousRiffId,
    range,
    recorder,
    riffCount,
    session,
    setJourneyOpen,
    setQuizOpen,
    takePlayback,
    translation,
    view,
    watchSegmentId,
  } = panel;
  const [typing, setTyping] = useState(false);
  // The empty state has the panel to itself; the session waits in memory.
  // Mẫu câu has no footer: no transport, hint or game.
  if (panel.away || modeCapabilities.phrases) {
    return null;
  }

  const progress = headerProgress({
    drill: modeCapabilities.drill,
    dictation: modeCapabilities.dictation,
    practiced,
    riffCount,
    attempted: dictation.summary.attempted,
    total: dictation.summary.total,
  });
  // One row while the learner types or a take records, so the card's field
  // and buttons stay on screen.
  const compact = modeCapabilities.dictation
    ? typing
    : isRecorderActive(recorder.stage);

  // The shared Tây Du Ký journey between Nghe chép and Luyện: one panel of
  // progress and fight above the card; the panel dialogs (scripture/Hành
  // trình) are already panel-level. Game off keeps the progress and the diff.
  const practicePanel =
    dictationGame.enabled &&
    dictationGame.profile !== null &&
    dictationGame.play !== null ? (
      <DictationGameHud
        armedSkill={dictationGame.armedSkill}
        compact={compact}
        onArm={dictationGame.arm}
        onOpenJourney={() => setJourneyOpen(true)}
        onOpenLibrary={openScriptureLibrary}
        play={dictationGame.play}
        profile={dictationGame.profile}
        progress={progress}
        reward={sentenceReward}
      />
    ) : !compact && progress !== null && progress.total > 0 ? (
      <div className="comic-panel flex shrink-0 rounded-lg border-2 border-foreground bg-card px-2 py-1">
        <PracticeProgress progress={progress} />
      </div>
    ) : null;

  // Nghe chép pins its input card at the bottom so the queue can scroll and
  // auto-centre the current sentence without dragging the card away.
  if (modeCapabilities.dictation) {
    const currentSegment = dictation.currentSegment;
    if (!currentSegment) {
      return null;
    }
    const translating =
      translation.status === 'checking' ||
      translation.status === 'downloading';
    return (
      <section aria-label="Nghe chép câu này" className={PINNED}>
        {practicePanel}
        <DictationCard
          canNext={dictation.canNext}
          canPrevious={dictation.canPrevious}
          currentIndex={dictation.currentIndex}
          disabled={controlsDisabled}
          draft={dictation.draft}
          endMs={currentSegment.endMs}
          entry={dictation.entry}
          onCheck={dictation.check}
          onDraftChange={dictation.updateDraft}
          onNext={dictation.next}
          onPlay={dictation.play}
          onPrevious={dictation.previous}
          onRateChange={dictation.setRate}
          onRetry={handleDictationRetry}
          onReveal={dictation.reveal}
          onSkip={dictation.skip}
          onStop={dictation.stop}
          onTypingChange={setTyping}
          playing={view.loopPhase === 'playing'}
          rate={dictation.rate}
          sentence={currentSegment.text}
          skipped={dictation.skipped}
          startMs={currentSegment.startMs}
          summaryShown={dictation.complete}
          total={dictation.total}
          translating={translating}
          translation={translation.translation}
          wordCount={dictation.wordCount}
        />
      </section>
    );
  }

  // Xem has no transport, recorder or rating footer — only a playback hint
  // and the Quiz button that opens its drawer/dialog.
  if (!modeCapabilities.drill) {
    const quizSentences = quizContextSentences(
      view.segments ?? [],
      watchSegmentId ?? view.activeSegmentId,
    );
    return (
      <div className="shrink-0 border-t-2 border-foreground bg-card px-3 py-2">
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 text-[11px] leading-snug font-bold text-muted-foreground">
            {view.paused
              ? 'Video đang tạm dừng — bấm Play trên YouTube, hoặc bấm một câu để tua và phát.'
              : 'Đang phát liên tục như YouTube — bấm một câu để tua tới đó.'}
          </p>
          {quizSentences.length > 0 ? (
            <Button
              aria-haspopup="dialog"
              className="gap-1"
              disabled={controlsDisabled}
              onClick={() => setQuizOpen(true)}
              size="sm"
              type="button"
              variant="outline"
            >
              <ListChecks aria-hidden="true" />
              Quiz
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  const activeIndex =
    view.segments?.findIndex(
      (segment) => segment.id === view.activeSegmentId,
    ) ?? -1;
  const segmentRange = range?.source === 'segment' ? range : null;

  return (
    <section aria-label="Luyện câu này" className={PINNED}>
      {practicePanel}
      <GuidedDrillCard
        activeIndex={activeIndex}
        canRecord={canRecord}
        checkGate={checkGate}
        checkResult={checkResult}
        controlsDisabled={controlsDisabled}
        disabledReason={disabledReason}
        inPageFrame={inPageFrame}
        live={liveTranscript}
        loopPhase={view.loopPhase}
        manualDisabled={manualDisabled}
        nextAvailable={nextRiffId !== null}
        previousAvailable={previousRiffId !== null}
        onCheck={handleCheck}
        onNext={handleNext}
        onOpenManual={handleOpenManual}
        onOpenMicSettings={recorder.openSettings}
        onRecordInSidePanel={onRecordInSidePanel}
        onPlay={handlePlay}
        onPlayRange={(startMs, endMs) => {
          if (
            controlsDisabled ||
            isRecorderActive(recorder.stage) ||
            takePlayback.running
          ) {
            return;
          }
          void session.playRangeOnce(startMs, endMs);
        }}
        onPlayTake={handlePlayTake}
        onPrevious={handlePrevious}
        onRateChange={session.setRate}
        onRecord={handleRecord}
        onRetry={handleRetry}
        onSkip={handleSkip}
        onStop={() => {
          takePlayback.cancel();
          void session.stopRiff();
        }}
        onStopRecord={recorder.stop}
        playback={{
          stage: takePlayback.stage,
          running: takePlayback.running,
          error: takePlayback.error,
        }}
        range={
          range
            ? {
                startMs: range.startMs,
                endMs: range.endMs,
                source: range.source,
              }
            : null
        }
        rate={view.rate}
        recorder={{
          stage: recorder.stage,
          elapsedMs: recorder.elapsedMs,
          autoStopMs: recorder.autoStopMs,
          error: recorder.error,
          micBlocked: recorder.micBlocked,
          audioWarning: recorder.audioWarning,
        }}
        sentenceText={segmentRange ? (activeSegment?.text ?? null) : null}
        sentenceTranslation={
          segmentRange ? (translation.translation ?? null) : null
        }
        take={activeTake}
        total={view.segments?.length ?? 0}
      />
    </section>
  );
}
