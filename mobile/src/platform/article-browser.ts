/**
 * TS wrapper for the in-repo `ArticleBrowser` Capacitor plugin
 * (#218, mobile spec §6.10): the SECOND native WebView that shows
 * the original article page inside the React host's frame. The
 * bridge WebView is never navigated to an article URL.
 *
 * `open` sizes the native view into the host container rect (CSS px
 * relative to the bridge viewport) with the React header visible;
 * `setVisible` hides it (`isHidden` / `INVISIBLE`, view stays in the
 * hierarchy — never removed) while a React sheet sits above it, so
 * page state and scroll survive a lookup round-trip. Just before
 * hiding, `captureSnapshot` grabs a JPEG of the visible page so the
 * host can crossfade it in behind the sheet instead of a blank
 * container; it resolves empty/null on any failure. Injected page
 * scripts are TS string builders (`state/article-inject`) evaluated
 * through `evaluate`; their bridge messages surface as
 * `wordTap` / `paragraphs` / `paragraphAction` events beside the
 * navigation events. Unknown page message types are dropped by the
 * native side, exactly as before.
 *
 * Off-native (browser dev, unit tests) `open` rejects as
 * unavailable so the host shows its failed state, and every other
 * call is a harmless no-op.
 */
import {
  Capacitor,
  registerPlugin,
  type PluginListenerHandle,
} from '@capacitor/core';

/** Host container rect in CSS px, bridge-viewport relative. */
export type ArticleFrame = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ArticleBrowserEventMap = {
  wordTap: { word: string };
  urlChanged: { url: string; title: string };
  pageLoaded: { url: string; title: string };
  loadFailed: { url: string; error: string };
  canGoBackChanged: { canGoBack: boolean };
  paragraphs: { paragraphs: unknown };
  paragraphAction: { action: string; index: number; text: string };
  pageBackground: { color: string };
};

export type ArticleBrowserEventName =
  keyof ArticleBrowserEventMap;

interface ArticleBrowserPlugin {
  open(options: {
    url: string;
    frame: ArticleFrame;
  }): Promise<{ canGoBack: boolean }>;
  close(): Promise<void>;
  goBack(): Promise<{ canGoBack: boolean }>;
  resize(options: { frame: ArticleFrame }): Promise<void>;
  setVisible(options: {
    visible: boolean;
    fadeMs?: number;
  }): Promise<void>;
  captureSnapshot(): Promise<{ dataUrl: string | null }>;
  evaluate(options: { script: string }): Promise<void>;
  openSystemBrowser(options: { url: string }): Promise<void>;
  addListener(
    eventName: 'wordTap',
    listener: (event: ArticleBrowserEventMap['wordTap']) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'urlChanged',
    listener: (event: ArticleBrowserEventMap['urlChanged']) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'pageLoaded',
    listener: (event: ArticleBrowserEventMap['pageLoaded']) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'loadFailed',
    listener: (event: ArticleBrowserEventMap['loadFailed']) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'canGoBackChanged',
    listener: (event: ArticleBrowserEventMap['canGoBackChanged']) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'paragraphs',
    listener: (event: ArticleBrowserEventMap['paragraphs']) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'paragraphAction',
    listener: (event: ArticleBrowserEventMap['paragraphAction']) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'pageBackground',
    listener: (event: ArticleBrowserEventMap['pageBackground']) => void,
  ): Promise<PluginListenerHandle>;
}

const nativePlugin = registerPlugin<ArticleBrowserPlugin>('ArticleBrowser');

export class ArticleBrowserUnavailableError extends Error {
  readonly code = 'unavailable' as const;

  constructor() {
    super('ArticleBrowser plugin is not available on this platform');
    this.name = 'ArticleBrowserUnavailableError';
  }
}

export function isArticleBrowserAvailable(): boolean {
  return Capacitor.isNativePlatform();
}

function assertNative(): void {
  if (!isArticleBrowserAvailable()) {
    throw new ArticleBrowserUnavailableError();
  }
}

export async function openArticleBrowser(options: {
  url: string;
  frame: ArticleFrame;
}): Promise<{ canGoBack: boolean }> {
  assertNative();
  return nativePlugin.open(options);
}

export async function closeArticleBrowser(): Promise<void> {
  if (!isArticleBrowserAvailable()) return;
  await nativePlugin.close();
}

export async function goBackArticleBrowser(): Promise<{
  canGoBack: boolean;
}> {
  if (!isArticleBrowserAvailable()) return { canGoBack: false };
  return nativePlugin.goBack();
}

export async function resizeArticleBrowser(
  frame: ArticleFrame,
): Promise<void> {
  if (!isArticleBrowserAvailable()) return;
  await nativePlugin.resize({ frame });
}

export async function setArticleBrowserVisible(
  visible: boolean,
  fadeMs = 0,
): Promise<void> {
  if (!isArticleBrowserAvailable()) return;
  await nativePlugin.setVisible({ visible, fadeMs });
}

/**
 * Best-effort JPEG snapshot of the article WebView's visible page,
 * taken while it is still shown (before a React sheet hides it) so
 * the host can paint the page behind the sheet instead of a blank
 * container. Resolves `null` on every failure path — non-native,
 * missing plugin/view, native error (native resolves empty, and a
 * rejection is swallowed here too) — and never throws: a snapshot
 * must never block or break hiding the WebView.
 */
export async function captureArticleSnapshot(): Promise<string | null> {
  if (!isArticleBrowserAvailable()) return null;
  try {
    const result = await nativePlugin.captureSnapshot();
    const dataUrl = result?.dataUrl;
    return typeof dataUrl === 'string' && dataUrl.length > 0
      ? dataUrl
      : null;
  } catch {
    return null;
  }
}

export async function evaluateArticleScript(script: string): Promise<void> {
  if (!isArticleBrowserAvailable()) return;
  await nativePlugin.evaluate({ script });
}

/**
 * When the article surface has failed to load: hand the URL to the
 * system browser natively (never `window.open` in the bridge).
 */
export async function openArticleInSystemBrowser(url: string): Promise<void> {
  if (!isArticleBrowserAvailable()) {
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener');
    }
    return;
  }
  await nativePlugin.openSystemBrowser({ url });
}

export async function addArticleBrowserListener<E extends ArticleBrowserEventName>(
  eventName: E,
  listener: (event: ArticleBrowserEventMap[E]) => void,
): Promise<PluginListenerHandle> {
  if (!isArticleBrowserAvailable()) {
    return { remove: async () => undefined };
  }
  // The overload set above pins each event's payload type; the wide
  // call needs one cast through the wordTap signature shape.
  return (
    nativePlugin.addListener as (
      name: E,
      fn: (event: ArticleBrowserEventMap[E]) => void,
    ) => Promise<PluginListenerHandle>
  )(eventName, listener);
}
