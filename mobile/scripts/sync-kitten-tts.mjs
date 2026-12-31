// Copies the shared Kitten TTS runtime/data/ORT assets from the repo root
// into mobile/public before Vite dev/build. The generated copy is gitignored
// so the ~26 MB of static assets live once in the repo.
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, '../../public/kitten-tts');
const target = resolve(here, '../public/kitten-tts');
if (!existsSync(source)) {
  console.error(`Missing shared Kitten TTS assets at ${source}`);
  process.exit(1);
}
rmSync(target, { recursive: true, force: true });
mkdirSync(dirname(target), { recursive: true });
cpSync(source, target, { recursive: true });
