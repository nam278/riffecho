import type { CapacitorConfig } from '@capacitor/cli';

const spikeServerUrl = process.env.SPIKE_SERVER_URL;
const allowSpikeServer = process.env.NODE_ENV === 'development';

/**
 * The iOS app serves its own `public` bundle from this loopback origin
 * (`AppDelegate.swift`). The YouTube IFrame rejects `capacitor://localhost`
 * with error 153, so the WebView must load from a real http origin.
 */
export const LOCAL_SERVER_ORIGIN = 'http://127.0.0.1:51823';

const config: CapacitorConfig = {
  appId: 'com.riffecho.app',
  appName: 'RiffEcho',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // The embedded loopback server is the production origin. A live-reload
    // server replaces it only when NODE_ENV=development at `cap sync` time,
    // and only that dev override enables `cleartext` (an Android-wide flag);
    // iOS loopback access is scoped by the ATS exception in Info.plist.
    ...(spikeServerUrl && allowSpikeServer
      ? { url: spikeServerUrl, cleartext: true }
      : { url: LOCAL_SERVER_ORIGIN }),
  },
  plugins: {
    // Android back (button + edge gesture) is routed through MainActivity →
    // window.__riffBack (app/back.ts); the plugin's own handler would swallow
    // the press once no Capacitor backButton listener is registered.
    App: {
      disableBackButtonHandler: true,
    },
    CapacitorHttp: {
      enabled: false,
    },
    SystemBars: {
      // Inject --safe-area-inset-* CSS vars from real insets (status
      // bar + cutout). MainActivity re-injects the same values because
      // the framework injection needs WebView >= 140; the stylesheet
      // maxes vars with env() (owner feedback 2026-12-13).
      insetsHandling: 'css',
      // Dark icons over the cream launch screen, whatever the device mode,
      // until the page asks for the app theme's own (both platforms).
      style: 'LIGHT',
    },
  },
};

export default config;
