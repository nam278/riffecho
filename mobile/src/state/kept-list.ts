/**
 * Lists the app keeps under one mobile key (§7.6): their writers take turns,
 * and a broken entry is dropped by itself.
 */
import type { z } from 'zod';

/** Runs the tasks one at a time, a failed one not stopping the next. */
export function turns(): <T>(task: () => Promise<T>) => Promise<T> {
  let turn: Promise<unknown> = Promise.resolve();
  return (task) => {
    const run = turn.then(task, task);
    turn = run.catch(() => undefined);
    return run;
  };
}

export function validEntries<T>(schema: z.ZodType<T>, list: unknown): T[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((item) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}
