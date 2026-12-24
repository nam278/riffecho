// @vitest-environment happy-dom
/**
 * The sentences of the open video can change under the Nghe chép session: a
 * stored copy first, then a fresh one after Thử lại.
 */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';

import { checkDictation } from '@riff/lib/dictation';
import type { Segment } from '@riff/lib/messages';
import type { RiffStorage } from '@riff/lib/storage';

import {
  useDictationSession,
  type DictationSessionView,
} from '@/state/use-dictation';

const env = vi.hoisted(() => ({ stored: null as unknown }));
vi.mock('@/state/library', async (original) => ({
  ...(await original<typeof import('@/state/library')>()),
  loadStoredDictationSession: async () => env.stored,
  persistDictationSession: async () => undefined,
  saveActiveSegment: async () => undefined,
}));

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const sentence = (id: string, endMs: number, text: string): Segment => ({
  id,
  startMs: 0,
  endMs,
  text,
});
const OLD = [sentence('seg_0', 4_000, 'hello there my friend')];
const NEW = [sentence('seg_0', 8_000, 'hello there my friend how are you')];

it('drops an answer whose sentence reads differently now', async () => {
  env.stored = {
    currentSegmentId: 'seg_0',
    rate: 1,
    ignoreEdgeExtras: true,
    drafts: {},
    entries: {
      seg_0: {
        status: 'checked',
        typed: OLD[0]!.text,
        result: checkDictation(OLD[0]!.text, OLD[0]!.text),
      },
    },
  };
  let view!: DictationSessionView;
  const storage = { getIndex: async () => null } as unknown as RiffStorage;
  const Probe = ({ segments }: { segments: Segment[] }) => {
    view = useDictationSession(storage, 'aaaaaaaaaaa', segments, null, true);
    return null;
  };
  const root = createRoot(document.createElement('div'));
  const show = async (segments: Segment[]) => {
    await act(async () => root.render(createElement(Probe, { segments })));
    await act(() => new Promise<void>((done) => setTimeout(done, 10)));
  };
  await show(OLD);
  expect(view.entry?.status).toBe('checked');

  await show([]);
  await show(NEW);

  expect(view.segment?.text).toBe(NEW[0]!.text);
  expect(view.entry).toBeNull();
  await act(async () => root.unmount());
});
