import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_CHAPTER_SCRIPTURES,
  DICTATION_GAME_FINAL_SCRIPTURE,
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_NGOS,
  createDefaultDictationGameProfile,
  isDictationGameUnlockCode,
  normalizeDictationGameUnlockCode,
  unlockAllDictationGameProfile,
} from '@/lib/dictation-game';

describe('dictation game unlock code', () => {
  it('normalizes case, accents and separators', () => {
    expect(normalizeDictationGameUnlockCode('  RIFF ECHO  ')).toBe(
      'riffecho',
    );
    expect(normalizeDictationGameUnlockCode('riff-echo')).toBe('riffecho');
    expect(normalizeDictationGameUnlockCode('Riff_Echo!')).toBe('riffecho');
  });

  it('accepts the demo code in everyday typing variants', () => {
    for (const input of [
      'riffecho',
      'RIFFECHO',
      'RIFFECHO!',
      'Riff Echo',
      '  riff-echo  ',
      'Riff_Echo',
    ]) {
      expect(isDictationGameUnlockCode(input)).toBe(true);
    }
  });

  it('rejects empty and other input', () => {
    for (const input of [
      '',
      '   ',
      'riff',
      'riff echo 2',
      'tangkinh',
      'riffechoo',
    ]) {
      expect(isDictationGameUnlockCode(input)).toBe(false);
    }
  });
});

describe('unlockAllDictationGameProfile', () => {
  it('opens every chapter page, the final page and all 81 ngộ lines', () => {
    const profile = createDefaultDictationGameProfile(1);
    const next = unlockAllDictationGameProfile(profile, 99);

    expect(next.journey.tribulation).toBe(
      DICTATION_GAME_JOURNEY_TRIBULATIONS,
    );
    expect(next.journey.scriptures).toEqual([
      ...DICTATION_GAME_CHAPTER_SCRIPTURES.map((page) => page.id),
      DICTATION_GAME_FINAL_SCRIPTURE.id,
    ]);
    expect(next.journey.ngos).toEqual(
      DICTATION_GAME_NGOS.map((ngo) => ngo.id),
    );
    expect(next.journey.ngos).toHaveLength(81);
    expect(next.updatedAt).toBe(99);
  });

  it('keeps level, XP, streak, runs and totals untouched', () => {
    const profile = {
      ...createDefaultDictationGameProfile(1),
      level: 17,
      xp: 42,
      streak: 6,
      bestStreak: 9,
      totalSentences: 120,
      totalPerfect: 33,
      journey: {
        ...createDefaultDictationGameProfile(1).journey,
        runs: 2,
      },
    };

    const next = unlockAllDictationGameProfile(profile, 99);

    expect(next.level).toBe(17);
    expect(next.xp).toBe(42);
    expect(next.streak).toBe(6);
    expect(next.bestStreak).toBe(9);
    expect(next.totalSentences).toBe(120);
    expect(next.totalPerfect).toBe(33);
    expect(next.journey.runs).toBe(2);
  });

  it('is idempotent and never mutates the input profile', () => {
    const profile = createDefaultDictationGameProfile(1);
    const once = unlockAllDictationGameProfile(profile, 99);
    const twice = unlockAllDictationGameProfile(once, 100);

    expect(twice).toEqual({ ...once, updatedAt: 100 });
    expect(profile.journey.tribulation).toBe(0);
    expect(profile.journey.scriptures).toEqual([]);
    expect(profile.journey.ngos).toEqual([]);
  });
});
