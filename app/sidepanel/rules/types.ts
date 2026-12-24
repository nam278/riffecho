/**
 * Shared side-panel presentation types. Pure data only; no React, zustand or
 * Chrome imports.
 */

import type { TranscriptFormat, TranscriptTrackKind } from '@/lib/messages';

export type PanelStatus =
  | 'no-youtube-tab'
  | 'content-unavailable'
  | 'no-video'
  | 'live-unsupported'
  | 'loading'
  | 'ready'
  | 'manual'
  | 'error';

/**
 * No video is in front of the panel. The session stays in memory: only a
 * different video drops it (owner 2026-12-24, "Giữ bản ghi").
 */
export function isAwayStatus(status: PanelStatus): boolean {
  return (
    status === 'no-youtube-tab' ||
    status === 'content-unavailable' ||
    status === 'no-video' ||
    status === 'error'
  );
}

export type RangeSource = 'segment' | 'manual';

export type VideoMeta = {
  videoId: string;
  title: string;
  channel: string;
  durationMs: number;
  thumbnailUrl: string;
  track: TranscriptTrackKind;
  lang: string;
  format: TranscriptFormat;
  parserVersion: number;
};

export type ManualDraft = {
  aMs: number | null;
  bMs: number | null;
};

export type LoopRange = {
  id: string;
  startMs: number;
  endMs: number;
  source: RangeSource;
};
