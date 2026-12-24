// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }
/** What "Tạo context luyện nói" sends from the real panel, store and page. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AiCompleteInput } from '@/lib/ai';

import { installMedia } from './support/media-fakes';
import {
  SEGMENTS,
  startExtension,
  type Extension,
} from './support/panel-harness';

const mocks = vi.hoisted(() => ({ complete: vi.fn() }));
vi.mock('@/lib/ai', async (original) => ({
  ...(await original<typeof import('@/lib/ai')>()),
  complete: mocks.complete,
}));

const NEXT = 'nextvideo02';

let ext: Extension;

beforeEach(() => {
  installMedia();
  mocks.complete.mockReset();
  mocks.complete.mockResolvedValue({ text: 'ok', model: 'm', usage: null });
});

afterEach(async () => {
  await ext.dispose();
  vi.restoreAllMocks();
});

const open = async () => {
  ext = await startExtension({ stored: { 'ai:key:gemini': 'k' } });
  // happy-dom delivers a posted message on a real timer, which the faked
  // clock can outrun: the page would then seem never to answer.
  vi.spyOn(window, 'postMessage').mockImplementation((data) => {
    setTimeout(() =>
      window.dispatchEvent(
        new MessageEvent('message', {
          source: window as unknown as Window,
          data,
        }),
      ),
    );
  });
  await ext.wait(1500);
};
const practise = async () => {
  await ext.run(() => ext.panel().btw.practice.start());
  await ext.wait(100);
};
const sent = () =>
  (mocks.complete.mock.calls.at(-1)![1] as AiCompleteInput).messages
    .map((message) => message.content)
    .join('\n');

describe('a video whose captions fail', () => {
  it('still sends its title and channel', async () => {
    await open();
    ext.world.transcriptFails = true;
    await ext.navigate(`/watch?v=${NEXT}`);
    await ext.wait(3000);
    expect(ext.panel().view.segments).toBeNull();
    expect(ext.panel().view.video).toBeNull();

    await practise();

    expect(sent()).toContain(`Title: title of ${NEXT}`);
    expect(sent()).toContain('Channel: c');
    expect(sent()).not.toContain('title of vidvidvid01');
  });

  it('never borrows the title of the video before', async () => {
    await open();
    ext.world.transcriptFails = true;
    ext.world.playerTitle = () => '';
    await ext.navigate(`/watch?v=${NEXT}`);
    await ext.wait(3000);

    await practise();

    expect(sent()).toContain('Title: (unknown)');
    expect(sent()).not.toContain('title of vidvidvid01');
  });

  it('takes a title the player learns late', async () => {
    await open();
    ext.world.transcriptFails = true;
    ext.world.playerTitle = () => '';
    await ext.navigate(`/watch?v=${NEXT}`);
    ext.world.playerTitle = (id) => `late title of ${id}`;
    await ext.wait(8000);

    await practise();

    expect(sent()).toContain(`Title: late title of ${NEXT}`);
  });
});

describe('while the captions load', () => {
  it('sends nothing and locks no chat', async () => {
    await open();
    ext.world.transcriptDelayMs = 6000;
    await ext.navigate(`/watch?v=${NEXT}`);
    expect(ext.panel().btw.practice.loading).toBe(true);

    await practise();

    expect(mocks.complete).not.toHaveBeenCalled();
    expect(ext.panel().btw.conversation.messages).toEqual([]);
    expect(ext.panel().btw.conversation.locked).toBe(false);

    await ext.wait(8000);
    expect(ext.panel().btw.practice.loading).toBe(false);
    await practise();
    expect(sent()).toContain(SEGMENTS[0]!.text);
  });
});
