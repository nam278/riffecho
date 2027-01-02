#!/usr/bin/env node
// Writes the Vietnamese narration of the full tour into media/voice-<id>.wav.
//   node scripts/voice.mjs [--dry-run] [--force] [--provider gemini|say|silent]
//
// Reads videos/<slug>/script.json (title, duration, voice, style, steps with
// start/text) and GEMINI_API_KEY from the environment or promo/.env. Answers
// are cached by content in work/voice/cache, so editing one line only
// regenerates that line. The slug defaults to full.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROMO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const option = (name) => {
  const index = args.indexOf(`--${name}`);
  if (index < 0) return undefined;
  const value = args[index + 1];
  if (value === undefined) fail(`--${name} needs a value`);
  return value;
};

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

function envReader() {
  const file = join(PROMO, '.env');
  const local = {};
  if (existsSync(file)) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (match) local[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2');
    }
  }
  return (name) => process.env[name] || local[name] || undefined;
}

const slug = option('slug') ?? 'full';
const scriptPath = join(PROMO, 'videos', slug, 'script.json');
if (!existsSync(scriptPath)) fail(`${scriptPath} does not exist`);
const script = JSON.parse(readFileSync(scriptPath, 'utf8'));
if (!Array.isArray(script.steps) || script.steps.length === 0) {
  fail(`${scriptPath} needs "steps"`);
}
if (!(script.duration > 0)) fail(`${scriptPath} needs "duration"`);
const lead = script.lead ?? 0.3;
const tail = script.tail ?? 0.35;

const env = envReader();
const rawKey = env('GEMINI_API_KEY')?.trim();
const key = rawKey && !rawKey.startsWith('replace-with') ? rawKey : undefined;
const provider =
  option('provider') ?? (key ? 'gemini' : process.platform === 'darwin' ? 'say' : 'silent');
if (!['gemini', 'say', 'silent'].includes(provider)) {
  fail(`unknown provider "${provider}": use gemini, say or silent`);
}
if (provider === 'gemini' && !key) {
  fail('--provider gemini needs GEMINI_API_KEY: copy .env.example to .env and put your Google AI Studio key in it');
}
if (provider === 'say' && process.platform !== 'darwin') fail('--provider say needs macOS');

const model =
  provider === 'gemini' ? (env('GEMINI_TTS_MODEL') ?? script.model ?? 'gemini-3.8-flash-tts') : provider;
const voice =
  provider === 'gemini'
    ? (script.voice ?? env('GEMINI_TTS_VOICE') ?? 'Charon')
    : provider === 'say'
      ? 'Linh'
      : '';
const style = provider === 'gemini' ? (script.style ?? '') : '';
const baseUrl = (env('GEMINI_BASE_URL') ?? 'https://generativelanguage.googleapis.com/v1beta').replace(
  /\/$/,
  '',
);

console.log(
  {
    gemini: `voice: gemini (${model}, ${voice})`,
    say: 'voice: macOS say -v Linh -- DRAFT voice, set GEMINI_API_KEY for the real one',
    silent: 'voice: silent -- DRAFT without audio, durations are estimated from the text',
  }[provider],
);

const redact = (text) => (key ? String(text).replaceAll(key, '***') : String(text));
const stripTags = (text) =>
  text
    .replace(/<[^<>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Seconds of a PCM WAV; throws when it is not one or has no sound. */
function wavSeconds(buffer) {
  if (buffer.length < 12 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('the audio is not a WAV file');
  }
  let bytesPerSecond = 0;
  for (let at = 12; at + 8 <= buffer.length; ) {
    const id = buffer.toString('ascii', at, at + 4);
    const size = buffer.readUInt32LE(at + 4);
    if (id === 'fmt ') bytesPerSecond = buffer.readUInt32LE(at + 16);
    if (id === 'data') {
      const seconds = Math.min(size, buffer.length - at - 8) / bytesPerSecond;
      if (!(seconds > 0 && Number.isFinite(seconds))) break;
      return seconds;
    }
    at += 8 + size + (size % 2);
  }
  throw new Error('the WAV has no audio');
}

async function gemini(text) {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(`${baseUrl}/interactions`, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        input: [
          {
            type: 'user_input',
            content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style }] }],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: { speech_config: [{ voice }] },
      }),
    });
    const body = await response.text();
    if (response.ok) {
      const audio = JSON.parse(body)
        .steps?.filter((step) => step.type === 'model_output')
        .flatMap((step) => step.content ?? [])
        .filter((part) => part.type === 'audio' && part.data)
        .at(-1);
      if (!audio) throw new Error('the response has no audio');
      return Buffer.from(audio.data, 'base64');
    }
    if ((response.status === 429 || response.status >= 500) && attempt < 3) {
      await new Promise((done) => setTimeout(done, 500 * 2 ** attempt));
      continue;
    }
    let message = body.slice(0, 500);
    try {
      message = JSON.parse(body).error.message;
    } catch {}
    throw new Error(`Gemini API ${response.status}: ${message}`);
  }
}

async function speak(text, file) {
  // Written beside the cache entry and renamed, so a broken answer is never cached.
  const part = file.replace(/\.wav$/, '.part.wav');
  try {
    if (provider === 'say') {
      execFileSync('say', ['-v', voice, '-o', part, '--data-format=LEI16@24000', '--', stripTags(text)]);
    } else {
      writeFileSync(part, await gemini(text));
    }
    wavSeconds(readFileSync(part));
    renameSync(part, file);
  } finally {
    rmSync(part, { force: true });
  }
}

const work = join(PROMO, 'work/voice');
const cache = join(work, 'cache');
const media = join(PROMO, 'media');
const steps = script.steps.map((step, index) => {
  if (!/^[a-z0-9-]+$/.test(step.id ?? '')) fail(`bad step id "${step.id}"`);
  if (!(step.text ?? '').trim()) fail(`step ${step.id} has no "text"`);
  if (!(step.start >= 0)) fail(`step ${step.id} has no "start"`);
  const next = script.steps[index + 1]?.start ?? script.duration;
  const sceneSeconds = next - step.start;
  const maxSeconds = sceneSeconds - lead - tail;
  const hash = createHash('sha256')
    .update(JSON.stringify([provider, model, voice, style, step.text]))
    .digest('hex')
    .slice(0, 16);
  return {
    ...step,
    sceneSeconds,
    maxSeconds,
    cached: join(cache, `${hash}.wav`),
    file: `voice-${step.id}.wav`,
  };
});

if (has('--dry-run')) {
  for (const step of steps) {
    const state =
      provider === 'silent'
        ? 'no audio'
        : provider === 'say'
          ? !has('--force') && existsSync(step.cached)
            ? 'cached'
            : 'would generate'
          : !has('--force') && existsSync(step.cached)
            ? 'cached'
            : 'would generate';
    console.log(`  ${step.id}: ${state} (max ${step.maxSeconds.toFixed(2)} s)`);
  }
  process.exit(0);
}

mkdirSync(cache, { recursive: true });
mkdirSync(media, { recursive: true });

const result = [];
let tooLong = false;
try {
  for (const step of steps) {
    let seconds;
    if (provider === 'silent') {
      seconds = Math.max(1.2, [...stripTags(step.text)].length / 17);
      result.push({ id: step.id, file: null, start: step.start + lead, seconds, text: step.text });
    } else {
      const reuse = !has('--force') && existsSync(step.cached);
      if (!reuse) await speak(step.text, step.cached);
      copyFileSync(step.cached, join(media, step.file));
      seconds = wavSeconds(readFileSync(step.cached));
      result.push({
        id: step.id,
        file: step.file,
        start: step.start + lead,
        seconds,
        text: step.text,
      });
    }
    const fits = seconds <= step.maxSeconds;
    if (!fits) tooLong = true;
    console.log(
      `  ${step.id}: ${seconds.toFixed(2)} s / ${step.maxSeconds.toFixed(2)} s max` +
        `${fits ? '' : '  TOO LONG — shorten the text'}${provider === 'gemini' && existsSync(step.cached) ? '' : ''}`,
    );
  }
} catch (error) {
  fail(redact(error.cause?.message ? `${error.message}: ${error.cause.message}` : error.message));
}

writeFileSync(
  join(work, 'manifest.json'),
  `${JSON.stringify({ provider, model, voice, style, lead, steps: result }, null, 2)}\n`,
);
if (tooLong) fail('one or more voice lines do not fit their scene; shorten the text in videos/<slug>/script.json');
console.log(`wrote ${result.length} voice files and work/voice/manifest.json`);
