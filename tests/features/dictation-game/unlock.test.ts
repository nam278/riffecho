import { describe, expect, it, vi } from 'vitest';

import {
  createDefaultDictationGameProfile,
  type DictationGameProfile,
} from '@/lib/dictation-game';
import {
  unlockStoredDictationGame,
  type DictationGameUnlockStorage,
} from '@/features/dictation-game/unlock';

function memoryStorage(initial: DictationGameProfile | null) {
  let saved = initial;
  const storage = {
    getDictationGame: vi.fn(async () => saved),
    putDictationGame: vi.fn(async (profile: DictationGameProfile) => {
      saved = profile;
    }),
  } satisfies DictationGameUnlockStorage;

  return {
    storage,
    saved: () => saved,
  };
}

describe('unlockStoredDictationGame', () => {
  it('rejects a wrong code without touching storage', async () => {
    const { storage } = memoryStorage(null);

    await expect(
      unlockStoredDictationGame('khong-phai-ma', storage),
    ).resolves.toBe('invalid');
    expect(storage.getDictationGame).not.toHaveBeenCalled();
    expect(storage.putDictationGame).not.toHaveBeenCalled();
  });

  it('creates a fresh unlocked profile when nothing was stored', async () => {
    const { storage, saved } = memoryStorage(null);

    await expect(
      unlockStoredDictationGame('RIFFECHO!', storage),
    ).resolves.toBe('unlocked');

    expect(saved()?.journey.tribulation).toBe(81);
    expect(saved()?.journey.scriptures).toHaveLength(10);
    expect(saved()?.journey.ngos).toHaveLength(81);
    expect(saved()?.level).toBe(1);
  });

  it('keeps the stored level and XP while opening the collection', async () => {
    const stored = {
      ...createDefaultDictationGameProfile(1),
      level: 12,
      xp: 80,
      streak: 4,
      bestStreak: 7,
    };
    const { storage, saved } = memoryStorage(stored);

    await expect(
      unlockStoredDictationGame('RIFFECHO!', storage),
    ).resolves.toBe('unlocked');

    expect(saved()?.level).toBe(12);
    expect(saved()?.xp).toBe(80);
    expect(saved()?.streak).toBe(4);
    expect(saved()?.bestStreak).toBe(7);
    expect(saved()?.journey.scriptures).toHaveLength(10);
    expect(saved()?.journey.ngos).toHaveLength(81);
  });

  it('maps read and write failures to error', async () => {
    const readFailure: DictationGameUnlockStorage = {
      getDictationGame: vi.fn(async () => {
        throw new Error('read failed');
      }),
      putDictationGame: vi.fn(async () => undefined),
    };
    const writeFailure: DictationGameUnlockStorage = {
      getDictationGame: vi.fn(async () => null),
      putDictationGame: vi.fn(async () => {
        throw new Error('write failed');
      }),
    };

    await expect(
      unlockStoredDictationGame('RIFFECHO!', readFailure),
    ).resolves.toBe('error');
    await expect(
      unlockStoredDictationGame('RIFFECHO!', writeFailure),
    ).resolves.toBe('error');
  });
});
