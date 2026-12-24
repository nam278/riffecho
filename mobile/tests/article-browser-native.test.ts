/**
 * The iOS article plugin's load failures (mobile spec §6.10). WebKit reports
 * NSURLErrorCancelled when another navigation replaces an unfinished load
 * (Back, or a link tapped while the page still loads). That is not a failed
 * page. Android's WebView keeps its own ERR_ABORTED to itself. Source pin,
 * like the background-audio native wiring test.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const swift = readFileSync(
  resolve(
    __dirname,
    '..',
    'plugins/article-browser/ios/Sources/ArticleBrowserPlugin/ArticleBrowserPlugin.swift',
  ),
  'utf8',
);

describe('article browser load failures on iOS', () => {
  const body =
    /private func notifyLoadFailed\([\s\S]*?\n {4}\}/.exec(swift)?.[0] ?? '';

  it('does not report a replaced load as a failed page', () => {
    const guard = body.indexOf('code == NSURLErrorCancelled');
    expect(guard).toBeGreaterThan(-1);
    expect(body).toContain('domain == NSURLErrorDomain');
    expect(body).toMatch(
      /if webView\.isLoading \{\s*notifyCanGoBack\(webView\)\s*return/,
    );
    expect(guard).toBeLessThan(body.indexOf('notifyListeners("loadFailed"'));
  });

  it('reports a restored page that never finished as loaded, so it gets its chips', () => {
    // WebKit brings such a page back with didCommit + cancelled, no didFinish.
    expect(body).toMatch(
      /if webView\.backForwardList\.currentItem != nil \{\s*notifyPageLoaded\(webView\)\s*return/,
    );
    expect(swift).toMatch(/didFinish navigation: WKNavigation!\) \{\s*notifyPageLoaded\(webView\)/);
  });

  it('sends both failure callbacks through that check', () => {
    expect(swift.match(/notifyLoadFailed\(webView, error: error\)/g)).toHaveLength(2);
    expect(swift.match(/notifyListeners\("loadFailed"/g)).toHaveLength(1);
  });
});
