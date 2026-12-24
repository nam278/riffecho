/**
 * Hẹn giờ tắt (mobile spec §6.3, #256): the deadline kept in app-session
 * memory and what is said of it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createSleepTimer,
  minutesLeft,
  sleepLabel,
  sleepShort,
} from '@/state/sleep-timer';

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }));
afterEach(() => vi.useRealTimers());

describe('the sleep timer', () => {
  it('is off until a choice, and off again when cleared', () => {
    const timer = createSleepTimer();
    const heard = vi.fn();
    timer.subscribe(heard);
    expect(timer.get()).toBeNull();

    timer.set(30);
    expect(timer.get()).toEqual({ choice: 30, endsAt: 1_000_000 + 1_800_000 });

    timer.set('video');
    expect(timer.get()).toEqual({ choice: 'video' });

    timer.set(null);
    expect(timer.get()).toBeNull();
    expect(heard).toHaveBeenCalledTimes(3);
  });

  it('counts whole minutes left to the end time', () => {
    expect(minutesLeft(1_000_000 + 900_000, 1_000_000)).toBe(15);
    expect(minutesLeft(1_000_000 + 840_001, 1_000_000)).toBe(15);
    expect(minutesLeft(1_000_000 + 840_000, 1_000_000)).toBe(14);
    expect(minutesLeft(1_000_000 - 5_000, 1_000_000)).toBe(0);
  });

  it('says what is set, short and in full', () => {
    const at = { choice: 30 as const, endsAt: 1_000_000 + 1_680_000 };
    expect(sleepShort(at, 1_000_000)).toBe("28'");
    expect(sleepLabel(at, 1_000_000)).toBe('Hẹn giờ tắt: còn 28 phút');
    expect(sleepShort({ choice: 'video' }, 0)).toBe('Hết video');
    expect(sleepLabel({ choice: 'video' }, 0)).toBe(
      'Hẹn giờ tắt: hết video này',
    );
    expect(sleepShort(null, 0)).toBeNull();
    expect(sleepLabel(null, 0)).toBe('Hẹn giờ tắt');
  });
});
