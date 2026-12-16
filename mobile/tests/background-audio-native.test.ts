import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const MOBILE_ROOT = resolve(__dirname, '..');

function read(relativePath: string): string {
  return readFileSync(resolve(MOBILE_ROOT, relativePath), 'utf8');
}

describe('background audio native wiring', () => {
  it('declares iOS audio background mode and uses the playback session category', () => {
    const plist = read('ios/App/App/Info.plist');
    expect(plist).toContain('<key>UIBackgroundModes</key>');
    expect(plist).toMatch(/<key>UIBackgroundModes<\/key>\s*<array>\s*<string>audio<\/string>/);
    const swift = read(
      'plugins/background-audio/ios/Sources/BackgroundAudioPlugin/BackgroundAudioPlugin.swift',
    );
    expect(swift).toContain('import AVFoundation');
    expect(swift).toContain('session.setCategory(.playback');
    expect(swift).toContain('session.setActive(true)');
  });

  it('declares Android mediaPlayback foreground service permissions, type and service', () => {
    const manifest = read(
      'plugins/background-audio/android/src/main/AndroidManifest.xml',
    );
    expect(manifest).toContain('android.permission.FOREGROUND_SERVICE"');
    expect(manifest).toContain(
      'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    );
    expect(manifest).toContain('android.permission.POST_NOTIFICATIONS');
    expect(manifest).toContain('android.permission.WAKE_LOCK');
    expect(manifest).toContain('android:foregroundServiceType="mediaPlayback"');
    expect(manifest).toContain('BackgroundAudioService');
  });

  it('keeps the Android WebView page visible while the background-audio service is active', () => {
    const mainActivity = read(
      'android/app/src/main/java/com/riffecho/app/MainActivity.java',
    );
    expect(mainActivity).toContain('protected void load()');
    expect(
      mainActivity.indexOf('replaceWithBackgroundAudioWebView()'),
    ).toBeLessThan(mainActivity.indexOf('super.load()'));

    const webView = read(
      'android/app/src/main/java/com/riffecho/app/BackgroundAudioWebView.java',
    );
    expect(webView).toContain('extends CapacitorWebView');
    expect(webView).toContain('dispatchWindowVisibilityChanged');
    expect(webView).toContain('onWindowVisibilityChanged');
    expect(webView).toContain('BackgroundAudioService.isActive()');
    expect(webView).toContain('addActiveChangedListener');

    const service = read(
      'plugins/background-audio/android/src/main/java/com/riffecho/app/backgroundaudio/BackgroundAudioService.java',
    );
    expect(service).toContain('addActiveChangedListener');
    expect(service).toContain('setActive(true)');
    expect(service).toContain('setActive(false)');
    expect(webView).toContain('syncVisibility()');
  });

  it('ships the local plugin dependency and native plugin registration', () => {
    const pkg = JSON.parse(read('package.json')) as {
      dependencies: Record<string, string>;
    };
    expect(pkg.dependencies['riffecho-background-audio']).toBe(
      'file:plugins/background-audio',
    );
    expect(read('android/capacitor.settings.gradle')).toContain(
      'riffecho-background-audio',
    );
    expect(read('ios/App/CapApp-SPM/Package.swift')).toContain(
      'RiffechoBackgroundAudio',
    );
  });
});
