import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const SRC = new URL('../src', import.meta.url).pathname;
const styles = readFileSync(join(SRC, 'styles.css'), 'utf8');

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
    for (const skin of ['studio', 'notebook', 'editorial', 'cassette']) {
      expect(styles).toContain(`[data-theme-style="${skin}"] {`);
      expect(styles).toContain(`[data-theme-style="${skin}"].dark {`);
    }
    // One anchor token per skin (light bg) so a dropped block fails here.
    expect(styles).toContain('--background: oklch(0.954 0.013 82.4)'); // studio
    expect(styles).toContain('--background: oklch(0.973 0.018 89.4)'); // notebook
    expect(styles).toContain('--background: oklch(0.985 0.003 106.4)'); // editorial
    expect(styles).toContain('--background: oklch(0.92 0.042 83.9)'); // cassette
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
    const dirs = ['screens', 'app'];
    const files: string[] = [];
    for (const dir of dirs) {
      for (const name of readdirSync(join(SRC, dir))) {
        if (name.endsWith('.tsx')) files.push(join(SRC, dir, name));
      }
    }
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
