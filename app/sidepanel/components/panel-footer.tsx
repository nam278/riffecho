import { GuidedDrillCard } from '@/features/drill/components/GuidedDrillCard';
import { DictationCard } from '@/features/dictation/components/DictationCard';
import { DictationGameHud } from '@/features/dictation-game/components/DictationGameHud';
import { dictationGameHud } from '@/features/dictation-game/rules';
import { dictationWordCount } from '@/lib/dictation';

import type { PanelController } from '../use-panel-controller';

type PanelFooterProps = {
  panel: PanelController;
};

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
    disabledReason,
    handleCheck,
    handleNext,
    handleOpenManual,
    handlePlay,
    handlePlayTake,
    handlePrevious,
    handleRecord,
    handleRetry,
    handleSkip,
    inPageFrame,
    liveTranscript,
    manualDisabled,
    modeCapabilities,
    nextRiffId,
    onRecordInSidePanel,
    openScriptureLibrary,
    previousRiffId,
    range,
    recorder,
    session,
    setJourneyOpen,
    takePlayback,
    translation,
    view,
  } = panel;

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
      <section
        aria-label="Nghe chép câu này"
        className="shrink-0 border-t-2 border-foreground bg-card/95 px-3 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))]"
      >
        {/* Tây Du Ký text HUD + battle stage (#120/#121). Fixed height:
            attacks and story banners never move the pinned input card. */}
        {dictationGame.enabled && dictationGame.profile !== null ? (
          <DictationGameHud
            hud={dictationGameHud(
              dictationGame.profile,
              dictation.exposed ? 0 : dictation.wordCount,
            )}
            onOpenJourney={() => setJourneyOpen(true)}
            onOpenLibrary={openScriptureLibrary}
            reward={dictationGame.reward}
          />
        ) : null}
        <div className="max-h-[60vh] overflow-y-auto overscroll-contain px-1 pb-1">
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
            onRetry={dictation.retry}
            onReveal={dictation.reveal}
            onSkip={dictation.skip}
            rate={dictation.rate}
            sentence={currentSegment.text}
            skipped={dictation.skipped}
            startMs={currentSegment.startMs}
            total={dictation.total}
            translating={translating}
            translation={translation.translation}
            wordCount={dictation.wordCount}
          />
        </div>
      </section>
    );
  }

  // Xem has no transport, recorder or rating footer — only a playback hint.
  if (!modeCapabilities.drill) {
    return (
      <div className="shrink-0 border-t-2 border-foreground bg-card px-3 py-2">
        <p className="text-[11px] leading-snug font-bold text-muted-foreground">
          {view.paused
            ? 'Video đang tạm dừng — bấm Play trên YouTube, hoặc bấm một câu để tua và phát.'
            : 'Đang phát liên tục như YouTube — bấm một câu để tua tới đó.'}
        </p>
      </div>
    );
  }

  const activeIndex =
    view.segments?.findIndex(
      (segment) => segment.id === view.activeSegmentId,
    ) ?? -1;
  const segmentRange = range?.source === 'segment' ? range : null;
  // Before Kiểm tra the HUD foe carries the target sentence's HP; after it the
  // reward line owns the finished battle (0 hides HP), like Nghe chép. A manual
  // A/B range has no target sentence.
  const hudWordCount =
    checkResult === null &&
    segmentRange !== null &&
    activeSegment !== null
      ? dictationWordCount(activeSegment.text)
      : 0;

  return (
    <section
      aria-label="Luyện câu này"
      className="shrink-0 border-t-2 border-foreground bg-card/95 px-3 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))]"
    >
      {/* The shared Tây Du Ký journey between Nghe chép and Luyện: the HUD
          sits above the card and the panel dialogs (scripture/Hành trình) are
          already panel-level. Game off keeps the diff, only the HUD hides. */}
      {dictationGame.enabled && dictationGame.profile !== null ? (
        <DictationGameHud
          hud={dictationGameHud(dictationGame.profile, hudWordCount)}
          onOpenJourney={() => setJourneyOpen(true)}
          onOpenLibrary={openScriptureLibrary}
          reward={dictationGame.reward}
        />
      ) : null}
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
        onPlayTake={handlePlayTake}
        onPrevious={handlePrevious}
        onRateChange={session.setRate}
        onRateCommit={session.commitRate}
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
