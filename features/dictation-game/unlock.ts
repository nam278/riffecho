/**
 * Storage-facing wrapper for the local demo unlock (v1.32.1).
 *
 * The toolbar popup owns no game hook, so it reads and writes `game:dictation`
 * directly. The side panel routes the same action through `useDictationGame`
 * instead, keeping its in-memory profile and serialized write chain in sync.
 */

import {
  createDefaultDictationGameProfile,
  isDictationGameUnlockCode,
  unlockAllDictationGameProfile,
  type DictationGameProfile,
} from '@/lib/dictation-game';
import { getRiffStorage } from '@/lib/storage';

export type DictationGameUnlockStatus = 'unlocked' | 'invalid' | 'error';

/** The two storage calls the unlock needs; tests pass an in-memory stub. */
export type DictationGameUnlockStorage = {
  getDictationGame: () => Promise<DictationGameProfile | null>;
  putDictationGame: (profile: DictationGameProfile) => Promise<void>;
};

/**
 * Validate the code, then unlock the stored profile (or a fresh one when the
 * learner never played). Invalid input never touches storage; read/write
 * failures map to `error` so the field can show a retry hint.
 */
export async function unlockStoredDictationGame(
  code: string,
  storage: DictationGameUnlockStorage = getRiffStorage(),
): Promise<DictationGameUnlockStatus> {
  if (!isDictationGameUnlockCode(code)) {
    return 'invalid';
  }

  try {
    const stored = await storage.getDictationGame();
    await storage.putDictationGame(
      unlockAllDictationGameProfile(
        stored ?? createDefaultDictationGameProfile(),
      ),
    );
    return 'unlocked';
  } catch {
    return 'error';
  }
}
