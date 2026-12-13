import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SRC = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'src');
const styles = readFileSync(join(SRC, 'styles.css'), 'utf8');

function walkTsx(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkTsx(path));
    else if (entry.name.endsWith('.tsx')) out.push(path);
  }
  return out;
}

describe('extension theme parity (mobile styles.css mirrors app/sidepanel/style.css)', () => {
  it('bundles the extension fonts (Nunito Variable + Bangers)', () => {
    expect(styles).toContain('@import "@fontsource-variable/nunito"');
    expect(styles).toContain('@import "@fontsource/bangers/400.css"');
    expect(styles).toContain('--font-sans: "Nunito Variable"');
    expect(styles).toContain('--font-display: "Bangers"');
  });

  it('ships all five skins with light + dark token blocks', () => {
    // Comic is the :root/.dark pair; the other skins are attribute blocks.
    expect(styles).toContain('--background: oklch(0.982 0.017 92)');
    expect(styles).toContain('--background: oklch(0.16 0.01 260)');
    for (const skin of ['studio', 'notebook', 'editorial', 'cassette']) {
      expect(styles).toContain(`[data-theme-style="${skin}"] {`);
      expect(styles).toContain(`[data-theme-style="${skin}"].dark {`);
    }
    // One anchor token per skin per mode (light bg / dark bg) so a dropped
    // block fails here, plus the per-skin radius.
    expect(styles).toContain('--background: oklch(0.954 0.013 82.4)'); // studio light
    expect(styles).toContain('--background: oklch(0.196 0 89.9)'); // studio dark
    expect(styles).toContain('--radius: 0.375rem');
    expect(styles).toContain('--background: oklch(0.973 0.018 89.4)'); // notebook light
    expect(styles).toContain('--background: oklch(0.253 0.011 156.3)'); // notebook dark
    expect(styles).toContain('--radius: 0.25rem');
    expect(styles).toContain('--background: oklch(0.985 0.003 106.4)'); // editorial light
    expect(styles).toContain('--background: oklch(0.182 0 89.9)'); // editorial dark
    expect(styles).toContain('--radius: 0rem');
    expect(styles).toContain('--background: oklch(0.92 0.042 83.9)'); // cassette light
    expect(styles).toContain('--background: oklch(0.257 0.017 50.7)'); // cassette dark
    expect(styles).toContain('--radius: 0.5rem');
  });

  it('keeps the extension structural skin rules', () => {
    expect(styles).toContain('[class*="border-2"]');
    expect(styles).toContain('[class*="shadow-["]');
    expect(styles).toContain('[data-skin-surface]');
    expect(styles).toContain('.comic-panel');
    expect(styles).toContain('.comic-title');
    expect(styles).toContain('.btn-press');
  });

  it('screens use semantic tokens, not hand-rolled palettes', () => {
    const files = [
      ...walkTsx(join(SRC, 'screens')),
      ...walkTsx(join(SRC, 'app')),
    ];
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).not.toMatch(/\b(?:stone|amber|red)-\d+/);
      expect(source, file).not.toMatch(/\bbg-white\b/);
      // The watch overlay sits on video (Player) — the one place raw
      // white-on-black is intentional; everywhere else tokens rule.
      if (!file.endsWith('Player.tsx')) {
        expect(source, file).not.toMatch(/\btext-white\b/);
      }
    }
  });
});
