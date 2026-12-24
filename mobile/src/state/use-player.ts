/**
 * Player lifecycle hook: loads the video via the library controller, mounts
 * the YouTube player into the host element, seeks to the resumed segment,
 * and destroys the adapter on unmount. Screens only render its state.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';

import type { RiffStorage, Settings, VideoRecord } from '@riff/lib/storage';

import type { PlayerAdapter } from '@/platform/player';
import { mountYouTubePlayer, YouTubeMountError } from '@/platform/youtube-player';
import { loadPlayerOpen } from '@/state/library';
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
      dictationIgnoreEdgeExtras: boolean;
      /** Translation settings snapshot for Xem VI (#181/#182). */
      translationEnabled: boolean;
      translationSource: Settings['translationSource'];
      /** Mobile in-video subtitle overlay (owner 2026-12-15). */
      pageSubtitle: boolean;
      pageSubtitleStyle: Settings['pageSubtitleStyle'];
      preferVietnameseCaptions: boolean;
      preferAiOverOnDevice: boolean;
      aiProvider: string;
      aiModel: string;
      aiEffort: string;
      aiManualBaseUrl: string;
      /** Lookup + TTS settings snapshot (#183). */
      lookupEnabled: boolean;
      /** #210 pause-on-lookup toggle (mobile-only UI). */
      pauseVideoOnLookup: boolean;
      aiTtsEnabled: boolean;
      aiTtsVoice: string;
      aiTtsModel: string;
      /** `/btw` settings snapshot (#184). */
      aiBtwEnabled: boolean;
      aiBtwSystemPrompt: string;
      adapter: PlayerAdapter;
    }
  | { status: 'not-found' }
  | { status: 'load-failed' }
  | { status: 'mount-failed'; code: number | null };

export function usePlayerMount(
  storage: RiffStorage,
  videoId: string,
  hostRef: RefObject<HTMLDivElement | null>,
  retryNonce = 0,
  mountOptions: { autoplay?: boolean } = {},
): PlayerState {
  const [state, setState] = useState<PlayerState>({ status: 'loading' });
  const adapterRef = useRef<PlayerAdapter | null>(null);

  useEffect(() => {
    let cancelled = false;
    const mount = new AbortController();
    setState({ status: 'loading' });

    void (async () => {
      let opened: Awaited<ReturnType<typeof loadPlayerOpen>>;
      try {
        opened = await loadPlayerOpen(storage, videoId, {
          signal: mount.signal,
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
        const adapter = await mountYouTubePlayer(host, videoId, {
          autoplay: mountOptions.autoplay ?? false,
          signal: mount.signal,
        });
        if (cancelled) {
          adapter.destroy();
          return;
        }
        adapterRef.current = adapter;
        const segment = opened.video.transcript.segments[opened.resumeIndex];
        if (segment) {
          adapter.seekTo(segment.startMs);
        } else if (opened.resumePositionMs > 0) {
          adapter.seekTo(opened.resumePositionMs);
        }
        setState({
          status: 'ready',
          video: opened.video,
          resumeIndex: opened.resumeIndex,
          captionGap: opened.captionGap,
          resumePositionMs: opened.resumePositionMs,
          autoScroll: opened.autoScroll,
          backgroundAudio: opened.backgroundAudio,
          dictationIgnoreEdgeExtras: opened.dictationIgnoreEdgeExtras,
          translationEnabled: opened.translationEnabled,
          translationSource: opened.translationSource,
          pageSubtitle: opened.pageSubtitle,
          pageSubtitleStyle: opened.pageSubtitleStyle,
          preferVietnameseCaptions: opened.preferVietnameseCaptions,
          preferAiOverOnDevice: opened.preferAiOverOnDevice,
          aiProvider: opened.aiProvider,
          aiModel: opened.aiModel,
          aiEffort: opened.aiEffort,
          aiManualBaseUrl: opened.aiManualBaseUrl,
          lookupEnabled: opened.lookupEnabled,
          pauseVideoOnLookup: opened.pauseVideoOnLookup,
          aiTtsEnabled: opened.aiTtsEnabled,
          aiTtsVoice: opened.aiTtsVoice,
          aiTtsModel: opened.aiTtsModel,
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
      adapterRef.current?.destroy();
      adapterRef.current = null;
    };
  }, [hostRef, mountOptions.autoplay, retryNonce, storage, videoId]);

  return state;
}
