import { describe, expect, it, vi } from 'vitest';
import { createLoopRunner } from '@/platform/loop-runner';

describe('createLoopRunner', () => {
  it('arms one pass with a seek lead and play', () => {
    const apply = vi.fn();
    const runner = createLoopRunner(apply);

    runner.start({ startMs: 1_000, endMs: 2_000, repeats: 1, gapMs: 0 });
    runner.tick(0, 1_000);

    expect(apply).toHaveBeenNthCalledWith(1, { type: 'seek', toMs: 850 });
    expect(apply).toHaveBeenNthCalledWith(2, { type: 'play' });
  });

  it('pauses and rewinds at the riff end, then completes', () => {
    const apply = vi.fn();
    const runner = createLoopRunner(apply);
    runner.start({ startMs: 1_000, endMs: 2_000, repeats: 1, gapMs: 0 });
    runner.tick(0, 1_000);

    runner.tick(0, 2_500);
    expect(apply).toHaveBeenLastCalledWith({
      type: 'gap',
      gapMs: 0,
      repeatIndex: 1,
    });
    expect(runner.getState()?.phase).toBe('gap');

    runner.tick(0, 2_500);
    expect(apply).toHaveBeenLastCalledWith({ type: 'done' });
    expect(runner.getState()?.phase).toBe('done');
  });

  it('stops a running loop with pause', () => {
    const apply = vi.fn();
    const runner = createLoopRunner(apply);
    runner.start({ startMs: 1_000, endMs: 2_000 });
    runner.tick(0, 1_000);

    runner.stop('hidden');

    expect(apply).toHaveBeenLastCalledWith({ type: 'pause' });
    expect(runner.getState()?.phase).toBe('idle');
    expect(runner.getState()?.stopReason).toBe('hidden');
  });

  it('does not tick before start or after stop', () => {
    const apply = vi.fn();
    const runner = createLoopRunner(apply);

    expect(runner.tick(0, 0)).toEqual([]);
    expect(apply).not.toHaveBeenCalled();

    runner.start({ startMs: 1_000, endMs: 2_000 });
    runner.tick(0, 1_000);
    runner.stop('user');
    apply.mockClear();

    expect(runner.tick(10, 1_000)).toEqual([]);
    expect(apply).not.toHaveBeenCalled();
  });
});
