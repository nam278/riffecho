import { afterEach, describe, expect, it, vi } from 'vitest';
import config, { LOCAL_SERVER_ORIGIN } from '../capacitor.config';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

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

  it('disables the Capacitor App back handler so MainActivity owns Android back', () => {
    expect(config.plugins?.App?.disableBackButtonHandler).toBe(true);
  });

  it('serves the bundle from the embedded loopback origin by default', () => {
    expect(config.server?.url).toBe(LOCAL_SERVER_ORIGIN);
    // cleartext is an unscoped Android-wide flag; only the dev override sets it.
    expect(config.server?.cleartext).toBeUndefined();
  });

  it('honors SPIKE_SERVER_URL only when NODE_ENV=development', async () => {
    vi.resetModules();
    vi.stubEnv('SPIKE_SERVER_URL', 'http://192.168.1.132:5173');
    vi.stubEnv('NODE_ENV', 'development');

    const dev = (await import('../capacitor.config')).default;

    expect(dev.server?.url).toBe('http://192.168.1.132:5173');
    expect(dev.server?.cleartext).toBe(true);
  });

  it('ignores SPIKE_SERVER_URL in a production sync', async () => {
    vi.resetModules();
    vi.stubEnv('SPIKE_SERVER_URL', 'http://192.168.1.132:5173');
    vi.stubEnv('NODE_ENV', 'production');

    const prod = (await import('../capacitor.config')).default;

    expect(prod.server?.url).toBe(LOCAL_SERVER_ORIGIN);
    expect(prod.server?.cleartext).toBeUndefined();
  });
});
