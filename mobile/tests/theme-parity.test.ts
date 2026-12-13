import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SRC = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'src');
const ROOT = join(SRC, '..', '..');
const styles = readFileSync(join(SRC, 'styles.css'), 'utf8');
const extStyles = readFileSync(join(ROOT, 'app/sidepanel/style.css'), 'utf8');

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
    // Extension Button focus ring (spec §10 "Focus visible").
    expect(styles).toContain('.btn-press:focus-visible');
  });

  it('mirrors every token assignment in the extension stylesheet', () => {
    const assignments = (css: string): Set<string> => {
      const out = new Set<string>();
      for (const match of css.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+);/g)) {
        out.add(`${match[1]}:${match[2].trim().replace(/\s+/g, ' ')}`);
      }
      return out;
    };
    const mobile = assignments(styles);
    const missing = [...assignments(extStyles)].filter(
      (token) => !mobile.has(token),
    );
    expect(missing).toEqual([]);
  });

  it('keeps DictationCard WORD_CLASS identical to the extension WordDiff', () => {
    const wordClasses = (source: string): Record<string, string> => {
      const start = source.indexOf('WORD_CLASS');
      const block = source.slice(start, source.indexOf('};', start));
      const out: Record<string, string> = {};
      for (const kind of ['correct', 'near', 'missing', 'wrong']) {
        const match = block.match(new RegExp(`${kind}:\\s*'([^']*)'`));
        expect(match, kind).not.toBeNull();
        out[kind] = match?.[1] ?? '';
      }
      return out;
    };
    const mobile = wordClasses(
      readFileSync(join(SRC, 'screens/DictationCard.tsx'), 'utf8'),
    );
    const extension = wordClasses(
      readFileSync(join(ROOT, 'components/WordDiff.tsx'), 'utf8'),
    );
    expect(mobile).toEqual(extension);
  });

  it('screens use semantic tokens, not hand-rolled palettes', () => {
    const files = [
      ...walkTsx(join(SRC, 'screens')),
      ...walkTsx(join(SRC, 'app')),
    ];
    expect(files.length).toBeGreaterThan(0);
    const palette =
      /\b(?:slate|zinc|neutral|gray|orange|amber|yellow|green|emerald|teal|sky|blue|indigo|violet|purple|fuchsia|pink|rose|red|stone)-\d+\b/;
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).not.toMatch(palette);
      expect(source, file).not.toMatch(/\[#[0-9a-fA-F]{3,8}\]/);
      expect(source, file).not.toMatch(/\bbg-white\b/);
      // The watch overlay sits on video (Player) — the one place raw
      // white-on-black is intentional; everywhere else tokens rule.
      if (!file.endsWith('Player.tsx')) {
        expect(source, file).not.toMatch(/\btext-white\b/);
      }
    }
  });
});
