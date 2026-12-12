import {
  createLoopState,
  loopStop,
  loopTick,
  type LoopAction,
  type LoopConfig,
  type LoopState,
  type LoopStopReason,
} from '@riff/lib/loop';

export type LoopRunner = {
  start(config: LoopConfig): void;
  stop(reason?: LoopStopReason): void;
  tick(nowMs: number, currentTimeMs: number, frameMs?: number): LoopAction[];
  getState(): LoopState | null;
};

/**
 * Bridges the pure `lib/loop` state machine to native actions. All timing
 * decisions stay in `lib/loop.ts`; this only stores state and forwards.
 */
export function createLoopRunner(
  apply: (action: LoopAction) => void,
): LoopRunner {
  let state: LoopState | null = null;

  function run(result: { state: LoopState; actions: LoopAction[] }): void {
    state = result.state;
    for (const action of result.actions) apply(action);
  }

  return {
    start(config) {
      state = createLoopState(config);
    },
    stop(reason = 'user') {
      if (!state) return;
      run(loopStop(state, reason));
    },
    tick(nowMs, currentTimeMs, frameMs) {
      if (!state) return [];
      const result = loopTick(state, nowMs, currentTimeMs, { frameMs });
      run(result);
      return result.actions;
    },
    getState() {
      return state;
    },
  };
}
