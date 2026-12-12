import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_NGO_IDS,
  DICTATION_GAME_SCRIPTURE_IDS,
  DICTATION_GAME_VOLUME_COUNT,
  DICTATION_GAME_VOLUMES,
  dictationGameNgoIds,
  dictationGameScriptureIds,
} from '@/lib/dictation-game';

describe('dictation game manifest', () => {
  it('counts exactly the shipped volumes', () => {
    expect(DICTATION_GAME_VOLUME_COUNT).toBe(DICTATION_GAME_VOLUMES.length);
  });

  it('lists the same ngộ ids, in the same order, as the volume data', () => {
    expect(DICTATION_GAME_NGO_IDS).toEqual(dictationGameNgoIds());
  });

  it('lists the same scripture ids, in the same order, as the volume data', () => {
    expect(DICTATION_GAME_SCRIPTURE_IDS).toEqual(dictationGameScriptureIds());
  });
});
