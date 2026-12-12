/**
 * A two-volume list for tests that must prove the engine and view models read
 * the run's volume instead of a hard-coded Quyển 1. The stand-in Quyển 2 is
 * built from Quyển 1 data with every volume-owned id `q2-` prefixed and every
 * chapter/boss name marked, so a Quyển 1 leak shows up as a wrong id or name.
 *
 * Id types still model Quyển 1 only (widening them is the schema ticket), so
 * the prefixed ids are cast here.
 */

import {
  DICTATION_GAME_VOLUME_1,
  type DictationGameChapterScriptureId,
  type DictationGameNgoId,
  type DictationGameVolume,
} from '@/lib/dictation-game';

const Q2 = 'q2-';

function q2Name(name: string): string {
  return `${name} (Q2)`;
}

export const TEST_DICTATION_GAME_VOLUME_2: DictationGameVolume = {
  number: 2,
  name: 'Quyển 2',
  chapters: DICTATION_GAME_VOLUME_1.chapters.map((chapter) => ({
    ...chapter,
    id: `${Q2}${chapter.id}`,
    name: q2Name(chapter.name),
    bossId: `${Q2}${chapter.bossId}`,
  })),
  bosses: DICTATION_GAME_VOLUME_1.bosses.map((boss) => ({
    ...boss,
    id: `${Q2}${boss.id}`,
    name: q2Name(boss.name),
  })),
  companions: DICTATION_GAME_VOLUME_1.companions,
  ngos: DICTATION_GAME_VOLUME_1.ngos.map((ngo) => ({
    ...ngo,
    id: `${Q2}${ngo.id}` as DictationGameNgoId,
  })),
  scriptures: DICTATION_GAME_VOLUME_1.scriptures.map((scripture) => ({
    ...scripture,
    id: `${Q2}${scripture.id}` as DictationGameChapterScriptureId,
  })),
  final: {
    ...DICTATION_GAME_VOLUME_1.final,
    id: `${Q2}${DICTATION_GAME_VOLUME_1.final.id}` as 'final',
  },
};

/** Quyển 1 then the stand-in Quyển 2, in play order. */
export const TEST_DICTATION_GAME_VOLUMES: readonly DictationGameVolume[] = [
  DICTATION_GAME_VOLUME_1,
  TEST_DICTATION_GAME_VOLUME_2,
];
