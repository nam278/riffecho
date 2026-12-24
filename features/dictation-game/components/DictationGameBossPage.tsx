/**
 * The side panel's page reveal (v1.32, issue #122; full screen since ticket
 * H2): the shared boss page, with the last page's status or Thỉnh Kinh card
 * and the save note. The page is stored before it opens, so closing it never
 * loses the reward.
 */

import { BattlePageDialog } from '@/components/game/BattleDialogs';
import { dictationGameBattlePage } from '@/components/game/battle-view';
import { useAfterStrike } from '@/components/game/use-beat';
import {
  dictationGameScripturePage,
  type DictationGameReward,
  type DictationGameSaveStatus,
  type DictationGameScriptureId,
} from '@/lib/dictation-game';
import {
  dictationGameFinalProgressLabel,
  dictationGameFinalStatusForPage,
  dictationGameFinalStatusLine,
} from '@/lib/dictation-game/library';

import { dictationGamePortraitKeyForEntityId } from '../art';
import { dictationGameScriptureSaveNote } from '../copy';
import type { DictationGamePrestigeView } from '../journey';
import { DictationGamePortrait } from './DictationGamePortrait';
import { PrestigeCard } from './PrestigeCard';

type DictationGameBossPageProps = {
  /** Page just unlocked by the engine; null keeps it closed. */
  scriptureId: DictationGameScriptureId | null;
  reward: DictationGameReward | null;
  /** The reward the battle panel is showing, with its strike. */
  shownReward: DictationGameReward | null;
  /** The sentence on screen shows its check. */
  checked: boolean;
  /** The name of the sentence on screen. */
  sentence: string;
  /** A take runs or is being asked for. */
  recording: boolean;
  /** Stored `journey.scriptures`, used for the final page's completeness. */
  scriptures: readonly string[];
  /** Best-effort persistence state of the latest counted check. */
  saveStatus: DictationGameSaveStatus;
  /** Thỉnh Kinh card at 81; null when the game profile is not loaded. */
  prestige: DictationGamePrestigeView | null;
  /** Start the new run from the final page; closes the page on success. */
  onPrestige: () => void;
  onClose: () => void;
};

export function DictationGameBossPage({
  scriptureId,
  reward,
  shownReward,
  checked,
  sentence,
  recording,
  scriptures,
  saveStatus,
  prestige,
  onPrestige,
  onClose,
}: DictationGameBossPageProps) {
  const shownId = useAfterStrike(scriptureId, {
    onScreen: shownReward?.scriptureId === scriptureId,
    checked,
    sentence,
    recording,
  });
  const page =
    shownId === null ? null : dictationGameBattlePage(shownId, reward);
  const scripture =
    shownId === null ? null : dictationGameScripturePage(shownId);
  const finalStatus =
    scripture === null
      ? null
      : dictationGameFinalStatusForPage(scripture, scriptures);
  const saveNote =
    saveStatus === 'error' ? dictationGameScriptureSaveNote(saveStatus) : null;

  return (
    <BattlePageDialog
      onClose={onClose}
      page={page}
      portrait={
        page?.bossId != null ? (
          <DictationGamePortrait
            portraitKey={dictationGamePortraitKeyForEntityId(page.bossId)}
          />
        ) : null
      }
    >
      {finalStatus !== null && prestige?.eligible ? (
        <div className="w-full text-left text-foreground">
          <PrestigeCard onPrestige={onPrestige} prestige={prestige} />
        </div>
      ) : finalStatus !== null ? (
        <div className="w-full rounded-md border-2 border-foreground/30 bg-card px-3 py-2 text-left text-card-foreground">
          <p className="text-[11px] font-black text-muted-foreground">
            {dictationGameFinalProgressLabel(finalStatus)}
          </p>
          <p className="mt-1 text-xs font-bold">
            {dictationGameFinalStatusLine(finalStatus)}
          </p>
        </div>
      ) : null}
      {saveNote !== null ? (
        <p className="w-full rounded-md border-2 border-foreground bg-card px-3 py-2 text-xs font-bold text-card-foreground">
          {saveNote}
        </p>
      ) : null}
    </BattlePageDialog>
  );
}
