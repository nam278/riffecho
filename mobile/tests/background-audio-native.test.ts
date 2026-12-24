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

  it('keeps a clock for the sleep timer, and background time over a gap', () => {
    const swift = read(
      'plugins/background-audio/ios/Sources/BackgroundAudioPlugin/BackgroundAudioPlugin.swift',
    );
    const java = read(
      'plugins/background-audio/android/src/main/java/com/riffecho/app/backgroundaudio/BackgroundAudioPlugin.java',
    );
    for (const name of ['setDeadline', 'clearDeadline', 'hold']) {
      expect(swift).toContain(`CAPPluginMethod(name: "${name}"`);
      expect(java).toMatch(new RegExp(`public void ${name}\\(PluginCall`));
    }
    expect(swift).toContain('notifyListeners("deadline"');
    expect(java).toContain('notifyListeners("deadline"');
    // Out of sight and unanswered, the app pauses the video itself.
    expect(swift).toContain('pauseAllMediaPlayback');
    expect(java).toContain('BackgroundAudioService.requestStop(');
    expect(swift).toContain('beginBackgroundTask');
    expect(swift).toContain('endBackgroundTask');
  });

  it('renames a running service without starting it again, and stops no earlier than its start', () => {
    const base =
      'plugins/background-audio/android/src/main/java/com/riffecho/app/backgroundaudio';
    const plugin = read(`${base}/BackgroundAudioPlugin.java`);
    const service = read(`${base}/BackgroundAudioService.java`);

    expect(plugin).toContain('BackgroundAudioService.rename(');
    expect(plugin).toContain('BackgroundAudioService.requestStop(');
    expect(plugin).not.toMatch(/\.stopService\(/);
    expect(service).toMatch(/\.notify\(NOTIFICATION_ID/);
    // A stop owed by one start does not take a later one with it.
    expect(service).toContain('stopSelf(startId)');
    // Start, start, stop: owed until the last start has been answered.
    expect(service).toContain('pendingStarts += 1;');
    expect(service).toMatch(/if \(pendingStarts == 0\) stopAsked = false;/);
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
