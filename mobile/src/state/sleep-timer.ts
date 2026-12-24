/**
 * **Hẹn giờ tắt** (mobile spec §6.3, #256): when Xem is to stop — at a time,
 * or at the end of the video. App-session memory only, one use.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';

export const SLEEP_MINUTES = [15, 30, 45, 60] as const;
export type SleepChoice = (typeof SLEEP_MINUTES)[number] | 'video';

export type SleepSetting =
  | { choice: (typeof SLEEP_MINUTES)[number]; endsAt: number }
  | { choice: 'video' };

/** The minutes left are recounted no more often than this. */
const RECOUNT_MS = 30_000;

export type SleepTimer = {
  /** The same object until the choice changes; null when off. */
  get: () => SleepSetting | null;
  /** A time counts from now; null turns it off. */
  set: (choice: SleepChoice | null) => void;
  subscribe: (listener: () => void) => () => void;
};

export function createSleepTimer(): SleepTimer {
  let setting: SleepSetting | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => setting,
    set(choice) {
      setting =
        choice === null
          ? null
          : choice === 'video'
            ? { choice }
            : { choice, endsAt: Date.now() + choice * 60_000 };
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const useSleepSetting = (timer: SleepTimer) =>
  useSyncExternalStore(timer.subscribe, timer.get);

export const minutesLeft = (endsAt: number, now: number) =>
  Math.max(0, Math.ceil((endsAt - now) / 60_000));

/** On the button; null while off. */
export function sleepShort(setting: SleepSetting | null, now: number) {
  if (setting === null) return null;
  return setting.choice === 'video'
    ? 'Hết video'
    : `${minutesLeft(setting.endsAt, now)}'`;
}

/** The button's name. */
export function sleepLabel(setting: SleepSetting | null, now: number) {
  if (setting === null) return 'Hẹn giờ tắt';
  return setting.choice === 'video'
    ? 'Hẹn giờ tắt: hết video này'
    : `Hẹn giờ tắt: còn ${minutesLeft(setting.endsAt, now)} phút`;
}

/** The time to count the minutes from: a slow tick, and on coming back. */
export function useSlowClock(setting: SleepSetting | null): number {
  const [, setTicks] = useState(0);
  const timed = setting !== null && setting.choice !== 'video';
  useEffect(() => {
    if (!timed) return;
    const recount = () => setTicks((ticks) => ticks + 1);
    const tick = setInterval(recount, RECOUNT_MS);
    document.addEventListener('visibilitychange', recount);
    return () => {
      clearInterval(tick);
      document.removeEventListener('visibilitychange', recount);
    };
  }, [timed]);
  return Date.now();
}
