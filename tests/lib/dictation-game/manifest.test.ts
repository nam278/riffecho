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

  it('counts three quyển and 243 ngộ ids over 30 pages', () => {
    expect(DICTATION_GAME_VOLUME_COUNT).toBe(3);
    expect(DICTATION_GAME_NGO_IDS).toHaveLength(243);
    expect(DICTATION_GAME_NGO_IDS).toContain('q3-ngo-81');
    expect(DICTATION_GAME_SCRIPTURE_IDS).toHaveLength(30);
    expect(DICTATION_GAME_SCRIPTURE_IDS).toContain('q3-final');
    expect(DICTATION_GAME_SCRIPTURE_IDS).not.toContain('q4-final');
  });

  it('lists the same ngộ ids, in the same order, as the volume data', () => {
    expect(DICTATION_GAME_NGO_IDS).toEqual(dictationGameNgoIds());
  });

  it('lists the same scripture ids, in the same order, as the volume data', () => {
    expect(DICTATION_GAME_SCRIPTURE_IDS).toEqual(dictationGameScriptureIds());
  });
});
