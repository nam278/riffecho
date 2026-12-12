import type { CapacitorConfig } from '@capacitor/cli';

const spikeServerUrl = process.env.SPIKE_SERVER_URL;

const config: CapacitorConfig = {
  appId: 'com.riffecho.app',
  appName: 'RiffEcho',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // Dev-only fallback for the P0 origin check. Capacitor documents
    // `server.url` for live reload; production must not set it.
    ...(spikeServerUrl ? { url: spikeServerUrl, cleartext: true } : {}),
  },
  plugins: {
    CapacitorHttp: {
      enabled: false,
    },
  },
};

export default config;
