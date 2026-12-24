import { describe, expect, it } from 'vitest';

import { dictationGameHud } from '@/features/dictation-game/rules';
import {
  createDefaultDictationGameProfile,
  type DictationGameProfile,
} from '@/lib/dictation-game';

const NOW = Date.UTC(2026, 11, 9);

function profileAt(
  tribulation: number,
  overrides: Partial<DictationGameProfile> = {},
): DictationGameProfile {
  const base = createDefaultDictationGameProfile(NOW);
  return {
    ...base,
    ...overrides,
    journey: { ...base.journey, tribulation },
  };
}

describe('dictation game HUD model', () => {
  it('names the chapter and the boss the next check faces', () => {
    const hud = dictationGameHud(profileAt(8));

    expect(hud).toMatchObject({
      tribulation: 8,
      totalTribulations: 81,
      chapterNumber: 1,
      chapterName: 'Thạch Hầu Xuất Thế',
      complete: false,
    });
    expect(hud.foe).toEqual({ id: 'boss-hon-the-ma-vuong', kind: 'boss' });
  });

  it('moves to the next chapter after the ninth tribulation', () => {
    const hud = dictationGameHud(profileAt(9));

    expect(hud.chapterNumber).toBe(2);
    expect(hud.chapterName).toBe('Ngũ Hành Sơn');
    expect(hud.foe).toEqual({ id: 'minion-tieu-yeu-ca-phe', kind: 'minion' });
  });

  it('has no foe and marks the journey complete at 81', () => {
    const hud = dictationGameHud(profileAt(81));

    expect(hud.complete).toBe(true);
    expect(hud.foe).toBeNull();
    expect(hud.chapterNumber).toBe(9);
    expect(hud.chapterName).toBe('Linh Sơn');
    expect(hud.tribulation).toBe(81);
  });

  it('names the volume the run plays', () => {
    const withRuns = (runs: number) => ({
      ...profileAt(4),
      journey: { ...profileAt(4).journey, runs },
    });

    expect(dictationGameHud(withRuns(0)).volumeNumber).toBe(1);
    expect(dictationGameHud(withRuns(1)).volumeNumber).toBe(2);
    expect(dictationGameHud(withRuns(2)).volumeNumber).toBe(3);
    // Runs past the last volume replay Quyển 3.
    expect(dictationGameHud(withRuns(3)).volumeNumber).toBe(3);
    expect(dictationGameHud(withRuns(9)).volumeNumber).toBe(3);
  });
});

describe('dictation game HUD model on Quyển 2', () => {
  it("reads the chapter and foe from the run's volume", () => {
    const secondRun = {
      ...profileAt(8),
      journey: { ...profileAt(8).journey, runs: 1 },
    };
    const hud = dictationGameHud(secondRun);

    expect(hud.volumeNumber).toBe(2);
    expect(hud.chapterName).toBe('Bình Đỉnh Sơn');
    expect(hud.foe).toMatchObject({
      id: 'boss-kim-giac-ngan-giac',
      kind: 'boss',
    });
  });
});

describe('dictation game HUD model on Quyển 3', () => {
  it("reads the chapter and foe from the run's volume", () => {
    const thirdRun = {
      ...profileAt(8),
      journey: { ...profileAt(8).journey, runs: 2 },
    };
    const hud = dictationGameHud(thirdRun);

    expect(hud.volumeNumber).toBe(3);
    expect(hud.chapterName).toBe('Hoàng Phong Lĩnh');
    expect(hud.foe).toMatchObject({
      id: 'boss-hoang-phong-quai',
      kind: 'boss',
    });
  });

  it('reaches the last chapter name of the volume at tribulation 80', () => {
    const hud = dictationGameHud(
      {
        ...profileAt(80),
        journey: { ...profileAt(80).journey, runs: 2 },
      },
    );

    expect(hud.chapterName).toBe('Kinh Cức Lĩnh');
    expect(hud.foe).toMatchObject({ id: 'boss-moc-tien-tu-lao' });
  });
});
