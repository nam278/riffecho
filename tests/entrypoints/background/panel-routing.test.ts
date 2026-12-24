/**
 * Which tab a panel drives: the in-page iframe its own host tab, the Chrome
 * side panel the active tab of its own window.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = (
  message: unknown,
  sender: unknown,
  sendResponse: (response: unknown) => void,
) => boolean | undefined;

const youtube = (id: number) => ({
  id,
  url: `https://www.youtube.com/watch?v=tab${id}`,
});
/** Window 1 is focused; window 2 is behind it. */
const windows: Record<number, ReturnType<typeof youtube>> = {
  1: youtube(11),
  2: youtube(22),
};

let listener: Listener;
let reached: number[];

beforeEach(async () => {
  vi.resetModules();
  reached = [];
  const noop = { addListener: vi.fn() };
  vi.stubGlobal('defineBackground', (main: () => void) => main());
  vi.stubGlobal('chrome', {
    sidePanel: { setPanelBehavior: async () => {} },
    storage: { onChanged: noop },
    runtime: {
      getURL: (path: string) => `chrome-extension://riff/${path}`,
      onMessage: {
        addListener: (added: Listener) => {
          listener = added;
        },
      },
    },
    tabs: {
      get: async (id: number) => youtube(id),
      query: async (query: { windowId?: number }) => [
        windows[query.windowId ?? 1],
      ],
      sendMessage: (
        tabId: number,
        _message: unknown,
        reply: (response: unknown) => void,
      ) => {
        reached.push(tabId);
        reply({ ok: true });
      },
    },
  });
  await import('@/entrypoints/background');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function send(message: object, sender: object): Promise<unknown> {
  return new Promise((resolve) => {
    listener(message, sender, resolve);
  });
}

const inPage = {
  url: 'chrome-extension://riff/sidepanel.html?surface=in-page',
  tab: { id: 22 },
};
const sidePanel = { url: 'chrome-extension://riff/sidepanel.html' };

describe('the tab a panel command reaches', () => {
  it('is the in-page panel’s own tab, whatever window has the focus', async () => {
    await send({ type: 'STOP' }, inPage);
    await send({ type: 'STOP', windowId: 1 }, inPage);

    expect(reached).toEqual([22, 22]);
  });

  it('is the active tab of the side panel’s own window', async () => {
    await send({ type: 'STOP', windowId: 2 }, sidePanel);

    expect(reached).toEqual([22]);
  });

  it('is the focused window’s tab for a sender that names none', async () => {
    await send({ type: 'STOP' }, sidePanel);

    expect(reached).toEqual([11]);
  });

  it('is not overridden by another extension page opened in a tab', async () => {
    await send(
      { type: 'STOP', tabId: 11 },
      { url: 'chrome-extension://riff/mic-permission.html', tab: { id: 99 } },
    );

    expect(reached).toEqual([11]);
  });
});
