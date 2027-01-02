/**
 * Player lifecycle hook: loads the video via the library controller, mounts
 * the YouTube player into the host element, seeks to the resumed segment,
 * and destroys the adapter on unmount. A change of video keeps the mounted
 * player and loads into it (auto-next). Screens only render its state.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';

import type { RiffStorage, Settings, VideoRecord } from '@riff/lib/storage';

import type { PlayerAdapter } from '@/platform/player';
import { mountYouTubePlayer, YouTubeMountError } from '@/platform/youtube-player';
import { loadPlayerOpen } from '@/state/library';
import { startsOver } from '@/state/watch';
import type { CaptionGap } from '@/state/watch-only';

export type PlayerState =
  /** `opened` once the captions are read, while the player still mounts. */
  | {
      status: 'loading';
      opened?: {
        video: VideoRecord;
        resumeIndex: number;
        captionGap: CaptionGap | null;
      };
    }
  | {
      status: 'ready';
      video: VideoRecord;
      resumeIndex: number;
      /** Null with sentences; else why there are none. */
      captionGap: CaptionGap | null;
      /** Where a video without sentences was sought to; 0 = its start. */
      resumePositionMs: number;
      autoScroll: boolean;
      /** Mobile-only opt-in Xem background audio (mobile spec §8.8). */
      backgroundAudio: boolean;
      /** Mobile-only opt-in **Tự chuyển video** (mobile spec §6.3). */
      autoNext: boolean;
      dictationIgnoreEdgeExtras: boolean;
      /** Translation settings snapshot for Xem VI (#181/#182). */
      translationEnabled: boolean;
      translationSource: Settings['translationSource'];
      /** Xem subtitle switch and placement (extension `pageSubtitleInVideo`). */
      pageSubtitle: boolean;
      pageSubtitleInVideo: boolean;
      pageSubtitleStyle: Settings['pageSubtitleStyle'];
      transcriptStyle: Settings['transcriptStyle'];
      preferVietnameseCaptions: boolean;
      preferAiOverOnDevice: boolean;
      aiProvider: string;
      aiModel: string;
      aiEffort: string;
      aiManualBaseUrl: string;
      aiExplainLevel: string;
      /** Lookup + TTS settings snapshot (#183). */
      lookupEnabled: boolean;
      /** #210 pause-on-lookup toggle (mobile-only UI). */
      pauseVideoOnLookup: boolean;
      aiTtsEnabled: boolean;
      aiTtsVoice: string;
      aiTtsModel: string;
      kittenTtsVoice: string;
      /** `/btw` settings snapshot (#184). */
      aiBtwEnabled: boolean;
      aiBtwSystemPrompt: string;
      adapter: PlayerAdapter;
    }
  | { status: 'not-found' }
  | { status: 'load-failed' }
  | { status: 'mount-failed'; code: number | null };

const LOADING: PlayerState = { status: 'loading' };

export function usePlayerMount(
  storage: RiffStorage,
  videoId: string,
  hostRef: RefObject<HTMLDivElement | null>,
  retryNonce = 0,
  mountOptions: {
    autoplay?: boolean;
    /** The screen is in Xem, where a video left at its end starts over. */
    watching?: boolean;
  } = {},
): PlayerState {
  // Read when the player is sought, not a reason to load again.
  const watchingRef = useRef(false);
  watchingRef.current = mountOptions.watching ?? false;
  /** The state and the video it is of. */
  const [held, setHeld] = useState({ videoId, player: LOADING });
  const adapterRef = useRef<PlayerAdapter | null>(null);
  /** The video that last got ready: mounting it again is no new opening. */
  const readyIdRef = useRef<string | null>(null);

  // The player outlives a change of video: destroyed on leaving or before a
  // retry. Declared first, so that it is gone before the next load starts.
  useEffect(
    () => () => {
      adapterRef.current?.destroy();
      adapterRef.current = null;
    },
    [hostRef, mountOptions.autoplay, retryNonce, storage],
  );

  useEffect(() => {
    let cancelled = false;
    const mount = new AbortController();
    const setState = (player: PlayerState) => setHeld({ videoId, player });
    setState(LOADING);
    if (readyIdRef.current !== videoId) readyIdRef.current = null;
    // **Thử lại**: the learner keeps the place, however near the end.
    const again = readyIdRef.current === videoId;

    void (async () => {
      let opened: Awaited<ReturnType<typeof loadPlayerOpen>>;
      try {
        opened = await loadPlayerOpen(storage, videoId, {
          signal: mount.signal,
          again,
        });
      } catch {
        if (!cancelled) setState({ status: 'load-failed' });
        return;
      }
      if (cancelled) return;
      if (opened === null) {
        setState({ status: 'not-found' });
        return;
      }
      setState({
        status: 'loading',
        opened: {
          video: opened.video,
          resumeIndex: opened.resumeIndex,
          captionGap: opened.captionGap,
        },
      });
      const host = hostRef.current;
      if (host === null) {
        setState({ status: 'load-failed' });
        return;
      }
      try {
        const { segments } = opened.video.transcript;
        const segment = segments[opened.resumeIndex];
        const startOver =
          !again &&
          watchingRef.current &&
          startsOver(segments, opened.resumeIndex, opened.video.durationMs);
        const startMs = segment
          ? startOver
            ? 0
            : segment.startMs
          : (opened.resumePositionMs ?? 0);
        const live = adapterRef.current;
        let adapter: PlayerAdapter;
        if (live?.switchVideo) {
          // Played at once only in Xem; a practice mode waits for its tap.
          adapter = live.switchVideo(videoId, startMs, watchingRef.current);
          adapterRef.current = adapter;
        } else {
          live?.destroy();
          adapterRef.current = null;
          adapter = await mountYouTubePlayer(host, videoId, {
            autoplay: mountOptions.autoplay ?? false,
            signal: mount.signal,
          });
          if (cancelled) {
            adapter.destroy();
            return;
          }
          adapterRef.current = adapter;
          if (segment || startMs > 0) adapter.seekTo(startMs);
        }
        readyIdRef.current = videoId;
        setState({
          status: 'ready',
          video: opened.video,
          resumeIndex: opened.resumeIndex,
          captionGap: opened.captionGap,
          resumePositionMs: opened.resumePositionMs,
          autoScroll: opened.autoScroll,
          backgroundAudio: opened.backgroundAudio,
          autoNext: opened.autoNext,
          dictationIgnoreEdgeExtras: opened.dictationIgnoreEdgeExtras,
          translationEnabled: opened.translationEnabled,
          translationSource: opened.translationSource,
          pageSubtitle: opened.pageSubtitle,
          pageSubtitleInVideo: opened.pageSubtitleInVideo,
          pageSubtitleStyle: opened.pageSubtitleStyle,
          transcriptStyle: opened.transcriptStyle,
          preferVietnameseCaptions: opened.preferVietnameseCaptions,
          preferAiOverOnDevice: opened.preferAiOverOnDevice,
          aiProvider: opened.aiProvider,
          aiModel: opened.aiModel,
          aiEffort: opened.aiEffort,
          aiManualBaseUrl: opened.aiManualBaseUrl,
          aiExplainLevel: opened.aiExplainLevel,
          lookupEnabled: opened.lookupEnabled,
          pauseVideoOnLookup: opened.pauseVideoOnLookup,
          aiTtsEnabled: opened.aiTtsEnabled,
          aiTtsVoice: opened.aiTtsVoice,
          aiTtsModel: opened.aiTtsModel,
          kittenTtsVoice: opened.kittenTtsVoice,
          aiBtwEnabled: opened.aiBtwEnabled,
          aiBtwSystemPrompt: opened.aiBtwSystemPrompt,
          adapter,
        });
      } catch (err) {
        if (!cancelled) {
          setState({
            status: 'mount-failed',
            code: err instanceof YouTubeMountError ? err.code : null,
          });
        }
      }
    })();

    return () => {
      cancelled = true;
      mount.abort();
    };
  }, [hostRef, mountOptions.autoplay, retryNonce, storage, videoId]);

  // Never the last video's state under the new one's id.
  return held.videoId === videoId ? held.player : LOADING;
}
