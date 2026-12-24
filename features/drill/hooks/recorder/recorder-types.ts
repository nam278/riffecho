/**
 * Public recorder contracts. Kept separate from the hook so UI consumers can
 * import types without pulling the MediaRecorder implementation.
 */

import type { DrillEvent } from '@/lib/drill';
import type {
  MicPermissionState,
  RecorderError,
  RecorderStage,
  Take,
} from '@/lib/recorder';

export type UseRecorderOptions = {
  /** Riff length in media milliseconds; drives the auto-stop cap. */
  riffDurationMs: number;
  disabled: boolean;
  /**
   * Asked right before the recorder is made and again before anything listens:
   * false while the learner is away or the panel is hidden.
   */
  mayCapture: () => boolean;
  /**
   * v1.24: the host's `sidepanel.html?surface=in-page` iframe. Only there can
   * a page Permissions-Policy block the mic, so only there does the recorder
   * classify that separate failure.
   */
  inPageFrame: boolean;
  onDrillEvent: (event: DrillEvent) => void;
  /**
   * Fired when a run dies before a take is saved (empty/zero-size data,
   * recorder error). `hasTake` says whether an earlier saved take survives.
   */
  onRecordingAborted: (hasTake: boolean) => void;
  /**
   * Fired exactly when `MediaRecorder` starts/stops, with the stream the take
   * actually uses. Live transcription attaches here; the recorder never waits
   * for it.
   */
  onRecordingStart?: (stream: MediaStream) => void;
  onRecordingStop?: () => void;
  /**
   * Fired after a take is saved and its object URL is live. The panel records
   * one practice attempt for this take; it never fires for a discarded run.
   */
  onTakeSaved?: (take: Take) => void;
  stopVideo: () => Promise<void>;
};

export type RecorderController = {
  stage: RecorderStage;
  elapsedMs: number;
  autoStopMs: number;
  error: RecorderError | null;
  takes: Take[];
  activeTake: Take | null;
  micPermission: MicPermissionState;
  micBlocked: boolean;
  /** Warning naming the actual take-stream settings; null when they matched. */
  audioWarning: string | null;
  active: boolean;
  capturing: boolean;
  canStop: boolean;
  start: () => Promise<void>;
  stop: () => void;
  reset: () => void;
  clearTakes: () => void;
  openSettings: () => void;
};
