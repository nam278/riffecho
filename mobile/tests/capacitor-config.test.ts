import { describe, expect, it } from 'vitest';
import config from '../capacitor.config';

describe('capacitor config', () => {
  it('points at the mobile app and the dist bundle', () => {
    expect(config.appId).toBe('com.riffecho.app');
    expect(config.webDir).toBe('dist');
  });

  it('keeps the default iOS scheme', () => {
    // WKWebView already handles http/https; setting iosScheme to https gives a
    // blank WebView on Capacitor 9 / iOS 27.2.
    expect(config.server?.iosScheme).toBeUndefined();
  });

  it('does not patch global fetch', () => {
    expect(config.plugins?.CapacitorHttp?.enabled).toBe(false);
  });

  it('never ships a dev server URL by default', () => {
    expect(config.server?.url).toBeUndefined();
    expect(config.server?.cleartext).toBeUndefined();
  });
});
