import type { ReactNode } from 'react';
import { toast } from 'sonner';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { BtwDialog } from '@/features/ai/components/BtwDialog';
import { DictationGameBossPage } from '@/features/dictation-game/components/DictationGameBossPage';
import { JourneyDrawer } from '@/features/dictation-game/components/JourneyDrawer';
import { ScriptureLibrary } from '@/features/dictation-game/components/ScriptureLibrary';
import { dictationGamePrestigeStartedLine } from '@/features/dictation-game/copy';
import { dictationGamePrestigeView } from '@/features/dictation-game/journey';
import { LookupStack } from '@/features/lookup/components/LookupStack';
import { SentenceExplainCard } from '@/features/lookup/components/SentenceExplainCard';
import { QuizDialog } from '@/features/quiz/components/QuizDialog';
import { SettingsDialog } from '@/features/settings/components/SettingsDialog';
import { quizContextSentences } from '@/lib/quiz';

import type { PanelController } from '../use-panel-controller';

type PanelDialogsProps = {
  panel: PanelController;
  manualPanel: ReactNode;
};

export function PanelDialogs({ panel, manualPanel }: PanelDialogsProps) {
  const {
    aiConfig,
    autoScrollPreference,
    btw,
    clearAiCache,
    closeSentenceExplain,
    controlsDisabled,
    explainSentence,
    dictationGame,
    dictationGameLibrary,
    dictationGamePreference,
    dictationIgnoreEdgeExtrasPreference,
    journeyOpen,
    lookup,
    lookupFromSentenceExplain,
    lookupPreference,
    manualOpen,
    modeCapabilities,
    quizOpen,
    setQuizOpen,
    watchSegmentId,
    pageSubtitlePreference,
    pageSubtitleStylePreference,
    externalSubtitlePreference,
    resolvedTheme,
    scriptureLibraryOpen,
    setJourneyOpen,
    setManualOpen,
    changeScriptureLibraryOpen,
    libraryCardsOf,
    openScriptureCards,
    backFromCards,
    backToPracticeFromLibrary,
    sentenceExplain,
    setSettingsOpen,
    setStyle,
    setTheme,
    settingsOpen,
    speaking,
    theme,
    themeStyle,
    transcriptStylePreference,
    translation,
    translationPreference,
    openScriptureLibrary,
  } = panel;

  const prestige =
    dictationGame.enabled && dictationGame.profile !== null
      ? dictationGamePrestigeView(dictationGame.profile)
      : null;

  return (
    <>
      <LookupStack
        cards={lookup.cards}
        onClose={lookup.close}
        onOpen={lookup.open}
        onRetry={lookup.retry}
        onSubmitQuery={lookup.replaceQuery}
      />

      {sentenceExplain !== null ? (
        <SentenceExplainCard
          anchor={sentenceExplain.anchor}
          depth={lookup.cards.length}
          onClose={closeSentenceExplain}
          onExplain={explainSentence}
          onLookup={lookupFromSentenceExplain}
          sentence={sentenceExplain.sentence}
        />
      ) : null}

      <DictationGameBossPage
        onClose={dictationGame.dismissScripture}
        onPrestige={() => {
          if (prestige?.eligible && dictationGame.prestige()) {
            toast.success(dictationGamePrestigeStartedLine(prestige));
          }
        }}
        prestige={prestige}
        checked={
          modeCapabilities.dictation
            ? panel.dictation.entry?.status === 'checked'
            : modeCapabilities.drill && panel.checkResult !== null
        }
        sentence={panel.sentenceName}
        recording={panel.recorder.active}
        reward={dictationGame.reward}
        shownReward={panel.sentenceReward}
        saveStatus={dictationGame.saveStatus}
        scriptureId={dictationGame.enabled ? dictationGame.scripture : null}
        scriptures={dictationGame.profile?.journey.scriptures ?? []}
      />

      <SettingsDialog
        autoScroll={autoScrollPreference.enabled}
        btw={btw}
        dictationGame={dictationGamePreference.enabled}
        dictationGameLibrary={dictationGameLibrary}
        dictationIgnoreEdgeExtras={
          dictationIgnoreEdgeExtrasPreference.ignoreEdgeExtras
        }
        externalSubtitle={externalSubtitlePreference.enabled}
        lookup={lookupPreference}
        onAutoScrollChange={autoScrollPreference.setEnabled}
        onClearAiCache={clearAiCache}
        onDictationGameChange={dictationGamePreference.setEnabled}
        onDictationIgnoreEdgeExtrasChange={
          dictationIgnoreEdgeExtrasPreference.setIgnoreEdgeExtras
        }
        onExternalSubtitleChange={externalSubtitlePreference.setEnabled}
        onOpenChange={setSettingsOpen}
        openAtLesson={panel.settingsTarget === 'lesson'}
        onPageSubtitleChange={pageSubtitlePreference.setEnabled}
        onPageSubtitleInVideoChange={pageSubtitlePreference.setInVideo}
        onPageSubtitleStyleChange={pageSubtitleStylePreference.setStyle}
        onThemeChange={setTheme}
        onThemeStyleChange={setStyle}
        open={settingsOpen}
        pageSubtitle={pageSubtitlePreference.enabled}
        pageSubtitleInVideo={pageSubtitlePreference.inVideo}
        pageSubtitleStyle={pageSubtitleStylePreference.style}
        resolvedTheme={resolvedTheme}
        onTranscriptStyleChange={transcriptStylePreference.setStyle}
        transcriptStyle={transcriptStylePreference.style}
        speaking={speaking}
        theme={theme}
        themeStyle={themeStyle}
        translation={{
          action: translation.action,
          download: translation.download,
          enabled: translationPreference.enabled,
          hint: translation.hint,
          label: translation.label,
          preferVietnameseCaptions:
            translationPreference.preferVietnameseCaptions,
          preferAiOverOnDevice:
            translationPreference.preferAiOverOnDevice,
          progress: translation.progress,
          retry: translation.retry,
          setEnabled: translationPreference.setEnabled,
          setPreferVietnameseCaptions:
            translationPreference.setPreferVietnameseCaptions,
          setPreferAiOverOnDevice:
            translationPreference.setPreferAiOverOnDevice,
          setSource: translationPreference.setSource,
          source: translationPreference.source,
          status: translation.status,
        }}
      />

      <JourneyDrawer
        focusCards={backFromCards}
        onOpenCards={openScriptureCards}
        onOpenChange={setJourneyOpen}
        onOpenLibrary={openScriptureLibrary}
        onPrestige={dictationGame.prestige}
        onReset={dictationGame.resetGame}
        open={journeyOpen}
        play={dictationGame.play}
        profile={dictationGame.enabled ? dictationGame.profile : null}
      />

      <ScriptureLibrary
        cardsOf={libraryCardsOf}
        onBackToPractice={backToPracticeFromLibrary}
        onOpenChange={changeScriptureLibraryOpen}
        open={scriptureLibraryOpen}
      />

      <BtwDialog
        canRiff={btw.canRiff}
        canVideo={btw.canVideo}
        conversation={btw.conversation}
        onContextChange={btw.setContext}
        onDraftChange={btw.setDraft}
        onNewChat={btw.newChat}
        onOpenChange={btw.setOpen}
        onSend={btw.send}
        onStop={btw.stop}
        open={btw.open}
        practice={btw.practice}
        providerLabel={aiConfig.providerLabel}
        voice={panel.btwVoice}
      />

      <QuizDialog
        disabled={controlsDisabled}
        key={`${panel.presentVideoId ?? ''}:${panel.mode}`}
        onAsk={panel.askQuiz}
        onOpenChange={setQuizOpen}
        open={quizOpen}
        sentences={quizContextSentences(
          panel.view.segments ?? [],
          watchSegmentId ?? panel.view.activeSegmentId,
        )}
      />

      {modeCapabilities.drill ? (
        <Dialog onOpenChange={setManualOpen} open={manualOpen}>
          <DialogContent className="max-h-[85dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="comic-title text-2xl">Đặt A/B thủ công</DialogTitle>
              <DialogDescription className="text-sm">
                Tua video trên YouTube tới chỗ muốn luyện, rồi đặt A và B. Panel chỉ đọc
                thời điểm hiện tại của video, không tự tua.
              </DialogDescription>
            </DialogHeader>
            {manualPanel}
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
