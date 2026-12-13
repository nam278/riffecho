/**
 * ArticleBrowser TS wrapper gating (#218): on web/dev (no native
 * Capacitor platform) the second-WebView plugin does not exist —
 * `open` rejects as unavailable so the host shows its failed
 * state, while lifecycle calls stay harmless no-ops.
 */
import { describe, expect, it } from 'vitest';

import {
  addArticleBrowserListener,
  ArticleBrowserUnavailableError,
  captureArticleSnapshot,
  closeArticleBrowser,
  evaluateArticleScript,
  goBackArticleBrowser,
  isArticleBrowserAvailable,
  openArticleBrowser,
  openArticleInSystemBrowser,
  resizeArticleBrowser,
  setArticleBrowserVisible,
} from '@/platform/article-browser';

const FRAME = { x: 0, y: 120, width: 390, height: 640 };

describe('article browser wrapper on a non-native platform', () => {
  it('reports unavailable outside Capacitor native', () => {
    expect(isArticleBrowserAvailable()).toBe(false);
  });

  it('rejects open as unavailable instead of navigating the bridge', async () => {
    await expect(
      openArticleBrowser({ url: 'https://example.com/a', frame: FRAME }),
    ).rejects.toBeInstanceOf(ArticleBrowserUnavailableError);
  });

  it('keeps lifecycle calls harmless no-ops', async () => {
    await expect(closeArticleBrowser()).resolves.toBeUndefined();
    await expect(resizeArticleBrowser(FRAME)).resolves.toBeUndefined();
    await expect(
      setArticleBrowserVisible(false),
    ).resolves.toBeUndefined();
    await expect(
      evaluateArticleScript('return 1'),
    ).resolves.toBeUndefined();
    await expect(goBackArticleBrowser()).resolves.toEqual({
      canGoBack: false,
    });
  });

  it('resolves a null snapshot outside native instead of throwing', async () => {
    await expect(captureArticleSnapshot()).resolves.toBeNull();
  });

  it('returns an inert listener handle', async () => {
    const handle = await addArticleBrowserListener('wordTap', () => undefined);
    await expect(handle.remove()).resolves.toBeUndefined();
  });

  it('returns an inert listener handle for paragraphAction (#221)', async () => {
    const handle = await addArticleBrowserListener(
      'paragraphAction',
      () => undefined,
    );
    await expect(handle.remove()).resolves.toBeUndefined();
  });

  it('opens the system browser without throwing', async () => {
    await expect(
      openArticleInSystemBrowser('https://example.com/a'),
    ).resolves.toBeUndefined();
  });
});
