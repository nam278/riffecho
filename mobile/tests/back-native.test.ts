import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const MOBILE_ROOT = resolve(__dirname, '..');
const SRC = join(MOBILE_ROOT, 'src');

function read(relativePath: string): string {
  return readFileSync(resolve(MOBILE_ROOT, relativePath), 'utf8');
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry) ? [path] : [];
  });
}

describe('Android back native wiring', () => {
  it('hands system back (button and either edge gesture) to window.__riffBack', () => {
    const activity = read(
      'android/app/src/main/java/com/riffecho/app/MainActivity.java',
    );
    expect(activity).toContain('OnBackPressedCallback');
    expect(activity).toContain('getOnBackPressedDispatcher().addCallback(');
    expect(activity).toContain('window.__riffBack');
    expect(activity).toContain('handleBack();');
    expect(activity.indexOf('drawBehindSystemBars();')).toBeLessThan(
      activity.indexOf('handleBack();'),
    );
    expect(activity).toContain('callback.setEnabled(false);');
    expect(activity).toContain('callback.setEnabled(true);');
  });

  it('disables the Capacitor App plugin back handler and has no legacy listeners', () => {
    const config = read('capacitor.config.ts');
    expect(config).toMatch(
      /App:\s*\{\s*disableBackButtonHandler:\s*true,?\s*\}/,
    );
    const offenders = sourceFiles(SRC).filter((path) =>
      readFileSync(path, 'utf8').includes("addListener('backButton'"),
    );
    expect(offenders).toEqual([]);
  });
});
