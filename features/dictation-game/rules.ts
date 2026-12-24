/**
 * What the side panel reads beside the battle panel (v1.32, issue #120; the
 * panel itself moved to `components/game` in ticket H2): the chapter header
 * and the foe whose arrival the story banners announce. Both follow the next
 * tribulation, the encounter the next check will start.
 */

import {
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_VOLUMES,
  chapterForTribulation,
  dictationGameVolumeForProfile,
  foeForTribulation,
  type DictationGameFoe,
  type DictationGameProfile,
  type DictationGameVolume,
} from '@/lib/dictation-game';

export type DictationGameHudModel = {
  /** Completed tribulations in the current run, 0–81. */
  tribulation: number;
  totalTribulations: number;
  /** Volume (quyển) of the run in progress; chapters and foes come from it. */
  volumeNumber: number;
  chapterNumber: number;
  chapterName: string;
  complete: boolean;
  /** The next encounter; null once the journey reached Linh Sơn. */
  foe: { id: string; kind: DictationGameFoe['kind'] } | null;
};

/** `volumes` is the shipped list; tests inject a longer one. */
export function dictationGameHud(
  profile: DictationGameProfile,
  volumes: readonly DictationGameVolume[] = DICTATION_GAME_VOLUMES,
): DictationGameHudModel {
  const tribulation = profile.journey.tribulation;
  const complete = tribulation >= DICTATION_GAME_JOURNEY_TRIBULATIONS;
  const next = complete
    ? DICTATION_GAME_JOURNEY_TRIBULATIONS
    : tribulation + 1;
  const volume = dictationGameVolumeForProfile(profile, volumes);
  const chapter = chapterForTribulation(next, volume);
  const foe = complete ? null : foeForTribulation(next, volume);

  return {
    tribulation,
    totalTribulations: DICTATION_GAME_JOURNEY_TRIBULATIONS,
    volumeNumber: volume.number,
    chapterNumber: chapter.number,
    chapterName: chapter.name,
    complete,
    foe: foe === null ? null : { id: foe.id, kind: foe.kind },
  };
}
