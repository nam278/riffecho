#!/usr/bin/env node
// Captures promo source clips like the VMS promo scripts/capture.mjs:
//   node scripts/capture.mjs --login
//   node scripts/capture.mjs full --surface extension --step xem
//   node scripts/capture.mjs full --surface extension --all
//
// The extension flow opens a saved Chrome profile in promo/.profile/<name> that
// holds the real Gemini key entered by hand (never read, printed or stored by
// this script). Source clips land in work/<slug>/media/<clip>; pass --install to
// install them over videos/<slug>/clips/ once you have reviewed them
// (extension clips are transcoded from the 2x raw recording to 1920×1080).
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { PROMO, ROOT, envReader, fail, loadScript, parseArgs, paths } from './common.mjs';

const require = createRequire(join(PROMO, '..', 'package.json'));
const { chromium } = require('playwright');

const FPS = 30;
const VIDEO_ID = 'pPt-u983hPU';
const EXTENSION_ID = 'eaainmadbcbekghammipadogoccofgeb';

const args = parseArgs(process.argv.slice(2), ['login', 'all', 'install'], ['surface', 'step'], !process.argv.includes('--login'));
const extensionPath = join(ROOT, '.output', 'chrome-mv3');
const launchArgs = (flow) => [
  `--disable-extensions-except=${extensionPath}`,
  `--load-extension=${extensionPath}`,
  '--autoplay-policy=no-user-gesture-required',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-session-crashed-bubble',
  '--hide-crash-restore-bubble',
  '--use-fake-ui-for-media-stream',
  '--use-fake-device-for-media-stream',
  ...(flow.fakeAudio && existsSync(join(PROMO, flow.fakeAudio))
    ? [`--use-file-for-fake-audio-capture=${join(PROMO, flow.fakeAudio)}`]
    : []),
];

async function launchProfile(profileDir, flow) {
  if (!existsSync(join(ROOT, '.output', 'chrome-mv3', 'manifest.json'))) {
    fail('no extension build: run `pnpm run build` in the repo root first');
  }
  mkdirSync(profileDir, { recursive: true, mode: 0o700 });
  return chromium.launchPersistentContext(profileDir, {
    headless: false,
    viewport: { width: flow.viewport[0], height: flow.viewport[1] },
    deviceScaleFactor: flow.scale ?? 1,
    args: [...launchArgs(flow), `--window-size=${flow.viewport[0]},${flow.viewport[1]}`],
  });
}

async function login() {
  // Same idea as `capture.mjs --login` in VMS: the person enters the key by
  // hand and closes the window; the browser keeps it in the profile folder.
  const flow = (await import(pathToFileURL(join(PROMO, 'videos', 'full', 'flow.mjs')).href)).default;
  const profileDir = join(PROMO, '.profile', flow.profile);
  const context = await launchProfile(profileDir, flow);
  const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker', { timeout: 15000 }));
  await new Promise((r) => setTimeout(r, 1500));
  // Drop only the placeholder key of the old stub capture, if present.
  await sw.evaluate(async () => {
    const stored = await chrome.storage.local.get('ai:key:gemini');
    if (stored['ai:key:gemini'] === 'store-capture-key') {
      await chrome.storage.local.remove('ai:key:gemini');
    }
  });
  const video = context.pages()[0] ?? (await context.newPage());
  await video.goto(`https://www.youtube.com/watch?v=${flow.videoId}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  const settings = await context.newPage();
  await settings.setViewportSize({ width: flow.viewport[0], height: flow.viewport[1] });
  await settings.goto(`chrome-extension://${flow.extensionId}/popup.html`, { waitUntil: 'domcontentloaded' });
  await settings.waitForTimeout(1200);
  const aiTab = settings.getByRole('tab', { name: 'AI' });
  if ((await aiTab.count()) > 0) await aiTab.click();
  console.log(`Enter the Gemini key in the AI tab, save it, then close the window (or tell the agent).`);
  console.log(`Session saved in ${profileDir}; delete that folder to sign out.`);
  await new Promise((resolve) => context.on('close', resolve));
  console.log('CLOSED');
}

function makeHelpers(page, sw, flow) {
  const url = `https://www.youtube.com/watch?v=${flow.videoId}`;
  let frame = null;
  const h = {
    page: () => page,
    frame: () => {
      if (!frame) throw new Error('the in-page panel is not open yet');
      return frame;
    },
    wait: (seconds) => page.waitForTimeout(seconds * 1000),
    record: async () => {},
    async ready() {
      await sw.evaluate(async () => {
        for (let i = 0; i < 60; i += 1) {
          const stored = await chrome.storage.local.get('index');
          if (stored.index && stored.index.version === 1) return;
          await new Promise((r) => setTimeout(r, 250));
        }
      });
    },
    async settings(patch) {
      await h.ready();
      await sw.evaluate(async ({ base, patch: override, videoId }) => {
        const stored = await chrome.storage.local.get('index');
        const index = stored.index;
        const settings = { ...index.settings, ...base, ...override };
        await chrome.storage.local.remove([
          `video:${videoId}`,
          `progress:${videoId}`,
          `lesson:${videoId}`,
          `ai-translation:${videoId}`,
        ]);
        await chrome.storage.local.set({
          index: { ...index, settings },
        });
      }, { base: flow.settings ?? {}, patch, videoId: flow.videoId });
    },
    async openVideo(seconds) {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForFunction(() => {
        const video = document.querySelector('#movie_player video');
        return Boolean(video && Number.isFinite(video.duration) && video.duration > 60);
      }, { timeout: 30000 });
      for (let i = 0; i < 20; i += 1) {
        const ad = await page.evaluate(() => document.querySelector('#movie_player')?.classList?.contains('ad-showing') ?? false);
        if (!ad) break;
        await page.evaluate(() => {
          const player = document.querySelector('#movie_player');
          if (typeof player?.skipAd === 'function') player.skipAd();
        });
        await page.waitForTimeout(1000);
      }
      await page.waitForTimeout(1200);
      // Keep the YouTube picture full HD: force the adaptive player to 1080p.
      await page.evaluate(() => {
        const player = document.querySelector('#movie_player');
        if (typeof player?.setPlaybackQualityRange === 'function') {
          player.setPlaybackQualityRange('hd1080');
        }
        if (typeof player?.setPlaybackQuality === 'function') {
          player.setPlaybackQuality('hd1080');
        }
      });
      await page.waitForTimeout(1500);
      const quality = await page.evaluate(() => {
        const player = document.querySelector('#movie_player');
        return typeof player?.getPlaybackQuality === 'function'
          ? player.getPlaybackQuality()
          : null;
      });
      console.log(`  YouTube quality: ${quality ?? 'unknown'}`);
      if (quality && quality !== 'hd1080' && quality !== 'hd2160') {
        console.warn(`warning: YouTube quality is ${quality}, wanted hd1080`);
      }
      await page.evaluate((t) => {
        const video = document.querySelector('#movie_player video');
        if (video) {
          video.pause();
          video.currentTime = t;
        }
      }, seconds);
      await page.waitForTimeout(900);
    },
    async openPanel() {
      let last = null;
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const result = await sw.evaluate(async () => {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (!tab?.id) return { error: 'no tab' };
          try {
            return await chrome.tabs.sendMessage(tab.id, { type: 'OPEN_IN_PAGE_PANEL', tabId: tab.id });
          } catch (error) {
            return { error: String(error) };
          }
        });
        if (result?.ok) break;
        last = result;
        await new Promise((r) => setTimeout(r, 400));
      }
      if (last && !last.ok) {} // continue: maybe the frame already exists
      for (let i = 0; i < 60; i += 1) {
        frame = page.frames().find((f) => f.url().includes('sidepanel.html')) ?? null;
        if (frame) return frame;
        await page.waitForTimeout(400);
      }
      throw new Error(`in-page panel did not mount (${JSON.stringify(last)})`);
    },
    async transcript(pattern) {
      for (let i = 0; i < 80; i += 1) {
        const text = await h.frame().locator('body').innerText();
        if (pattern.test(text)) return;
        await page.waitForTimeout(400);
      }
      throw new Error(`transcript did not contain ${pattern}`);
    },
    async subtitle(pattern) {
      for (let i = 0; i < 60; i += 1) {
        const ok = await page.evaluate((source) => {
          const host = document.querySelector('[data-riff-page-subtitle]');
          const text = host?.shadowRoot?.textContent ?? host?.textContent ?? '';
          return new RegExp(source).test(text);
        }, pattern.source);
        if (ok) return;
        await page.waitForTimeout(400);
      }
      throw new Error(`page subtitle did not contain ${pattern}`);
    },
    async answerSettled(target) {
      let previous = '';
      let stable = 0;
      for (let i = 0; i < 120; i += 1) {
        const text = await target.locator('body').innerText();
        const loading = await target.getByRole('button', { name: 'Dừng trả lời' }).count();
        if (loading === 0 && text.length > 40 && text === previous) stable += 1;
        else stable = 0;
        if (stable >= 4) return;
        previous = text;
        await page.waitForTimeout(300);
      }
      throw new Error('the AI answer did not settle');
    },
  };
  return h;
}

async function encodeFrames(frames, outFile, totalSeconds) {
  if (frames.length === 0) throw new Error('the browser sent no frames');
  const slots = [];
  for (const frame of frames) {
    const slot = Math.max(slots.at(-1)?.slot ?? 0, Math.ceil(frame.t * FPS - 1e-6));
    if (slots.length === 0 || slots.at(-1).slot !== slot) slots.push({ slot, data: frame.data });
    else slots.at(-1).data = frame.data;
  }
  const total = Math.max(slots.at(-1).slot + 1, Math.ceil(totalSeconds * FPS));
  const ffmpeg = spawn('ffmpeg', [
    '-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-vf', 'scale=in_range=pc:out_range=tv,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-g', '15', '-movflags', '+faststart', outFile,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0, at = 0; i < total; i += 1) {
    while (at + 1 < slots.length && slots[at + 1].slot <= i) at += 1;
    if (!ffmpeg.stdin.write(slots[at].data)) await once(ffmpeg.stdin, 'drain');
  }
  ffmpeg.stdin.end();
  const [code] = await once(ffmpeg, 'close');
  if (code !== 0) throw new Error('ffmpeg could not write the clip');
  const size = execFileSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', outFile,
  ]).toString().trim();
  console.log(`  ${outFile}: ${size}, ${(total / FPS).toFixed(1)} s at ${FPS} fps`);
}

async function captureExtension(slug, flow, script, stepIds) {
  const dirs = paths(slug);
  mkdirSync(dirs.media, { recursive: true });
  const profileDir = join(dirs.profile, flow.profile);
  const stepById = new Map(script.steps.map((s) => [s.id, s]));
  for (const stepId of stepIds) {
    const step = stepById.get(stepId);
    if (!step) fail(`step "${stepId}" is not in script.json`);
    if (flow.graphics?.includes(stepId)) {
      console.log(`skip ${stepId}: graphic still in media/, not a screen recording`);
      continue;
    }
    const fn = flow.steps?.[stepId];
    if (typeof fn !== 'function') fail(`flow.mjs has no step "${stepId}"`);
    console.log(`record extension / ${stepId} -> ${step.clip}`);
    const context = await launchProfile(profileDir, flow);
    try {
      await context.route('**/api/timedtext**', (route) => {
        const url = route.request().url();
        const body = /(?:tlang=vi|lang=vi)/.test(url) ? flow.captions.vi : flow.captions.en;
        return route.fulfill({ status: 200, contentType: 'application/xml', body });
      });
      await context.route('**/*doubleclick.net/**', (route) => route.abort());
      await context.route('**/pagead/**', (route) => route.abort());
      await context.route('**/googleads/**', (route) => route.abort());
      await context.route('**/api/stats/ads**', (route) => route.abort());
      const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker', { timeout: 15000 }));
      await new Promise((r) => setTimeout(r, 1200));
      const page = context.pages()[0] ?? (await context.newPage());
      page.setDefaultTimeout(20000);
      await page.bringToFront();
      const h = makeHelpers(page, sw, flow);
      await flow.setup(h);
      const cdp = await context.newCDPSession(page);
      const frames = [];
      let recording = false;
      let recordStarted = 0;
      cdp.on('Page.screencastFrame', (frame) => {
        if (!recording) return;
        frames.push({ t: (Date.now() - recordStarted) / 1000, data: Buffer.from(frame.data, 'base64') });
        cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {});
      });
      h.record = async () => {
        recordStarted = Date.now();
        recording = true;
        await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 4096, maxHeight: 4096 });
      };
      await fn(h);
      await h.wait(0.4);
      if (!recording) fail(`step "${stepId}" never called h.record()`);
      const totalSeconds = (Date.now() - recordStarted) / 1000;
      recording = false;
      await cdp.send('Page.stopScreencast').catch(() => {});
      const outFile = join(dirs.media, step.clip);
      await encodeFrames(frames, outFile, totalSeconds);
      if (args.install) {
        const target = join(ROOT, 'promo', 'videos', slug, 'clips', step.clip);
        mkdirSync(join(ROOT, 'promo', 'videos', slug, 'clips'), { recursive: true });
        if (flow.kind === 'extension') {
          // Raw screencast is 2x CSS (3840×2160); keep the repo clip at 1080p.
          execFileSync('ffmpeg', [
            '-v', 'error', '-y', '-i', outFile,
            '-vf', 'scale=1920:1080:flags=lanczos',
            '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p',
            '-an', target,
          ], { stdio: 'inherit' });
        } else {
          copyFileSync(outFile, target);
        }
        console.log(`  installed ${target}`);
      }
    } finally {
      await context.close();
    }
  }
}


function bootedSimulator() {
  const raw = execFileSync('xcrun', ['simctl', 'list', 'devices', 'booted', '-j']).toString();
  const devices = JSON.parse(raw).devices ?? {};
  for (const runtime of Object.values(devices)) {
    for (const device of runtime) {
      if (device.state === 'Booted' && device.udid) return device.udid;
    }
  }
  fail('no booted iOS simulator: open one in Simulator.app or set PROMO_SIM_UDID');
}

async function captureMobile(slug, script, stepIds) {
  // Mobile clips are recorded on the booted iOS simulator with Maestro, like
  // the VMS capture; one Maestro flow per clip in videos/<slug>/mobile/.
  const dirs = paths(slug);
  mkdirSync(dirs.media, { recursive: true });
  const flow = (await import(pathToFileURL(join(dirs.video, 'mobile.mjs')).href)).default;
  const stepById = new Map(script.steps.map((s) => [s.id, s]));
  const maestro = process.env.MAESTRO ?? join(process.env.HOME ?? '', '.maestro', 'bin', 'maestro');
  const udid = envReader()('PROMO_SIM_UDID') ?? bootedSimulator();
  const [width, height] = flow.outputSize ?? [804, 1748];
  for (const stepId of stepIds) {
    const step = stepById.get(stepId);
    if (!step) fail(`step "${stepId}" is not in script.json`);
    const yaml = join(dirs.video, 'mobile', `${stepId}.yaml`);
    if (!existsSync(yaml)) fail(`missing mobile flow ${yaml}`);
    const prep = join(dirs.video, 'mobile', `${stepId}-prep.yaml`);
    if (existsSync(prep)) {
      console.log(`  prep mobile / ${stepId}`);
      execFileSync(maestro, ['test', '--udid', udid, prep], {
        stdio: 'inherit',
        env: { ...process.env, MAESTRO_DISABLE_UPDATE_CHECK: 'true' },
      });
      await new Promise((r) => setTimeout(r, 600));
    }
    const outFile = join(dirs.media, step.clip);
    const rawFile = join(dirs.media, `.${stepId}-raw.mp4`);
    console.log(`record mobile / ${stepId} -> ${step.clip}`);
    const recorder = spawn('xcrun', ['simctl', 'io', udid, 'recordVideo', '--codec=h264', '--force', rawFile], {
      stdio: 'ignore',
    });
    await new Promise((r) => setTimeout(r, 1500));
    try {
      execFileSync(maestro, ['test', '--udid', udid, yaml], {
        stdio: 'inherit',
        env: { ...process.env, MAESTRO_DISABLE_UPDATE_CHECK: 'true' },
      });
      await new Promise((r) => setTimeout(r, 800));
    } finally {
      recorder.kill('SIGINT');
      await new Promise((r) => setTimeout(r, 1800));
    }
    execFileSync('ffmpeg', [
      '-v', 'error', '-y', '-i', rawFile,
      '-vf', `scale=${width}:${height}:flags=lanczos,fps=30`,
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-g', '15', '-an', '-movflags', '+faststart',
      outFile,
    ], { stdio: 'inherit' });
    rmSync(rawFile, { force: true });
    console.log(`  recorded ${outFile} (${width}x${height})`);
  }
}

if (args.login) {
  await login();
  process.exit(0);
}

const dirs = paths(args.slug);
const script = loadScript(dirs.video);
const flowFile = join(dirs.video, args.surface === 'mobile' ? 'mobile.mjs' : 'flow.mjs');
if (!existsSync(flowFile)) fail(`${flowFile} does not exist`);
const flow = (await import(pathToFileURL(flowFile).href)).default;
let stepIds;
if (args.all) {
  stepIds = script.steps.map((s) => s.id);
} else if (args.step) {
  stepIds = [args.step];
} else {
  fail('pass --step <id> or --all');
}
if (args.surface === 'mobile') await captureMobile(args.slug, script, stepIds);
else await captureExtension(args.slug, flow, script, stepIds);
