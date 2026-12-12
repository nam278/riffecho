import type { VideoRecord } from '@riff/lib/storage';

export type SpikeState =
  | { status: 'idle' }
  | { status: 'loading'; videoId: string }
  | { status: 'ready'; video: VideoRecord; cached: boolean; elapsedMs: number }
  | { status: 'error'; reason: string };

export type SpikeAction =
  | { type: 'load'; videoId: string }
  | { type: 'success'; video: VideoRecord; cached: boolean; elapsedMs: number }
  | { type: 'failure'; reason: string }
  | { type: 'reset' };

export function spikeReduce(
  _state: SpikeState,
  action: SpikeAction,
): SpikeState {
  switch (action.type) {
    case 'load':
      return { status: 'loading', videoId: action.videoId };
    case 'success':
      return {
        status: 'ready',
        video: action.video,
        cached: action.cached,
        elapsedMs: action.elapsedMs,
      };
    case 'failure':
      return { status: 'error', reason: action.reason };
    case 'reset':
      return { status: 'idle' };
  }
}
