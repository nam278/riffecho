/**
 * Pure background-audio decisions (mobile spec §8.8): opt-in playback
 * continuation only in Xem while the YouTube player is actively playing
 * or buffering a play. Paused/ended/cued/unstarted states and every
 * practice mode never keep audio alive.
 */

const YT_PLAYING = 1;
const YT_BUFFERING = 3;

/** YT states that count as an active Xem playback session. */
export function isBackgroundAudioPlaybackState(playerState: number): boolean {
  return playerState === YT_PLAYING || playerState === YT_BUFFERING;
}

/**
 * Whether going to the app background must leave the video playing
 * instead of pausing it (and stopping any dictation pass).
 */
export function shouldKeepVideoPlayingInBackground(input: {
  watching: boolean;
  backgroundAudioEnabled: boolean;
  playerState: number;
  /** A platform hidden-pause is being undone while backgrounding. */
  hiddenResumePending?: boolean;
  /** Between a video's end and the next one (**Tự chuyển video**). */
  changingVideo?: boolean;
}): boolean {
  return (
    input.watching &&
    input.backgroundAudioEnabled &&
    (isBackgroundAudioPlaybackState(input.playerState) ||
      input.hiddenResumePending === true ||
      input.changingVideo === true)
  );
}
