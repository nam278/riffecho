/**
 * The level bars and timer of a running take. They tick about 20 times a
 * second, so they live outside React state: only the meter that subscribes
 * re-renders, not the whole Player screen.
 */
export type RecorderMeter = { bars: number[]; elapsedMs: number };

export type RecorderMeterStore = {
  get: () => RecorderMeter;
  set: (patch: Partial<RecorderMeter>) => void;
  subscribe: (listener: () => void) => () => void;
};

export function createRecorderMeter(): RecorderMeterStore {
  let value: RecorderMeter = { bars: [], elapsedMs: 0 };
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (patch) => {
      value = { ...value, ...patch };
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
