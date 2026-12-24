import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_VOLUMES,
  createDefaultDictationGameProfile,
  dictationGameVolumeForProfile,
  dictationGameVolumeForRuns,
  dictationGameVolumeIdPrefix,
  validateDictationGameVolumes,
  type DictationGameVolume,
} from '@/lib/dictation-game';

const VOLUME_1 = DICTATION_GAME_VOLUMES[0]!;

/** A stand-in second volume, only to exercise selection over a longer list. */
const STUB_VOLUME_2: DictationGameVolume = { ...VOLUME_1, number: 2, name: 'Quyển 2' };

function profileWithRuns(runs: number) {
  const profile = createDefaultDictationGameProfile(1);
  return { ...profile, journey: { ...profile.journey, runs } };
}

describe('dictation game volumes', () => {
  it('ships Quyển 1 first, its journey content unchanged', () => {
    expect(DICTATION_GAME_VOLUMES.map((volume) => volume.number)).toEqual([
      1, 2, 3,
    ]);
    expect(VOLUME_1.number).toBe(1);
    expect(VOLUME_1.name).toBe('Quyển 1');
    expect(VOLUME_1.chapters).toHaveLength(9);
    expect(VOLUME_1.bosses).toHaveLength(9);
    expect(VOLUME_1.ngos).toHaveLength(81);
    expect(VOLUME_1.scriptures).toHaveLength(9);
    expect(VOLUME_1.chapters[0]!.name).toBe('Thạch Hầu Xuất Thế');
    expect(VOLUME_1.bosses[8]!.name).toBe('Lục Nhĩ Mi Hầu');
    expect(VOLUME_1.ngos[0]!.id).toBe('ngo-1');
    expect(VOLUME_1.ngos[80]!.id).toBe('ngo-81');
    expect(VOLUME_1.scriptures[0]!).toMatchObject({
      id: 'chapter-1',
      title: 'Kinh Thử Việc',
    });
    expect(VOLUME_1.final.id).toBe('final');
    expect(VOLUME_1.final.title).toBe('Chân Kinh Tổng Kết');
  });

  it('keeps Quyển 1 ids unprefixed and prefixes later volumes with qN-', () => {
    expect(dictationGameVolumeIdPrefix(1)).toBe('');
    expect(dictationGameVolumeIdPrefix(2)).toBe('q2-');
    expect(dictationGameVolumeIdPrefix(3)).toBe('q3-');
  });

  it('plays Quyển 1 on the first run', () => {
    expect(dictationGameVolumeForRuns(0).number).toBe(1);
    expect(dictationGameVolumeForProfile(profileWithRuns(0)).number).toBe(1);
  });

  it('plays Quyển 2 on the second run', () => {
    expect(dictationGameVolumeForRuns(1).number).toBe(2);
    expect(dictationGameVolumeForProfile(profileWithRuns(1)).number).toBe(2);
  });

  it('plays Quyển 3 on the third run', () => {
    expect(dictationGameVolumeForRuns(2).number).toBe(3);
    expect(dictationGameVolumeForProfile(profileWithRuns(2)).number).toBe(3);
  });

  it('replays the last shipped volume once runs pass it (today Quyển 3)', () => {
    expect(dictationGameVolumeForRuns(3).number).toBe(3);
    expect(dictationGameVolumeForRuns(40).number).toBe(3);
    expect(dictationGameVolumeForProfile(profileWithRuns(7)).number).toBe(3);
  });

  it('picks min(runs + 1, volume count) over a longer list', () => {
    const volumes = [VOLUME_1, STUB_VOLUME_2];
    expect(dictationGameVolumeForRuns(0, volumes).number).toBe(1);
    expect(dictationGameVolumeForRuns(1, volumes).number).toBe(2);
    expect(dictationGameVolumeForRuns(2, volumes).number).toBe(2);
    expect(dictationGameVolumeForRuns(99, volumes).number).toBe(2);
  });

  it('never stands Quyển 1 in for an empty volume list', () => {
    expect(() => dictationGameVolumeForRuns(0, [])).toThrow();
  });

  it('treats a corrupt run count as the first run', () => {
    expect(dictationGameVolumeForRuns(-3).number).toBe(1);
    expect(dictationGameVolumeForRuns(Number.NaN).number).toBe(1);
    expect(dictationGameVolumeForRuns(0.7).number).toBe(1);
  });
});

describe('dictation game volume validation', () => {
  it('passes every shipped volume', () => {
    expect(validateDictationGameVolumes()).toEqual([]);
  });

  it('checks each volume on its own and ids across volumes', () => {
    // A second volume that reuses Quyển 1 ids verbatim must be rejected.
    const issues = validateDictationGameVolumes([VOLUME_1, STUB_VOLUME_2]);

    expect(issues).toContain('Quyển 2: ngo-1 must have id q2-ngo-1, got ngo-1');
    expect(issues).toContain(
      'Quyển 2: chapter-1 must have id q2-chapter-1, got chapter-1',
    );
    expect(issues).toContain('Quyển 2: final page must have id q2-final, got final');
    expect(issues).toContain('ngộ ids must be unique across volumes');
    expect(issues).toContain('scripture ids must be unique across volumes');
    expect(issues).toContain('boss ids must be unique across volumes');
    expect(issues.some((issue) => issue.startsWith('Quyển 1:'))).toBe(false);
  });

  it('rejects volumes numbered out of order', () => {
    expect(validateDictationGameVolumes([STUB_VOLUME_2])).toContain(
      'volume at position 1 must be number 1, got 2',
    );
  });
});

/** Lower-cased words, case and punctuation ignored. */
function words(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{M}\p{N}_]+/gu) ?? [];
}

function sixWordRuns(text: string): string[] {
  const list = words(text);
  return list.slice(5).map((_, index) => list.slice(index, index + 6).join(' '));
}

describe('dictation game ngộ and pages', () => {
  // A ngộ never gives away its page's joke. Quyển 1 predates the rule; Quyển 3
  // joins with its rewrite.
  it.each(DICTATION_GAME_VOLUMES.slice(1, 2))(
    'shares no 6 consecutive words between a ngộ and a page: $name',
    (volume) => {
      const onPages = new Set(
        [...volume.scriptures, volume.final].flatMap((page) => [
          ...sixWordRuns(page.text),
          ...sixWordRuns(page.moral),
        ]),
      );
      const offenders = volume.ngos.flatMap((ngo) =>
        sixWordRuns(ngo.text)
          .filter((run) => onPages.has(run))
          .map((run) => `${ngo.id}: ${run}`),
      );

      expect(offenders).toEqual([]);
    },
  );
});
