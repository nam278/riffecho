/**
 * Stops Xem when **Hẹn giờ tắt** says so (mobile spec §6.3, #256). At a time:
 * at the end of the sentence being said, waited for 15 s at most; at once in a
 * gap or without captions; after an ad, when the video is back. **Hết video
 * này**: at the video's end. A practice mode is never cut.
 *
 * With Phát nền the app keeps the time too (`nativeClock`): the page's own
 * timers can run late out of sight.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { Segment } from '@riff/lib/messages';

import { onAppStateChange } from '@/platform/app-lifecycle';
import {
  addBackgroundAudioDeadlineListener,
  clearBackgroundAudioDeadline,
  setBackgroundAudioDeadline,
} from '@/platform/background-audio';
import type { PlayerAdapter } from '@/platform/player';
import type { SleepSetting, SleepTimer } from '@/state/sleep-timer';
import { useSleepSetting } from '@/state/sleep-timer';
import { trustedDurationMs } from '@/state/stored-duration';
import { isForeignDuration } from '@/state/watch';

export const SLEPT_COPY = 'Đã tắt theo hẹn giờ.';

const SENTENCE_WAIT_MS = 15_000;
const CHECK_MS = 100;
/** A sentence's end is taken this early, ahead of the next one. */
const END_SLACK_MS = 100;
/** Playing this long after a stop is the learner's own doing. */
const RESUMED_MS = 500;
const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;

export function useSleepStop(input: {
  timer: SleepTimer;
  adapter: PlayerAdapter | null;
  videoId: string;
  /** The screen is in Xem. */
  watching: boolean;
  segments: readonly Segment[];
  /** The stored length, which an ad's does not match. */
  durationMs: number;
  adSuspected: boolean;
  /** Calls off every video change on its way. */
  onDeadline: () => void;
  /** Pauses, and keeps a video still loading from starting. */
  halt: () => void;
  /** Coming back to Xem is not to start the video. */
  holdEntry: () => void;
  /** **Phát nền** is on: the app's clock is set as well. */
  nativeClock: boolean;
  /** Before a pause: true when a hidden-pause resume was to undo it. */
  stayPaused: () => boolean;
}) {
  const latest = useRef(input);
  latest.current = input;
  const { timer, adapter, videoId, watching, nativeClock } = input;
  const setting = useSleepSetting(timer);
  const [slept, setSlept] = useState(false);
  // A deadline that passed with no video on screen has nothing to stop.
  const [shownAt] = useState(() => Date.now());

  const finish = useCallback(
    (done: SleepSetting) => {
      if (timer.get() !== done) return;
      timer.set(null);
      setSlept(true);
    },
    [timer],
  );

  useEffect(() => {
    if (setting === null || setting.choice === 'video') return;
    const { endsAt } = setting;
    if (endsAt <= shownAt) {
      timer.set(null);
      return;
    }
    let check: ReturnType<typeof setInterval> | undefined;
    let waitUntil: number | null = null;
    let sentence: Segment | undefined;
    let sawAd = false;
    let wait: ReturnType<typeof setTimeout> | undefined;

    /** A practice mode: nothing is stopped, and the timer is used up. */
    const leave = () => {
      latest.current.holdEntry();
      finish(setting);
    };
    const stop = () => {
      // Once more: playing during the wait would have lifted it.
      latest.current.onDeadline();
      const player = latest.current.adapter;
      // Locked a moment ago, a resume may still be about to play.
      const resuming = latest.current.stayPaused();
      const state = player?.getState();
      if (state === PLAYING) player!.pause();
      // Still loading: it is not to start once it arrives either.
      else if (resuming || (state !== PAUSED && state !== ENDED)) {
        latest.current.halt();
      }
      finish(setting);
    };
    const look = () => {
      const now = latest.current;
      const player = now.adapter;
      // Moved to a practice mode while waiting: that is not cut.
      if (!now.watching) return leave();
      if (player === null) return stop();
      const stored = trustedDurationMs(player, now.durationMs);
      if (
        stored > 0
          ? isForeignDuration(stored, player.getDurationMs())
          : now.adSuspected
      ) {
        sawAd = true;
        return;
      }
      if (sawAd || player.getState() !== PLAYING) return stop();
      const time = player.getTimeMs();
      const current = now.segments.find(
        (segment) => time >= segment.startMs && time < segment.endMs,
      );
      if (waitUntil === null) {
        waitUntil = Date.now() + SENTENCE_WAIT_MS;
        sentence = current;
      }
      if (
        sentence === undefined ||
        current !== sentence ||
        time >= sentence.endMs - END_SLACK_MS ||
        Date.now() >= waitUntil
      ) {
        stop();
      }
    };
    /** A timer can ring early, or the clock be set back: wait again. */
    const arm = () => {
      clearTimeout(wait);
      wait = setTimeout(begin, Math.max(0, endsAt - Date.now()));
    };
    const begin = () => {
      // A late ring of the app's clock, after this timer was let go.
      if (check !== undefined || timer.get() !== setting) return;
      if (Date.now() < endsAt) return arm();
      if (!latest.current.watching) return leave();
      latest.current.onDeadline();
      check = setInterval(look, CHECK_MS);
      look();
    };
    arm();
    // A sleeping WebView's timers run late: looked at again on the way back.
    document.addEventListener('visibilitychange', begin);
    const unlisten = onAppStateChange(begin);
    let rings: ReturnType<typeof addBackgroundAudioDeadlineListener> | null =
      null;
    if (nativeClock) {
      rings = addBackgroundAudioDeadlineListener(begin);
      void setBackgroundAudioDeadline(endsAt).catch(() => undefined);
    }
    return () => {
      if (rings !== null) {
        void rings.then((handle) => handle.remove()).catch(() => undefined);
        void clearBackgroundAudioDeadline().catch(() => undefined);
      }
      clearTimeout(wait);
      clearInterval(check);
      document.removeEventListener('visibilitychange', begin);
      unlisten();
    };
  }, [finish, nativeClock, setting, shownAt, timer]);

  // The line leaves with its video, and once the learner plays again.
  useEffect(() => setSlept(false), [videoId]);
  useEffect(() => {
    if (!slept || !watching || adapter === null) return;
    let resumed: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = adapter.onStateChange((state) => {
      clearTimeout(resumed);
      if (state !== PLAYING) return;
      resumed = setTimeout(() => {
        if (adapter.getState() === PLAYING) setSlept(false);
      }, RESUMED_MS);
    });
    return () => {
      clearTimeout(resumed);
      unsubscribe();
    };
  }, [adapter, slept, watching]);

  /** The video ended in Xem: true when nothing is to follow it. */
  const takeEnd = useCallback(() => {
    const current = timer.get();
    if (current === null || !latest.current.watching) return false;
    if (current.choice !== 'video' && Date.now() < current.endsAt) {
      return false;
    }
    latest.current.onDeadline();
    finish(current);
    return true;
  }, [finish, timer]);

  return { setting, slept: slept && watching, takeEnd };
}
