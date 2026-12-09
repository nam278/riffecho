import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_PORTRAIT_FALLBACK,
  DICTATION_GAME_PORTRAIT_KEYS,
  DICTATION_GAME_PORTRAITS,
  dictationGamePortraitKeyForEntityId,
} from '@/features/dictation-game/art';
import {
  DICTATION_GAME_BOSSES,
  DICTATION_GAME_COMPANIONS,
  DICTATION_GAME_MINIONS,
} from '@/lib/dictation-game';

describe('dictation game portrait registry', () => {
  it('ships a portrait for the player, every boss, companion and minion', () => {
    const ids = [
      ...DICTATION_GAME_BOSSES.map((boss) => boss.id),
      ...DICTATION_GAME_COMPANIONS.map((companion) => companion.id),
      ...DICTATION_GAME_MINIONS.map((minion) => minion.id),
    ];
    const keys = ids.map(dictationGamePortraitKeyForEntityId);

    expect(keys).not.toContain(DICTATION_GAME_PORTRAIT_FALLBACK);
    keys.forEach((key) => expect(DICTATION_GAME_PORTRAIT_KEYS).toContain(key));
    expect(new Set(keys).size).toBe(
      DICTATION_GAME_BOSSES.length +
        DICTATION_GAME_COMPANIONS.length +
        DICTATION_GAME_MINIONS.length -
        2, // Trư Bát Giới and Sa Tăng share their boss/companion portrait.
    );
  });

  it('gives every chapter boss a distinct art signature', () => {
    const signatures = DICTATION_GAME_BOSSES.map((boss) => {
      const spec =
        DICTATION_GAME_PORTRAITS[
          dictationGamePortraitKeyForEntityId(boss.id)
        ];
      return `${spec.family}/${spec.accent}/${spec.detail}`;
    });

    expect(new Set(signatures).size).toBe(DICTATION_GAME_BOSSES.length);
  });

  it('maps the classic companions and minions to their art keys', () => {
    expect(
      DICTATION_GAME_COMPANIONS.map((companion) =>
        dictationGamePortraitKeyForEntityId(companion.id),
      ),
    ).toEqual(['duong-tang', 'bach-long-ma', 'tru-bat-giai', 'sa-tang']);
    expect(
      DICTATION_GAME_MINIONS.map((minion) =>
        dictationGamePortraitKeyForEntityId(minion.id),
      ),
    ).toEqual([
      'tieu-yeu-ca-phe',
      'tieu-yeu-deadline',
      'tieu-yeu-thong-bao',
    ]);
  });

  it('falls back to a generic imp for an unknown entity id', () => {
    expect(dictationGamePortraitKeyForEntityId('ghost-1')).toBe(
      DICTATION_GAME_PORTRAIT_FALLBACK,
    );
  });

  it('keeps every portrait on the shared skin-token palette', () => {
    for (const key of DICTATION_GAME_PORTRAIT_KEYS) {
      const spec = DICTATION_GAME_PORTRAITS[key];
      expect(spec.key).toBe(key);
      expect(spec.name.trim().length).toBeGreaterThan(0);
      for (const token of Object.values(spec.palette)) {
        expect(token.startsWith('var(--')).toBe(true);
      }
    }
  });

  it('has a monkey player portrait with a staff and a mirror rival', () => {
    expect(DICTATION_GAME_PORTRAITS['te-thien']).toMatchObject({
      family: 'monkey',
      accent: 'staff',
    });
    expect(DICTATION_GAME_PORTRAITS['luc-nhi-mi-hau']).toMatchObject({
      family: 'monkey',
      accent: 'mirror-staff',
      detail: 'mirror',
    });
  });
});
