// kitten-tts-2-browser: the small Kitten TTS 2 models (Nano, Pico, Mini) in a web page.
//
// Unofficial. The models are KittenML's (Apache-2.0) and are fetched from their Hugging Face repositories at
// run time; the synthesis recipe below follows kittenml 0.9.8 (kittentts2_tiny/model.py, Apache-2.0):
// tokens [0] + phonemes + [10] + [0], one style row per input length, the end token's frames cut, 5 ms
// fades, 0.15 s of silence between chunks.

import { SpacyEnglish } from './spacy_en.js';
import { EnglishG2P, Fallback, Frontend } from './english.js';
import { TinyBart } from './bart.js';
import { readSafetensors } from './safetensors.js';
import { readNpz } from './npz.js';
import { encodeWav } from './wav.js';

export { encodeWav };
export const VERSION = '0.1.0';
export const ORT_VERSION = '1.31.1';

/** The model repositories, each pinned to the revision this library was tested with. */
export const MODELS = {
  nano: { repo: 'KittenML/kitten-tts-2-nano', revision: '0843ae614780b04e4260c91b601e374c4b81250d' },
  pico: { repo: 'KittenML/kitten-tts-2-pico', revision: 'a5632deac7d92f6178db814d933eba746a97f2dc' },
  mini: { repo: 'KittenML/kitten-tts-2-mini', revision: '8e89ae2a718ee4bb893c67d67657e520e6112faf' },
};

const SAMPLE_RATE = 24000;
const GAP_S = 0.15;
const END_TOKEN = 10;
const CACHE_NAME = 'kitten-tts-2-browser-v1';
const DATA_BASE = new URL('../data/', import.meta.url).href;
const ORT_BASE = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;

/** Python's round(): halves go to the even neighbour. */
function pyRound(x) {
  const floor = Math.floor(x);
  const diff = x - floor;
  if (diff < 0.5) return floor;
  if (diff > 0.5) return floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
}

async function openCache(option) {
  if (option === false || typeof caches === 'undefined') return null;
  try {
    return await caches.open(typeof option === 'string' ? option : CACHE_NAME);
  } catch {
    return null;                       // no Cache Storage here (an insecure origin, a private window)
  }
}

/** Fetch one file as bytes, through Cache Storage where there is one, reporting progress. */
async function fetchBytes(url, { store, fetchImpl, onProgress, label }) {
  const report = (loaded, total) => onProgress?.({ stage: 'download', file: label, url, loaded, total });
  let response = store ? await store.match(url).catch(() => undefined) : undefined;
  const cached = Boolean(response);
  if (!response) {
    response = await fetchImpl(url);
    if (!response.ok) throw new Error(`kitten-tts-2-browser: ${response.status} for ${url}`);
  }
  const encoded = response.headers.get('content-encoding');
  const total = encoded ? 0 : Number(response.headers.get('content-length')) || 0;
  let bytes;
  if (response.body && onProgress && !cached) {
    const reader = response.body.getReader();
    const parts = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      loaded += value.length;
      report(loaded, total);
    }
    bytes = new Uint8Array(loaded);
    let at = 0;
    for (const part of parts) {
      bytes.set(part, at);
      at += part.length;
    }
  } else {
    bytes = new Uint8Array(await response.arrayBuffer());
    report(bytes.length, bytes.length);
  }
  if (store && !cached) {
    // a full or unavailable cache only costs the next visit a download
    await store.put(url, new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } })).catch(() => {});
  }
  return bytes;
}

const asJson = (bytes) => JSON.parse(new TextDecoder().decode(bytes));

async function loadRuntime(options) {
  if (options.ort) return options.ort;
  const base = options.ortBase ?? ORT_BASE;
  const ort = await import(/* webpackIgnore: true */ /* @vite-ignore */ `${base}ort.wasm.min.mjs`);
  ort.env.wasm.wasmPaths = base;
  return ort;
}

export class KittenTTS2 {
  /**
   * Download (or take from the browser's cache) a model, its voices and the text front end, and get them
   * ready to speak.
   *
   * @param {object} [options]
   * @param {'nano'|'pico'|'mini'} [options.model='nano']
   * @param {'int8'|'int4'} [options.weights='int8']   int4 is about half the download
   * @param {number} [options.threads]                 WebAssembly threads (needs a cross-origin isolated page)
   * @param {object} [options.ort]                     an onnxruntime-web module you imported yourself
   * @param {string} [options.ortBase]                 where to import onnxruntime-web from instead of jsDelivr
   * @param {string} [options.modelBase]               the model repository's files, instead of Hugging Face
   * @param {string} [options.dataBase]                this library's data/ folder, if you host it elsewhere
   * @param {boolean|string} [options.cache=true]      keep the files in Cache Storage (a string names the cache)
   * @param {(url: string) => Promise<Response>} [options.fetch]
   * @param {(p: {stage: string, file?: string, loaded?: number, total?: number}) => void} [options.onProgress]
   * @returns {Promise<KittenTTS2>}
   */
  static async load(options = {}) {
    const name = options.model ?? 'nano';
    const info = MODELS[name];
    if (!info && !options.modelBase) throw new Error(`kitten-tts-2-browser: no model ${JSON.stringify(name)}; models: ${Object.keys(MODELS)}`);
    const modelBase = options.modelBase ?? `https://huggingface.co/${info.repo}/resolve/${info.revision}/`;
    const dataBase = options.dataBase ?? DATA_BASE;
    const onProgress = options.onProgress;
    const io = { store: await openCache(options.cache), fetchImpl: options.fetch ?? ((url) => fetch(url)), onProgress };
    const model = (file) => fetchBytes(modelBase + file, { ...io, label: file });
    const data = (file) => fetchBytes(dataBase + file, { ...io, label: file });

    const config = asJson(await model('config.json'));
    const language = 'en';
    const entry = config.languages?.[language];
    if (!entry) throw new Error('kitten-tts-2-browser: this model has no English voices');
    const weights = options.weights ?? config.default_weights ?? 'int8';
    const modelFile = entry.model_files?.[weights] ?? (weights === (config.default_weights ?? 'int8') ? entry.model_file : null);
    if (!modelFile) throw new Error(`kitten-tts-2-browser: no ${weights} weights for ${name}`);
    const g2pDir = `${config.g2p_dir ?? 'g2p'}/`;

    const [ort, onnx, voiceBytes, vocab, cmu, bartConfig, bartBytes, rules, tagger, gold, silver] = await Promise.all([
      loadRuntime(options),
      model(modelFile),
      model(entry.voices),
      model(config.vocab ?? 'vocab.json').then(asJson),
      model(`${g2pDir}cmu_misaki_us.json`).then(asJson),
      model(`${g2pDir}g2p_bart_en_us/config.json`).then(asJson),
      model(`${g2pDir}g2p_bart_en_us/model.safetensors`),
      data('spacy_en/tokenizer.json').then(asJson),
      data('spacy_en/tagger.bin'),
      data('misaki/us_gold.json').then(asJson),
      data('misaki/us_silver.json').then(asJson),
    ]);

    onProgress?.({ stage: 'prepare' });
    if (options.threads) ort.env.wasm.numThreads = options.threads;
    const session = await ort.InferenceSession.create(onnx, {
      // WebAssembly only: the WebGPU provider of onnxruntime-web 1.31 cannot create a session for these graphs
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });
    const fallback = new Fallback(cmu, new TinyBart(readSafetensors(bartBytes), bartConfig), bartConfig);
    const english = new EnglishG2P({ vocab, nlp: new SpacyEnglish(rules, tagger), gold, silver, fallback });
    const tts = new KittenTTS2({
      name, weights, config, vocab, ort, session, language,
      frontend: new Frontend(config.phonemizer ?? 'v1', english),
      packs: await readNpz(voiceBytes),
    });
    onProgress?.({ stage: 'ready' });
    return tts;
  }

  /** Use `KittenTTS2.load()`. */
  constructor({ name, weights, config, vocab, ort, session, language, frontend, packs }) {
    this.model = name;
    this.weights = weights;
    this.config = config;
    this.vocab = vocab;
    this.ort = ort;
    this.session = session;
    this.language = language;
    this.frontend = frontend;
    this.packs = packs;
    this.sampleRate = Number(config.sample_rate ?? SAMPLE_RATE);
    this._queue = Promise.resolve();
  }

  /** The English voices: [{key, name, description}], the default voice first. */
  get voices() {
    return (this.config.voices?.[this.language] ?? []).map((v) => ({ ...v }));
  }

  /** A voice's key from its name (any case), key or description; without one, the first voice. */
  resolveVoice(voice) {
    const voices = this.config.voices?.[this.language] ?? [];
    if (voice === undefined || voice === null || voice === '') return voices[0].key;
    const want = String(voice).toLowerCase();
    const hit = voices.find((v) => [v.key, v.name, v.description, v.id].some((f) => f !== undefined && String(f).toLowerCase() === want));
    if (!hit) throw new Error(`kitten-tts-2-browser: no voice ${JSON.stringify(voice)}; voices: ${voices.map((v) => v.name).join(', ')}`);
    return hit.key;
  }

  /** text -> the phoneme chunks the model will speak (long text is cut at sentence ends). */
  phonemize(text) {
    return this.frontend.call(text, this.language).chunks;
  }

  _tokens(phonemes) {
    const ids = [0];
    for (const ch of phonemes) {
      if (Object.prototype.hasOwnProperty.call(this.vocab, ch)) ids.push(this.vocab[ch]);
      else if (ch === '(' || ch === ')') ids.push(this.vocab[',']);
    }
    ids.push(END_TOKEN, 0);
    return ids;
  }

  async _chunk(key, phonemes, speed, keepStart) {
    const { ort } = this;
    const tokens = this._tokens(phonemes);
    const pack = this.packs[key];
    const [rows, width] = pack.shape;
    const row = Math.min(tokens.length - 1, rows - 1);
    const out = await this.session.run({
      input_ids: new ort.Tensor('int64', BigInt64Array.from(tokens, (t) => BigInt(t)), [1, tokens.length]),
      style: new ort.Tensor('float32', pack.data.slice(row * width, (row + 1) * width), [1, width]),
      speed: new ort.Tensor('float32', Float32Array.of(speed), [1]),
    });
    const wave = out.waveform.data;
    const durations = Array.from(out.durations.data, Number);
    let w = new Float32Array(wave.length);
    for (let i = 0; i < w.length; i++) w[i] = Math.max(-1, Math.min(1, wave[i]));
    const total = durations.reduce((a, b) => a + b, 0);
    const perFrame = Math.max(1, pyRound(w.length / Math.max(total, 1)));      // samples per duration frame
    const lead = keepStart ? 0 : Math.max(0, durations[0] - 1) * perFrame;
    const trail = Math.max(0, durations[durations.length - 1] - 1) * perFrame;
    if (lead + trail + perFrame < w.length) w = w.slice(lead, w.length - trail);
    const fade = Math.min(120, Math.floor(w.length / 8));                     // about 5 ms
    for (let i = 0; i < fade; i++) {
      const gain = fade === 1 ? 0 : i / (fade - 1);
      w[i] *= gain;
      w[w.length - fade + i] *= fade === 1 ? 1 : 1 - gain;
    }
    return w;
  }

  /**
   * Speak `text` chunk by chunk: yields the audio of each chunk (Float32Array at `sampleRate`) as soon as it
   * is made. Short text is one chunk.
   * @param {string} text
   * @param {{voice?: string, speed?: number}} [options]  speed above 1 speaks faster
   */
  async* stream(text, { voice, speed = 1 } = {}) {
    const key = this.resolveVoice(voice);
    const chunks = this.phonemize(text);
    for (let i = 0; i < chunks.length; i++) {
      // one model call at a time: the session is not re-entrant
      const run = this._queue.then(() => this._chunk(key, chunks[i], Number(speed), i === 0));
      this._queue = run.catch(() => {});
      yield await run;
    }
  }

  /**
   * Speak `text`. Returns mono float audio at `sampleRate` (24 kHz).
   * @param {string} text
   * @param {{voice?: string, speed?: number}} [options]
   * @returns {Promise<Float32Array>}
   */
  async generate(text, options = {}) {
    const gap = Math.trunc(GAP_S * this.sampleRate);
    const parts = [];
    for await (const part of this.stream(text, options)) parts.push(part);
    const length = parts.reduce((n, p) => n + p.length, 0) + gap * Math.max(0, parts.length - 1);
    const audio = new Float32Array(length);
    let at = 0;
    for (const part of parts) {
      audio.set(part, at);
      at += part.length + gap;
    }
    return audio;
  }

  /** Speak `text` and return a 16-bit mono .wav file as an ArrayBuffer. */
  async generateWav(text, options = {}) {
    return encodeWav(await this.generate(text, options), this.sampleRate);
  }

  /** Free the model's memory. */
  async release() {
    await this._queue;
    await this.session.release?.();
  }
}

const loaded = new Map();

/**
 * One call from text to a .wav Blob. The model is loaded on the first call and kept for the next ones.
 * @param {string} text
 * @param {object} [options]  `voice`, `speed`, and everything `KittenTTS2.load` takes
 * @returns {Promise<Blob>}
 */
export async function textToSpeech(text, options = {}) {
  const { voice, speed, ...loadOptions } = options;
  const key = [loadOptions.model ?? 'nano', loadOptions.weights ?? '', loadOptions.modelBase ?? ''].join('|');
  if (!loaded.has(key)) {
    const pending = KittenTTS2.load(loadOptions);
    loaded.set(key, pending);
    pending.catch(() => loaded.delete(key));
  }
  const tts = await loaded.get(key);
  return new Blob([await tts.generateWav(text, { voice, speed })], { type: 'audio/wav' });
}
