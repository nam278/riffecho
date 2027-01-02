// Shared by the promo scripts: arguments, paths, .env and the video script.
// Mirrors the VMS promo scripts/common.mjs layout.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PROMO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT = resolve(PROMO, '..');

export function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

export function parseArgs(argv, flags = [], options = [], needsSlug = true) {
  const args = { slug: undefined };
  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i];
    if (raw.startsWith('--') && flags.includes(raw.slice(2))) {
      args[raw.slice(2)] = true;
    } else if (raw.startsWith('--') && options.includes(raw.slice(2))) {
      const name = raw.slice(2);
      args[name] = argv[++i];
      if (args[name] === undefined) fail(`--${name} needs a value`);
    } else if (!raw.startsWith('--') && !args.slug) {
      args.slug = raw;
    } else {
      fail(`unknown argument: ${raw}`);
    }
  }
  if (args.slug && !/^[a-z0-9-]+$/.test(args.slug)) {
    fail(`"${args.slug}" is not a video name: use a-z, 0-9 and -`);
  }
  if (needsSlug && !args.slug) fail('missing <slug>, a folder name in videos/');
  return args;
}

/** A variable from the environment, else from .env. The environment is never changed. */
export function envReader(root = PROMO) {
  const file = join(root, '.env');
  const local = {};
  if (existsSync(file)) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (match) local[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2');
    }
  }
  return (name) => process.env[name] || local[name] || undefined;
}

export function paths(slug) {
  const work = join(PROMO, 'work', slug);
  return {
    root: PROMO,
    repo: ROOT,
    video: join(PROMO, 'videos', slug),
    work,
    media: join(work, 'media'),
    cache: join(work, 'cache'),
    profile: join(PROMO, '.profile'),
  };
}

export function loadScript(dir) {
  const file = join(dir, 'script.json');
  if (!existsSync(file)) fail(`${file} does not exist`);
  const script = JSON.parse(readFileSync(file, 'utf8'));
  if (!script.title || !Array.isArray(script.steps) || script.steps.length === 0) {
    fail(`${file} needs "title" and "steps"`);
  }
  const ids = new Set();
  for (const step of script.steps) {
    if (!/^[a-z0-9-]+$/.test(step.id ?? '') || ids.has(step.id)) {
      fail(`${file}: step ids must be unique slugs (a-z, 0-9, -)`);
    }
    if (!step.text?.trim()) fail(`${file}: step ${step.id} has no "text"`);
    ids.add(step.id);
  }
  return script;
}
