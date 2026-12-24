// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }
/** What the MAIN world says of the video on the page. */
import { describe, expect, it, vi } from 'vitest';

import { createPlayerDataRequest, readPlayerDataReply } from '@/lib/player-relay';

describe('the title of the video', () => {
  it('is empty rather than the page title, which may be the last video’s', async () => {
    vi.stubGlobal('defineContentScript', (definition: unknown) => definition);
    const script = (await import('@/entrypoints/youtube-main.content'))
      .default as unknown as { main(): void };
    script.main();
    document.title = 'The video before - YouTube';
    const reply = vi.spyOn(window, 'postMessage').mockImplementation(() => {});

    window.dispatchEvent(
      new MessageEvent('message', {
        source: window as unknown as Window,
        data: createPlayerDataRequest('1'),
      }),
    );

    expect(readPlayerDataReply(reply.mock.calls[0]![0])?.metadata.title).toBe('');
  });
});
