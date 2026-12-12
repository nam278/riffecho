import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_PORTRAIT_FALLBACK,
  DICTATION_GAME_PORTRAIT_KEYS,
  DICTATION_GAME_PORTRAITS,
  dictationGamePortraitKeyForEntityId,
} from '@/features/dictation-game/art';
import { DictationGamePortrait } from '@/features/dictation-game/components/DictationGamePortrait';
import {
  DICTATION_GAME_BOSSES,
  DICTATION_GAME_COMPANIONS,
  DICTATION_GAME_MINIONS,
} from '@/lib/dictation-game';
import { DICTATION_GAME_VOLUMES } from '@/lib/dictation-game/volume';

const EVERY_BOSS = DICTATION_GAME_VOLUMES.flatMap((volume) => volume.bosses);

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

  it('ships its own portrait for every boss of every volume', () => {
    const keys = EVERY_BOSS.map((boss) =>
      dictationGamePortraitKeyForEntityId(boss.id),
    );

    expect(EVERY_BOSS.length).toBeGreaterThan(0);
    expect(keys).not.toContain(DICTATION_GAME_PORTRAIT_FALLBACK);
    expect(new Set(keys).size).toBe(EVERY_BOSS.length);
  });

  it('maps the Quyển 2 bosses to their own art keys', () => {
    expect(
      DICTATION_GAME_VOLUMES[1]?.bosses.map((boss) =>
        dictationGamePortraitKeyForEntityId(boss.id),
      ),
    ).toEqual([
      'kim-giac-ngan-giac',
      'bo-cap-tinh',
      'hong-hai-nhi',
      'thanh-nguu-tinh',
      'nhen-tinh',
      'thanh-su',
      'ngoc-tho',
      'hoang-bao-quai',
      'rua-trang',
    ]);
  });

  it('maps the Quyển 3 bosses to their own art keys', () => {
    expect(
      DICTATION_GAME_VOLUMES[2]?.bosses.map((boss) =>
        dictationGamePortraitKeyForEntityId(boss.id),
      ),
    ).toEqual([
      'hoang-phong-quai',
      'bach-nhan-ma-quan',
      'tam-tien-xa-tri',
      'kim-tien-bao',
      'bach-loc-tinh',
      'te-giac-tinh',
      'cuu-dau-trung',
      'bach-tuong',
      'moc-tien-tu-lao',
    ]);
  });

  it('covers every volume so a new quyển cannot ship without portraits', () => {
    expect(DICTATION_GAME_VOLUMES).toHaveLength(3);
    expect(EVERY_BOSS).toHaveLength(27);
  });

  it('draws Tam Tiên and Kim Tiền Báo from one big-cat family', () => {
    expect(DICTATION_GAME_PORTRAITS['tam-tien-xa-tri'].family).toBe('cat');
    expect(DICTATION_GAME_PORTRAITS['kim-tien-bao'].family).toBe('cat');
  });

  it('draws Kim Giác & Ngân Giác as one paired portrait and Thanh Ngưu from the bull family', () => {
    expect(DICTATION_GAME_PORTRAITS['kim-giac-ngan-giac'].family).toBe('twins');
    expect(DICTATION_GAME_PORTRAITS['thanh-nguu-tinh'].family).toBe('bull');
  });

  it('gives every chapter boss a distinct art signature', () => {
    const signatures = EVERY_BOSS.map((boss) => {
      const spec =
        DICTATION_GAME_PORTRAITS[
          dictationGamePortraitKeyForEntityId(boss.id)
        ];
      return `${spec.family}/${spec.accent}/${spec.detail}`;
    });

    expect(new Set(signatures).size).toBe(EVERY_BOSS.length);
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

  it('renders a marked accent for every portrait that declares one', () => {
    for (const key of DICTATION_GAME_PORTRAIT_KEYS) {
      const { accent } = DICTATION_GAME_PORTRAITS[key];
      if (accent === 'none') continue;
      const markup = renderToStaticMarkup(
        createElement(DictationGamePortrait, { portraitKey: key }),
      );
      const tags = [...markup.matchAll(/<[a-z]+\b[^>]*>/g)]
        .map((match) => match[0])
        .filter((tag) => tag.includes(`data-accent="${accent}"`));

      expect(tags.length, `${key} accent ${accent}`).toBeGreaterThan(0);
      for (const tag of tags) {
        // `staff` stays the part battle-stage.css raises for the player's staff.
        expect(tag).toMatch(/data-part="(?:accent|staff)"/);
      }
    }
  });

  it('renders a marked detail for every portrait that declares one', () => {
    for (const key of DICTATION_GAME_PORTRAIT_KEYS) {
      const { detail } = DICTATION_GAME_PORTRAITS[key];
      if (detail === 'none') continue;
      const markup = renderToStaticMarkup(
        createElement(DictationGamePortrait, { portraitKey: key }),
      );

      const tags = [...markup.matchAll(/<[a-z]+\b[^>]*>/g)]
        .map((match) => match[0])
        .filter((tag) => tag.includes(`data-detail="${detail}"`));

      expect(tags.length, `${key} detail ${detail}`).toBeGreaterThan(0);
      for (const tag of tags) {
        expect(tag).toContain('data-part="detail"');
      }
    }
  });

  it('renders every portrait as a hidden SVG coloured only by skin tokens', () => {
    for (const key of DICTATION_GAME_PORTRAIT_KEYS) {
      const markup = renderToStaticMarkup(
        createElement(DictationGamePortrait, { portraitKey: key }),
      );

      expect(markup.startsWith('<svg aria-hidden="true"')).toBe(true);
      expect(markup).toContain(`data-portrait="${key}"`);
      const colours = [...markup.matchAll(/(?:fill|stroke)="([^"]*)"/g)].map(
        (match) => match[1] ?? '',
      );
      expect(colours.length).toBeGreaterThan(0);
      for (const colour of colours) {
        expect(colour === 'none' || /^var\(--[a-z0-9-]+\)$/.test(colour)).toBe(
          true,
        );
      }
    }
  });
});
