---
title: RiffEcho Mobile P0 Spike Implementation Plan
status: done
last_updated: 2026-12-13
issue: 153
---

# RiffEcho Mobile P0 Spike Implementation Plan

> **Platform override (2026-12-13):** P0 runs on the iOS simulator (iPhone 18 Pro, iOS 27.2) first; the Android shell/APK and the Android WebView gate are deferred. Task 2 builds only the iOS shell; Task 11 records an iOS-only verdict. `iosScheme: 'https'` produced a blank WebView on Capacitor 9 / iOS 27.2; Capacitor docs confirm `iosScheme` cannot be `http`/`https` (WKWebView handles them), so the fallback is a local https origin via `server.url` (dev-only per Capacitor docs) or accepting the custom-scheme limitation. The IFrame origin check stays in Task 7.

> **For agentic workers:** Execute this plan task-by-task in one session as the controller, following `AGENTS.md` (TDD per task, ticket gate, conventional commits, then the full lane and review at the end of the branch). Steps use checkbox (`- [ ]`) syntax for tracking. No superpowers skills.

**Goal:** Prove the four mobile seams — Capacitor shell, YouTube IFrame playback, native caption fetch, IndexedDB storage — on an Android emulator/device before building any learning UI.

**Architecture:** A standalone `mobile/` Capacitor package reuses `lib/` through a Vite alias, wraps the YouTube IFrame API in a small player adapter, fetches captions with a `fetch`-compatible native HTTP bridge, and persists through an IndexedDB `StorageAreaLike`. A throwaway spike screen plus a caption bench make the P0 go/no-go measurable.

**Tech Stack:** React 18.3, Vite 8.4, TypeScript 5.9, Tailwind CSS 4.3, Capacitor 9.2, Vitest 5.1, `fake-indexeddb` 6.2.

**Spec:** `docs/product-truth/projects/riff/mobile-spec.md`

**Scope:** P0 only. P1–P4 get their own plans after the go/no-go in Task 11.

## Global Constraints

- Node 24+ is required by `@capacitor/cli` 9.2; `mobile/.nvmrc` must contain `24`.
- Android `minSdkVersion 26`, `compileSdkVersion 37`, `targetSdkVersion 37`; iOS 16+; Xcode 27+.
- `mobile/` is an independent package. It must not import `app/`, `entrypoints/`, or extension `features/`.
- `lib/` is the only shared code. Never add `chrome.*` to `lib/`; never import `chrome.*` in `mobile/src`.
- No server, no account. Caption, dictionary and AI calls go through `CapacitorHttp`; no relay, no Vite proxy in production.
- Player is the official YouTube IFrame Player API only. No stream extraction, no ad blocking, no background audio.
- `lib/loop.ts` remains the loop state machine. Do not fork loop timing into the player adapter.
- No pronunciation scoring. P0 has no scoring at all.
- All commands below run from `mobile/` unless the step says otherwise.
- Tests: `npm test -- <path>`. Build: `npm run build`. Commit style: conventional commits.
- P0 UI is a diagnostic screen, not product UI. Do not port skins, cards, game or settings.

## Review Focus

- **`CapacitorHttp` response shape:** a native response with non-2xx status, empty body, missing `content-type`, or a 204 must still produce a usable `Response`; a rejected native call must surface as a network error, not a fake 200.
- **WebView origin and embed restrictions:** `https://localhost` (Android) and `capacitor://localhost` (iOS) must be able to mount the IFrame API; an `onError` 101/150 must show “video không cho nhúng”, not a blank player.
- **Loop timing against an ad or background:** a time jump outside the riff, a duration change, or the app going hidden must stop the loop with the right reason instead of seeking forever.
- **IndexedDB lifecycle:** DB open failure, quota failure, and mixed-key `get(['a','b'])` must not corrupt the index or return `undefined` entries.
- **Caption payload variants:** manual/ASR track, `translated: true`, empty segment list, and every `TranscriptFailureReason` must map to a deterministic `CaptionLoad` result.

Each focus line has a test in the task that owns the code: Task 3 (HTTP), Task 7 (YouTube error), Task 8 (time jump/stop), Task 4 (IDB), Task 5 (caption variants). The device-level origin check is Task 11.

---

## File Structure

```
mobile/
├── .nvmrc
├── package.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
├── capacitor.config.ts
├── index.html
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── styles.css
│   ├── spike/
│   │   ├── SpikeScreen.tsx
│   │   ├── spike-state.ts
│   │   ├── CaptionBench.tsx
│   │   └── caption-bench.ts
│   └── platform/
│       ├── http.ts
│       ├── native-http.ts
│       ├── storage.ts
│       ├── captions.ts
│       ├── player.ts
│       ├── youtube-player.ts
│       └── loop-runner.ts
├── tests/
│   ├── lib-alias.test.ts
│   ├── http.test.ts
│   ├── storage.test.ts
│   ├── captions.test.ts
│   ├── player.test.ts
│   ├── youtube-player.test.ts
│   ├── loop-runner.test.ts
│   ├── spike-state.test.ts
│   └── caption-bench.test.ts
├── android/
└── ios/
```

`src/spike/` is deleted after P0; `src/platform/` survives into P1.

---

### Task 1: Mobile package scaffold and `lib/` alias

**Files:**
- Create: `mobile/.nvmrc`, `mobile/package.json`, `mobile/tsconfig.json`, `mobile/vite.config.ts`, `mobile/vitest.config.ts`, `mobile/index.html`, `mobile/src/main.tsx`, `mobile/src/App.tsx`, `mobile/src/styles.css`, `mobile/src/vite-env.d.ts`, `mobile/.gitignore`, `mobile/tests/lib-alias.test.ts`
- Modify: none

**Interfaces:**
- Consumes: `parseYouTubeUrl` from `@riff/lib/youtube`.
- Produces: a Vite + React package whose tests and build resolve `@riff/lib/*` to the repo's `lib/`.

- [ ] **Step 1: Create the working branch and commit the approved spec**

```bash
cd /Users/namnguyen/Workspace/riff
git checkout -b feat/mobile-p0-spike
git add docs/product-truth/projects/riff/mobile-spec.md docs/product-truth/projects/riff/README.md docs/product-truth/projects/riff/roadmap.md docs/research/spikes/2026-12-13-riffecho-mobile-p0-spike.md
git commit -m "docs: add approved mobile spec and p0 plan"
```

- [ ] **Step 2: Install Node 24 and verify it**

```bash
source ~/.nvm/nvm.sh
nvm install 24
nvm use 24
node -v
```

Expected: `v24.x.x`.

- [ ] **Step 3: Write the failing `lib/` alias test**

Create `mobile/tests/lib-alias.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parseYouTubeUrl } from '@riff/lib/youtube';

describe('shared lib alias', () => {
  it('parses a youtu.be URL through @riff/lib', () => {
    expect(parseYouTubeUrl('https://youtu.be/dQw4w9WgXcQ')?.videoId).toBe(
      'dQw4w9WgXcQ',
    );
  });
});
```

- [ ] **Step 4: Create the package and configs**

`mobile/.nvmrc`:

```
24
```

`mobile/package.json`:

```json
{
  "name": "riffecho-mobile",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "cap:sync": "npm run build && cap sync",
    "android": "npm run cap:sync && cap open android",
    "ios": "npm run cap:sync && cap open ios"
  },
  "dependencies": {
    "@capacitor/android": "9.2.0",
    "@capacitor/core": "9.2.0",
    "@capacitor/ios": "9.2.0",
    "react": "18.3.1",
    "react-dom": "18.3.1",
    "zod": "3.25.76"
  },
  "devDependencies": {
    "@capacitor/cli": "9.2.0",
    "@tailwindcss/vite": "4.3.5",
    "@types/node": "26.6.12",
    "@types/react": "18.3.18",
    "@types/react-dom": "18.3.5",
    "@vitejs/plugin-react": "6.3.1",
    "fake-indexeddb": "6.2.9",
    "tailwindcss": "4.3.5",
    "typescript": "5.9.3",
    "vite": "8.4.0",
    "vitest": "5.1.2"
  }
}
```

`mobile/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "baseUrl": ".",
    "paths": {
      "@/*": ["src/*"],
      "@riff/lib/*": ["../lib/*"]
    }
  },
  "include": ["src", "tests", "vite.config.ts", "vitest.config.ts", "capacitor.config.ts"]
}
```

`mobile/vite.config.ts`:

```ts
import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@riff/lib': fileURLToPath(new URL('../lib', import.meta.url)),
    },
    dedupe: ['zod'],
  },
});
```

`mobile/vitest.config.ts`:

```ts
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@riff/lib': fileURLToPath(new URL('../lib', import.meta.url)),
    },
  },
});
```

`mobile/index.html`:

```html
<!doctype html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>RiffEcho Mobile</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`mobile/src/main.tsx`:

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

`mobile/src/App.tsx`:

```tsx
export default function App() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-3 p-4">
      <h1 className="text-xl font-bold">RiffEcho Mobile — P0</h1>
      <p className="text-sm text-neutral-600">
        Spike: caption, player, loop, storage.
      </p>
    </main>
  );
}
```

`mobile/src/styles.css`:

```css
@import "tailwindcss";

:root {
  color-scheme: light dark;
}

html,
body,
#root {
  min-height: 100%;
}

body {
  margin: 0;
  font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
  background: #faf7ef;
  color: #1c1917;
}
```

`mobile/src/vite-env.d.ts`:

```ts
/// <reference types="vite/client" />
```

`mobile/.gitignore`:

```
node_modules/
dist/
.vite/
android/.gradle/
android/local.properties
android/app/build/
android/build/
ios/App/Pods/
ios/App/build/
ios/App/DerivedData/
*.keystore
```

- [ ] **Step 5: Install and run the failing test**

```bash
npm install
npm test -- tests/lib-alias.test.ts
```

Expected before any implementation: the test passes only if the alias is configured. If it fails with “Cannot find module `@riff/lib/youtube`”, fix `vite.config.ts`/`vitest.config.ts`; do not change `lib/`.

- [ ] **Step 6: Run the build**

```bash
npm run build
```

Expected: `vite build` succeeds and writes `dist/index.html`.

- [ ] **Step 7: Commit**

```bash
git add mobile
git commit -m "chore(mobile): scaffold vite react package with lib alias"
```

---

### Task 2: Capacitor Android and iOS shells

**Files:**
- Create: `mobile/capacitor.config.ts`, generated `mobile/android/**`, generated `mobile/ios/**`
- Modify: `mobile/package.json` only if a Capacitor script needs adjusting

**Interfaces:**
- Consumes: the `dist/` build from Task 1.
- Produces: an installable Android debug APK and a simulator-buildable iOS app, both loading the same web bundle.

- [ ] **Step 1: Write the Capacitor config**

`mobile/capacitor.config.ts`:

```ts
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.riffecho.app',
  appName: 'RiffEcho',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    CapacitorHttp: {
      enabled: false,
    },
  },
};

export default config;
```

`enabled: false` keeps `window.fetch` untouched; the adapter uses `CapacitorHttp.request` directly. `androidScheme: 'https'` gives the WebView an `https://localhost` origin for the YouTube IFrame API.

- [ ] **Step 2: Add both native projects**

```bash
npm run build
npx cap add android
npx cap add ios
npx cap sync
```

Expected: `android/` and `ios/` exist; `npx cap doctor` reports both platforms.

- [ ] **Step 3: Verify the Android SDK levels**

```bash
rg -n "minSdkVersion|compileSdkVersion|targetSdkVersion" android/variables.gradle
```

Expected:

```
minSdkVersion = 26
compileSdkVersion = 37
targetSdkVersion = 37
```

If the generated template differs, set exactly those three values.

- [ ] **Step 4: Build the Android debug APK**

```bash
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
cd android
./gradlew assembleDebug
cd ..
```

Expected: `BUILD SUCCESSFUL`; APK at `android/app/build/outputs/apk/debug/app-debug.apk`.

- [ ] **Step 5: Install and launch on the emulator**

```bash
~/Library/Android/sdk/emulator/emulator -avd Pixel_9 -no-snapshot -gpu swiftshader_indirect &
adb wait-for-device
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n com.riffecho.app/.MainActivity
```

Expected: the app opens and shows “RiffEcho Mobile — P0”.

- [ ] **Step 6: Build the iOS simulator app**

```bash
npx cap sync ios
xcodebuild -project ios/App/App.xcodeproj -scheme App -sdk iphonesimulator -configuration Debug -derivedDataPath build CODE_SIGNING_ALLOWED=NO build
```

Expected: `BUILD SUCCEEDED`. If SPM resolution fails, run `npx cap sync ios` again and open `ios/App/App.xcodeproj` once in Xcode, then retry.

- [ ] **Step 7: Commit**

```bash
git add mobile/capacitor.config.ts mobile/android mobile/ios mobile/package.json
git commit -m "feat(mobile): add capacitor android and ios shells"
```

---

### Task 3: Native HTTP bridge

**Files:**
- Create: `mobile/src/platform/http.ts`, `mobile/src/platform/native-http.ts`, `mobile/tests/http.test.ts`
- Modify: none

**Interfaces:**
- Consumes: `CapacitorHttp` from `@capacitor/core` in `native-http.ts`.
- Produces:

```ts
export type NativeHttpResponse = {
  status: number;
  headers: Record<string, string>;
  data: string;
};

export type NativeHttpClient = {
  request(options: {
    url: string;
    method: string;
    headers: Record<string, string>;
    data?: string;
  }): Promise<NativeHttpResponse>;
};

export function createNativeFetch(client: NativeHttpClient): typeof fetch;
export const nativeFetch: typeof fetch; // from native-http.ts
```

- [ ] **Step 1: Write the failing HTTP tests**

Create `mobile/tests/http.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { createNativeFetch, type NativeHttpClient } from '@/platform/http';

function client(
  response: { status: number; headers: Record<string, string>; data: string },
): NativeHttpClient & { request: ReturnType<typeof vi.fn> } {
  return { request: vi.fn().mockResolvedValue(response) } as never;
}

describe('createNativeFetch', () => {
  it('returns a Response with status, text and content-type', async () => {
    const native = client({
      status: 200,
      headers: { 'content-type': 'application/json' },
      data: '{"ok":true}',
    });
    const fetchImpl = createNativeFetch(native);

    const response = await fetchImpl('https://example.com/data');

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/json');
    expect(await response.text()).toBe('{"ok":true}');
    expect(native.request).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://example.com/data',
        method: 'GET',
      }),
    );
  });

  it('keeps a non-2xx response instead of throwing', async () => {
    const fetchImpl = createNativeFetch(
      client({ status: 403, headers: {}, data: 'blocked' }),
    );

    const response = await fetchImpl('https://example.com/data');

    expect(response.status).toBe(403);
    expect(response.ok).toBe(false);
    expect(await response.text()).toBe('blocked');
  });

  it('passes a Request method, headers and body through', async () => {
    const native = client({ status: 200, headers: {}, data: 'ok' });
    const fetchImpl = createNativeFetch(native);
    const request = new Request('https://example.com/player', {
      method: 'POST',
      headers: { 'x-riff': '1' },
      body: '{"videoId":"abc"}',
    });

    await fetchImpl(request);

    expect(native.request).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://example.com/player',
        method: 'POST',
        data: '{"videoId":"abc"}',
        headers: expect.objectContaining({ 'x-riff': '1' }),
      }),
    );
  });

  it('returns an empty body for 204', async () => {
    const fetchImpl = createNativeFetch(
      client({ status: 204, headers: {}, data: '' }),
    );

    const response = await fetchImpl('https://example.com/data');

    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
  });

  it('rejects with AbortError when the signal aborts', async () => {
    const native: NativeHttpClient = {
      request: () => new Promise(() => {}),
    };
    const fetchImpl = createNativeFetch(native);
    const controller = new AbortController();

    const pending = fetchImpl('https://example.com/slow', {
      signal: controller.signal,
    });
    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('rejects with a network error when the native call rejects', async () => {
    const native: NativeHttpClient = {
      request: vi.fn().mockRejectedValue(new Error('no network')),
    };
    const fetchImpl = createNativeFetch(native);

    await expect(fetchImpl('https://example.com/data')).rejects.toThrow(
      'no network',
    );
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

```bash
npm test -- tests/http.test.ts
```

Expected: FAIL with “Cannot find module `@/platform/http`”.

- [ ] **Step 3: Implement `createNativeFetch`**

`mobile/src/platform/http.ts` exports the types above and `createNativeFetch`. Required behavior:

- Accept `string | URL | Request`; read URL, method (default `GET`), `Headers`, and a string body. For a `Request` without an init body, `await request.text()`.
- If `signal.aborted` is already true, throw `new DOMException('Aborted', 'AbortError')`.
- Race `client.request(...)` against the abort event; remove the listener in `finally`.
- Build `new Response(bodyOrNull, { status, headers })`. Use `null` body for 204/205/304.
- Convert native headers to a `Headers` instance.
- Do not throw on non-2xx; only throw when the native client rejects.

`mobile/src/platform/native-http.ts` wires the singleton:

```ts
import { CapacitorHttp } from '@capacitor/core';
import { createNativeFetch, type NativeHttpClient } from './http';

const client: NativeHttpClient = {
  request: async ({ url, method, headers, data }) => {
    const response = await CapacitorHttp.request({
      url,
      method,
      headers,
      data,
      responseType: 'text',
    });
    return {
      status: response.status,
      headers: response.headers as Record<string, string>,
      data:
        typeof response.data === 'string'
          ? response.data
          : JSON.stringify(response.data),
    };
  },
};

export const nativeFetch = createNativeFetch(client);
```

- [ ] **Step 4: Run the tests to verify they pass**

```bash
npm test -- tests/http.test.ts
```

Expected: all six tests PASS.

- [ ] **Step 5: Commit**

```bash
git add mobile/src/platform/http.ts mobile/src/platform/native-http.ts mobile/tests/http.test.ts
git commit -m "feat(mobile): add fetch-compatible native http bridge"
```

---

### Task 4: IndexedDB `StorageAreaLike` and `RiffStorage`

**Files:**
- Create: `mobile/src/platform/storage.ts`, `mobile/tests/storage.test.ts`
- Modify: none

**Interfaces:**
- Consumes: `createRiffStorage`, `StorageAreaLike`, `RiffStorage` from `@riff/lib/storage`.
- Produces:

```ts
export function createIndexedDbArea(dbName?: string): StorageAreaLike;
export function createMobileStorage(area?: StorageAreaLike): RiffStorage;
export const mobileStorage: RiffStorage;
```

- [ ] **Step 1: Write the failing storage tests**

Create `mobile/tests/storage.test.ts`:

```ts
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createIndexedDbArea,
  createMobileStorage,
} from '@/platform/storage';

let dbName: string;

beforeEach(() => {
  dbName = `riffecho-test-${crypto.randomUUID()}`;
});

describe('createIndexedDbArea', () => {
  it('sets, gets single keys, arrays and all keys', async () => {
    const area = createIndexedDbArea(dbName);
    await area.set({ a: 1, b: 'two' });

    expect(await area.get('a')).toEqual({ a: 1 });
    expect(await area.get(['a', 'b'])).toEqual({ a: 1, b: 'two' });
    expect(await area.get(null)).toEqual({ a: 1, b: 'two' });
  });

  it('removes keys and omits missing values from the result', async () => {
    const area = createIndexedDbArea(dbName);
    await area.set({ a: 1, b: 2 });

    await area.remove('a');

    expect(await area.get(['a', 'b'])).toEqual({ b: 2 });
  });

  it('reports the serialized byte size of the requested keys', async () => {
    const area = createIndexedDbArea(dbName);
    await area.set({ a: 'abc', b: 'def' });

    const bytes = await area.getBytesInUse('a');

    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThan((await area.getBytesInUse()) ?? 0);
  });
});

describe('createMobileStorage', () => {
  it('creates the default index and persists settings updates', async () => {
    const area = createIndexedDbArea(dbName);
    const storage = createMobileStorage(area);

    const index = await storage.getIndex();

    expect(index.version).toBe(1);
    expect(index.settings.themeStyle).toBe('notebook');
    expect(index.settings.practiceMode).toBe('watch');

    await storage.updateSettings({ theme: 'dark' });

    expect((await storage.getIndex()).settings.theme).toBe('dark');
  });

  it('surfaces a quota error from the underlying area', async () => {
    const area = createIndexedDbArea(dbName);
    const storage = createMobileStorage(area);
    await storage.getIndex();

    const failing = createMobileStorage({
      get: () => Promise.resolve({}),
      set: () => Promise.reject(new Error('quota exceeded')),
      remove: () => Promise.resolve(),
    });

    await expect(
      failing.updateSettings({ theme: 'light' }),
    ).rejects.toThrow(/quota/i);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

```bash
npm test -- tests/storage.test.ts
```

Expected: FAIL with “Cannot find module `@/platform/storage`”.

- [ ] **Step 3: Implement the IndexedDB area**

`mobile/src/platform/storage.ts`:

- DB name parameter, object store `kv`, version 1.
- Open lazily and cache the `IDBDatabase` promise.
- `get(keys)`: `undefined`/`null` means all keys; string means one; array means each. Omit keys whose value is `undefined`.
- `set(items)`: one readwrite transaction, `put(value, key)`.
- `remove(keys)`: one readwrite transaction, `delete(key)`.
- `getBytesInUse(keys?)`: serialize keys/values as UTF-8 JSON bytes.
- `createMobileStorage(area = createIndexedDbArea())` returns `createRiffStorage(area)`.
- `mobileStorage` is the singleton built from `createIndexedDbArea()`.

Do not add `setAccessLevel`; `createRiffStorage` already handles its absence.

- [ ] **Step 4: Run the tests to verify they pass**

```bash
npm test -- tests/storage.test.ts
```

Expected: all five tests PASS.

- [ ] **Step 5: Commit**

```bash
git add mobile/src/platform/storage.ts mobile/tests/storage.test.ts
git commit -m "feat(mobile): persist riff storage in indexeddb"
```

---

### Task 5: Caption loader with cache

**Files:**
- Create: `mobile/src/platform/captions.ts`, `mobile/tests/captions.test.ts`
- Modify: none

**Interfaces:**
- Consumes: `fetchAndroidTranscript` and `BackgroundTranscriptDeps` from `@riff/lib/background-transcript`; `isTranscriptFresh`, `VideoRecord` from `@riff/lib/storage`; `PARSER_VERSION` from `@riff/lib/youtube`; `TranscriptFailureReason` from `@riff/lib/messages`.
- Produces:

```ts
export type CaptionLoad =
  | { ok: true; video: VideoRecord; cached: boolean }
  | { ok: false; reason: TranscriptFailureReason };

export type CaptionDeps = {
  fetchImpl?: typeof fetch;
  fetchTranscript?: typeof fetchAndroidTranscript;
  getVideo?: (videoId: string) => Promise<VideoRecord | null>;
  putVideo?: (video: VideoRecord) => Promise<void>;
  now?: () => number;
};

export function loadCaptions(
  videoId: string,
  deps?: CaptionDeps,
): Promise<CaptionLoad>;
```

- [ ] **Step 1: Write the failing caption tests**

Create `mobile/tests/captions.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { loadCaptions } from '@/platform/captions';
import type { TranscriptResult } from '@riff/lib/messages';
import type { VideoRecord } from '@riff/lib/storage';

const result: TranscriptResult = {
  ok: true,
  videoId: 'abc',
  title: 'Video',
  channel: 'Channel',
  durationMs: 60_000,
  thumbnailUrl: 'https://example.com/thumb.jpg',
  track: 'manual',
  lang: 'en',
  format: 'srv3',
  segments: [{ id: 'seg_0', startMs: 0, endMs: 2_000, text: 'hello' }],
  parserVersion: 2,
};

function freshVideo(fetchedAt: number): VideoRecord {
  return {
    videoId: 'abc',
    title: 'Video',
    channel: 'Channel',
    durationMs: 60_000,
    thumbnailUrl: 'https://example.com/thumb.jpg',
    transcript: {
      segments: result.ok ? result.segments : [],
      track: 'manual',
      format: 'srv3',
      lang: 'en',
      fetchedAt,
      parserVersion: 2,
    },
  };
}

describe('loadCaptions', () => {
  it('fetches, maps and writes a video record', async () => {
    const fetchTranscript = vi.fn().mockResolvedValue(result);
    const putVideo = vi.fn().mockResolvedValue(undefined);

    const load = await loadCaptions('abc', {
      fetchTranscript,
      getVideo: async () => null,
      putVideo,
      now: () => 1_000,
    });

    expect(load.ok).toBe(true);
    if (!load.ok) return;
    expect(load.cached).toBe(false);
    expect(load.video.transcript.fetchedAt).toBe(1_000);
    expect(load.video.transcript.segments).toHaveLength(1);
    expect(putVideo).toHaveBeenCalledWith(load.video);
  });

  it('returns a fresh cached video without fetching', async () => {
    const fetchTranscript = vi.fn();
    const cached = freshVideo(1_000);

    const load = await loadCaptions('abc', {
      fetchTranscript,
      getVideo: async () => cached,
      now: () => 2_000,
    });

    expect(load).toEqual({ ok: true, video: cached, cached: true });
    expect(fetchTranscript).not.toHaveBeenCalled();
  });

  it('refetches a stale cached video', async () => {
    const fetchTranscript = vi.fn().mockResolvedValue(result);
    const eightDays = 8 * 24 * 60 * 60 * 1000;

    await loadCaptions('abc', {
      fetchTranscript,
      getVideo: async () => freshVideo(0),
      now: () => eightDays,
    });

    expect(fetchTranscript).toHaveBeenCalledWith('abc');
  });

  it('passes a transcript failure through', async () => {
    const load = await loadCaptions('abc', {
      fetchTranscript: vi.fn().mockResolvedValue({
        ok: false,
        reason: 'no-captions',
      }),
    });

    expect(load).toEqual({ ok: false, reason: 'no-captions' });
  });

  it('rejects an ok result with no segments as empty-track', async () => {
    const load = await loadCaptions('abc', {
      fetchTranscript: vi.fn().mockResolvedValue({
        ...result,
        segments: [],
      }),
    });

    expect(load).toEqual({ ok: false, reason: 'empty-track' });
  });

  it('maps an ASR translated track without losing its flags', async () => {
    const fetchTranscript = vi.fn().mockResolvedValue({
      ...result,
      track: 'asr',
      lang: 'vi',
      translated: true,
    });

    const load = await loadCaptions('abc', { fetchTranscript });

    expect(load.ok).toBe(true);
    if (!load.ok) return;
    expect(load.video.transcript.track).toBe('asr');
    expect(load.video.transcript.lang).toBe('vi');
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

```bash
npm test -- tests/captions.test.ts
```

Expected: FAIL with “Cannot find module `@/platform/captions`”.

- [ ] **Step 3: Implement `loadCaptions`**

Required behavior:

- `now = deps.now ?? Date.now`.
- If `deps.getVideo` returns a record and `isTranscriptFresh(record, now(), PARSER_VERSION)` is true, return `{ ok: true, video, cached: true }`.
- Otherwise call `deps.fetchTranscript ?? ((id) => fetchAndroidTranscript(id, { fetch: deps.fetchImpl, timeoutMs: 10_000 }))`.
- On `ok: false`, return it unchanged.
- On `ok: true` with zero segments, return `{ ok: false, reason: 'empty-track' }`.
- Build `VideoRecord` with `transcript.fetchedAt = now()` and `transcript.parserVersion = result.parserVersion`.
- `await deps.putVideo?.(video)`; swallow a write failure so a quota error does not discard a usable transcript.
- A `getVideo` rejection is treated as a cache miss.

- [ ] **Step 4: Run the tests to verify they pass**

```bash
npm test -- tests/captions.test.ts
```

Expected: all six tests PASS.

- [ ] **Step 5: Commit**

```bash
git add mobile/src/platform/captions.ts mobile/tests/captions.test.ts
git commit -m "feat(mobile): load and cache youtube captions"
```

---

### Task 6: Player core adapter

**Files:**
- Create: `mobile/src/platform/player.ts`, `mobile/tests/player.test.ts`
- Modify: none

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces:

```ts
export type PlayerDriver = {
  play(): void;
  pause(): void;
  seekTo(seconds: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  setPlaybackRate(rate: number): void;
  subscribeState(cb: (state: number) => void): () => void;
  subscribeError(cb: (code: number) => void): () => void;
  destroy(): void;
};

export type PlayerAdapter = {
  play(): Promise<void>;
  pause(): void;
  seekTo(ms: number): void;
  setRate(rate: number): void;
  getTimeMs(): number;
  getDurationMs(): number;
  isPaused(): boolean;
  onStateChange(cb: (state: number) => void): () => void;
  onError(cb: (code: number) => void): () => void;
  destroy(): void;
};

export function createPlayerAdapter(driver: PlayerDriver): PlayerAdapter;
```

**P0 review fix (2026-12-13):** `isTimeJump` moved to `mobile/src/spike/time-jump.ts` with `tests/time-jump.test.ts`; it is a spike-only ad heuristic, and `platform/player.ts` keeps only the P1 seam. `PlayerAdapter.play()` stays a promise and is now tested to reject when the driver throws.

- [ ] **Step 1: Write the failing player tests**

Create `mobile/tests/player.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import {
  createPlayerAdapter,
  isTimeJump,
  type PlayerDriver,
} from '@/platform/player';

function driver(overrides: Partial<PlayerDriver> = {}): PlayerDriver {
  return {
    play: vi.fn(),
    pause: vi.fn(),
    seekTo: vi.fn(),
    getCurrentTime: () => 12.345,
    getDuration: () => 60,
    getPlayerState: () => 1,
    setPlaybackRate: vi.fn(),
    subscribeState: () => () => {},
    subscribeError: () => () => {},
    destroy: vi.fn(),
    ...overrides,
  };
}

describe('createPlayerAdapter', () => {
  it('converts seconds to whole milliseconds', () => {
    expect(createPlayerAdapter(driver()).getTimeMs()).toBe(12_345);
    expect(createPlayerAdapter(driver()).getDurationMs()).toBe(60_000);
  });

  it('clamps seeks to the media duration and to zero', () => {
    const d = driver();
    const player = createPlayerAdapter(d);

    player.seekTo(-500);
    player.seekTo(999_000);

    expect(d.seekTo).toHaveBeenNthCalledWith(1, 0);
    expect(d.seekTo).toHaveBeenNthCalledWith(2, 60);
  });

  it('clamps playback rate to 0.5..2', () => {
    const d = driver();
    const player = createPlayerAdapter(d);

    player.setRate(0.1);
    player.setRate(3);

    expect(d.setPlaybackRate).toHaveBeenNthCalledWith(1, 0.5);
    expect(d.setPlaybackRate).toHaveBeenNthCalledWith(2, 2);
  });

  it('reports paused for every state except playing', () => {
    expect(createPlayerAdapter(driver()).isPaused()).toBe(false);
    expect(
      createPlayerAdapter(driver({ getPlayerState: () => 2 })).isPaused(),
    ).toBe(true);
  });

  it('forwards state and error subscriptions and unsubscribes both', () => {
    let stateListener: ((state: number) => void) | null = null;
    let errorListener: ((code: number) => void) | null = null;
    const unsubState = vi.fn();
    const unsubError = vi.fn();
    const player = createPlayerAdapter(
      driver({
        subscribeState: (cb) => {
          stateListener = cb;
          return unsubState;
        },
        subscribeError: (cb) => {
          errorListener = cb;
          return unsubError;
        },
      }),
    );
    const onState = vi.fn();
    const onError = vi.fn();

    const offState = player.onStateChange(onState);
    const offError = player.onError(onError);
    stateListener?.(1);
    errorListener?.(150);
    offState();
    offError();

    expect(onState).toHaveBeenCalledWith(1);
    expect(onError).toHaveBeenCalledWith(150);
    expect(unsubState).toHaveBeenCalledOnce();
    expect(unsubError).toHaveBeenCalledOnce();
  });

  it('destroys the driver once', () => {
    const destroy = vi.fn();
    const player = createPlayerAdapter(driver({ destroy }));

    player.destroy();
    player.destroy();

    expect(destroy).toHaveBeenCalledOnce();
  });
});

describe('isTimeJump', () => {
  it('flags a forward jump larger than the tolerance', () => {
    expect(isTimeJump(10_000, 14_000)).toBe(true);
  });

  it('ignores normal playback progress and small seeks', () => {
    expect(isTimeJump(10_000, 10_500)).toBe(false);
    expect(isTimeJump(10_000, 9_000)).toBe(false);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

```bash
npm test -- tests/player.test.ts
```

Expected: FAIL with “Cannot find module `@/platform/player`”.

- [ ] **Step 3: Implement the adapter**

`createPlayerAdapter`:

- `getTimeMs`/`getDurationMs` round `seconds * 1000`.
- `seekTo(ms)` clamps to `[0, durationMs]` when duration > 0, else `[0, Infinity]`, then calls `driver.seekTo(clampedMs / 1000)`.
- `setRate(rate)` clamps to `0.5..2`.
- `isPaused` is `driver.getPlayerState() !== 1` (1 = YouTube `PLAYING`).
- `onStateChange`/`onError` return the driver's unsubscribe functions.
- `destroy` is idempotent.

`isTimeJump(previousMs, nextMs, toleranceMs = 1500)` returns true only when `nextMs - previousMs > toleranceMs`; backward seeks are allowed and return false.

- [ ] **Step 4: Run the tests to verify they pass**

```bash
npm test -- tests/player.test.ts
```

Expected: all eight tests PASS.

- [ ] **Step 5: Commit**

```bash
git add mobile/src/platform/player.ts mobile/tests/player.test.ts
git commit -m "feat(mobile): add player adapter core"
```

---

### Task 7: YouTube IFrame driver and API loader

**Files:**
- Create: `mobile/src/platform/youtube-player.ts`, `mobile/tests/youtube-player.test.ts`
- Modify: none

**Interfaces:**
- Consumes: `PlayerDriver` and `PlayerAdapter` from Task 6.
- Produces:

```ts
export type YouTubePlayerInstance = {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  setPlaybackRate(rate: number): void;
  addEventListener(event: string, cb: (event: { data: number }) => void): void;
  destroy(): void;
};

export type YouTubeApi = {
  Player: new (element: HTMLElement, options: unknown) => YouTubePlayerInstance;
};

export function loadYouTubeApi(): Promise<YouTubeApi>;
export function createYouTubePlayerDriver(
  target: HTMLElement,
  videoId: string,
  options?: { api?: YouTubeApi; loadApi?: () => Promise<YouTubeApi>; origin?: string },
): Promise<PlayerDriver>;
export function mountYouTubePlayer(
  target: HTMLElement,
  videoId: string,
  options?: { api?: YouTubeApi; loadApi?: () => Promise<YouTubeApi>; origin?: string },
): Promise<PlayerAdapter>;
```

- [ ] **Step 1: Write the failing driver test**

Create `mobile/tests/youtube-player.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import {
  createYouTubePlayerDriver,
  type YouTubeApi,
  type YouTubePlayerInstance,
} from '@/platform/youtube-player';

function fakeApi() {
  const instance = {
    playVideo: vi.fn(),
    pauseVideo: vi.fn(),
    seekTo: vi.fn(),
    getCurrentTime: vi.fn(() => 1.5),
    getDuration: vi.fn(() => 10),
    getPlayerState: vi.fn(() => 1),
    setPlaybackRate: vi.fn(),
    addEventListener: vi.fn(),
    destroy: vi.fn(),
  } satisfies YouTubePlayerInstance;

  let captured: {
    element: HTMLElement;
    options: {
      videoId: string;
      playerVars: Record<string, unknown>;
      events: {
        onReady: () => void;
        onStateChange: (event: { data: number }) => void;
        onError: (event: { data: number }) => void;
      };
    };
  } | null = null;

  const api: YouTubeApi = {
    Player: class {
      constructor(element: HTMLElement, options: unknown) {
        captured = { element, options: options as never };
        queueMicrotask(() => captured?.options.events.onReady());
        return instance;
      }
    } as never,
  };

  return { api, instance, captured: () => captured };
}

describe('createYouTubePlayerDriver', () => {
  it('mounts the video and resolves after onReady', async () => {
    const host = document.createElement('div');
    const { api, captured } = fakeApi();

    const driver = await createYouTubePlayerDriver(host, 'abc123', { api });

    expect(captured()?.element).toBe(host);
    expect(captured()?.options.videoId).toBe('abc123');
    expect(captured()?.options.playerVars.playsinline).toBe(1);
    expect(driver.getCurrentTime()).toBe(1.5);
  });

  it('delegates transport calls and unsubscribes listeners', async () => {
    const { api, instance } = fakeApi();
    const driver = await createYouTubePlayerDriver(
      document.createElement('div'),
      'abc123',
      { api },
    );
    const onState = vi.fn();
    const onError = vi.fn();
    const unsubState = driver.subscribeState(onState);
    const unsubError = driver.subscribeError(onError);

    driver.play();
    driver.pause();
    driver.seekTo(3);
    driver.setPlaybackRate(0.75);
    driver.destroy();

    expect(instance.playVideo).toHaveBeenCalledOnce();
    expect(instance.pauseVideo).toHaveBeenCalledOnce();
    expect(instance.seekTo).toHaveBeenCalledWith(3, true);
    expect(instance.setPlaybackRate).toHaveBeenCalledWith(0.75);
    expect(instance.addEventListener).toHaveBeenCalledWith(
      'onStateChange',
      expect.any(Function),
    );
    expect(instance.addEventListener).toHaveBeenCalledWith(
      'onError',
      expect.any(Function),
    );
    expect(instance.destroy).toHaveBeenCalledOnce();
    unsubState();
    unsubError();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
npm test -- tests/youtube-player.test.ts
```

Expected: FAIL with “Cannot find module `@/platform/youtube-player`”.

- [ ] **Step 3: Implement the loader and driver**

`loadYouTubeApi()`:

- If `window.YT?.Player` exists, resolve it.
- Otherwise create a module-level promise: append `https://www.youtube.com/iframe_api` script once, resolve on the existing `onYouTubeIframeAPIReady` callback (chain it if present).
- Reject on script error.
- Do not load the script in unit tests; tests inject `api`.

`createYouTubePlayerDriver(target, videoId, options)`:

- `api = options.api ?? await (options.loadApi ?? loadYouTubeApi)()`.
- Construct with `playerVars: { controls: 1, rel: 0, modestbranding: 1, playsinline: 1, origin: options.origin ?? window.location.origin }`.
- Resolve on `events.onReady`; reject if the constructor throws.
- `subscribeState`/`subscribeError` register `onStateChange`/`onError` listeners and return unsubscribe no-ops (the YT instance has no removeEventListener).
- `destroy` calls `player.destroy()`.

`mountYouTubePlayer` composes `createPlayerAdapter` from Task 6.

- [ ] **Step 4: Run the test to verify it passes**

```bash
npm test -- tests/youtube-player.test.ts
```

Expected: both tests PASS.

- [ ] **Step 5: Commit**

```bash
git add mobile/src/platform/youtube-player.ts mobile/tests/youtube-player.test.ts
git commit -m "feat(mobile): mount youtube iframe player"
```

**P0 result (2026-12-13):** `capacitor://localhost` is rejected by YouTube with **error 153**; the IFrame API mounts and plays when the same bundle is served from an http origin via the dev-only `server.url`. The default scheme cannot host the player; the production-origin decision is recorded as blocker 1 in `mobile-spike-results.md`.

---

### Task 8: Loop runner over `lib/loop.ts`

**Files:**
- Create: `mobile/src/platform/loop-runner.ts`, `mobile/tests/loop-runner.test.ts`
- Modify: none

**Interfaces:**
- Consumes: `createLoopState`, `loopStop`, `loopTick`, `LoopAction`, `LoopConfig`, `LoopState`, `LoopStopReason` from `@riff/lib/loop`.
- Produces:

```ts
export type LoopRunner = {
  start(config: LoopConfig): void;
  stop(reason?: LoopStopReason): void;
  tick(nowMs: number, currentTimeMs: number, frameMs?: number): LoopAction[];
  getState(): LoopState | null;
};

export function createLoopRunner(apply: (action: LoopAction) => void): LoopRunner;
```

- [ ] **Step 1: Write the failing loop tests**

Create `mobile/tests/loop-runner.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { createLoopRunner } from '@/platform/loop-runner';

describe('createLoopRunner', () => {
  it('arms one pass with a seek lead and play', () => {
    const apply = vi.fn();
    const runner = createLoopRunner(apply);

    runner.start({ startMs: 1_000, endMs: 2_000, repeats: 1, gapMs: 0 });
    runner.tick(0, 1_000);

    expect(apply).toHaveBeenNthCalledWith(1, { type: 'seek', toMs: 850 });
    expect(apply).toHaveBeenNthCalledWith(2, { type: 'play' });
  });

  it('pauses and rewinds at the riff end, then completes', () => {
    const apply = vi.fn();
    const runner = createLoopRunner(apply);
    runner.start({ startMs: 1_000, endMs: 2_000, repeats: 1, gapMs: 0 });
    runner.tick(0, 1_000);

    runner.tick(0, 2_500);
    expect(apply).toHaveBeenLastCalledWith({
      type: 'gap',
      gapMs: 0,
      repeatIndex: 1,
    });
    expect(runner.getState()?.phase).toBe('gap');

    runner.tick(0, 2_500);
    expect(apply).toHaveBeenLastCalledWith({ type: 'done' });
    expect(runner.getState()?.phase).toBe('done');
  });

  it('stops a running loop with pause', () => {
    const apply = vi.fn();
    const runner = createLoopRunner(apply);
    runner.start({ startMs: 1_000, endMs: 2_000 });
    runner.tick(0, 1_000);

    runner.stop('hidden');

    expect(apply).toHaveBeenLastCalledWith({ type: 'pause' });
    expect(runner.getState()?.phase).toBe('idle');
    expect(runner.getState()?.stopReason).toBe('hidden');
  });

  it('does not tick before start or after stop', () => {
    const apply = vi.fn();
    const runner = createLoopRunner(apply);

    expect(runner.tick(0, 0)).toEqual([]);
    expect(apply).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

```bash
npm test -- tests/loop-runner.test.ts
```

Expected: FAIL with “Cannot find module `@/platform/loop-runner`”.

- [ ] **Step 3: Implement the runner**

Required behavior:

- `start` replaces any current state with `createLoopState(config)`.
- `tick` returns `[]` when there is no state; otherwise call `loopTick(state, nowMs, currentTimeMs, { frameMs })`, apply every action in order, store the next state, and return the actions.
- `stop` calls `loopStop(state, reason)` and applies its actions; a second stop is a no-op.
- Never compute loop timing locally; `lib/loop.ts` owns it.

- [ ] **Step 4: Run the tests to verify they pass**

```bash
npm test -- tests/loop-runner.test.ts
```

Expected: all four tests PASS.

- [ ] **Step 5: Commit**

```bash
git add mobile/src/platform/loop-runner.ts mobile/tests/loop-runner.test.ts
git commit -m "feat(mobile): drive riff loops through lib loop state machine"
```

---

### Task 9: Spike screen integration

**Files:**
- Create: `mobile/src/spike/spike-state.ts`, `mobile/src/spike/SpikeScreen.tsx`, `mobile/tests/spike-state.test.ts`
- Modify: `mobile/src/App.tsx`

**Interfaces:**
- Consumes: `loadCaptions`, `mobileStorage`, `mountYouTubePlayer`, `createLoopRunner`, `parseYouTubeUrl`.
- Produces:

```ts
export type SpikeState =
  | { status: 'idle' }
  | { status: 'loading'; videoId: string }
  | { status: 'ready'; video: VideoRecord; cached: boolean; elapsedMs: number }
  | { status: 'error'; reason: string };

export function spikeReduce(
  state: SpikeState,
  action:
    | { type: 'load'; videoId: string }
    | { type: 'success'; video: VideoRecord; cached: boolean; elapsedMs: number }
    | { type: 'failure'; reason: string }
    | { type: 'reset' },
): SpikeState;
```

- [ ] **Step 1: Write the failing reducer test**

Create `mobile/tests/spike-state.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { spikeReduce, type SpikeState } from '@/spike/spike-state';
import type { VideoRecord } from '@riff/lib/storage';

const video: VideoRecord = {
  videoId: 'abc',
  title: 'Video',
  channel: 'Channel',
  durationMs: 60_000,
  thumbnailUrl: 'https://example.com/thumb.jpg',
  transcript: {
    segments: [{ id: 'seg_0', startMs: 0, endMs: 2_000, text: 'hello' }],
    track: 'manual',
    format: 'srv3',
    lang: 'en',
    fetchedAt: 1,
    parserVersion: 2,
  },
};

describe('spikeReduce', () => {
  it('moves idle -> loading -> ready', () => {
    const loading = spikeReduce(
      { status: 'idle' },
      { type: 'load', videoId: 'abc' },
    );
    expect(loading).toEqual({ status: 'loading', videoId: 'abc' });

    const ready = spikeReduce(loading, {
      type: 'success',
      video,
      cached: false,
      elapsedMs: 42,
    });
    expect(ready).toEqual({
      status: 'ready',
      video,
      cached: false,
      elapsedMs: 42,
    });
  });

  it('moves loading -> error with a reason', () => {
    const error = spikeReduce(
      { status: 'loading', videoId: 'abc' },
      { type: 'failure', reason: 'no-captions' },
    );
    expect(error).toEqual({ status: 'error', reason: 'no-captions' });
  });

  it('resets to idle from every state', () => {
    const states: SpikeState[] = [
      { status: 'loading', videoId: 'abc' },
      { status: 'ready', video, cached: true, elapsedMs: 1 },
      { status: 'error', reason: 'blocked' },
    ];
    for (const state of states) {
      expect(spikeReduce(state, { type: 'reset' })).toEqual({ status: 'idle' });
    }
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
npm test -- tests/spike-state.test.ts
```

Expected: FAIL with “Cannot find module `@/spike/spike-state`”.

- [ ] **Step 3: Implement `spikeReduce`**

Pure switch over the four actions. `load` always replaces with loading; `success`/`failure` only make sense from loading but may replace any state; `reset` always returns idle.

- [ ] **Step 4: Build the spike screen**

`SpikeScreen.tsx` requirements:

- URL input + **Tải** button; `parseYouTubeUrl` rejects with an inline message.
- On load: dispatch `load`, start `performance.now()`, call `loadCaptions(videoId, { fetchImpl: nativeFetch, getVideo: (id) => mobileStorage.getVideo(id), putVideo: (v) => mobileStorage.putVideo(v) })`; on success dispatch `success` with elapsed; on failure dispatch `failure`.
- Render `video.title`, `channel`, segment count, first five segments with start time, cached badge, elapsed ms.
- Mount the player into a `<div ref>` after success: `await mountYouTubePlayer(el, videoId)`; keep it in a ref and destroy on unmount/video change.
- Transport: **Phát**, **Dừng**, and per-segment **Loop**.
- Loop: select a segment, `createLoopRunner` with `apply` mapping actions to the adapter. Use one `requestAnimationFrame` loop:
  - track `lastFrameAt`, compute `frameMs`;
  - call `runner.tick(performance.now(), adapter.getTimeMs(), frameMs)`;
  - on `pause` action, read `adapter.getTimeMs()` before applying and compute `driftMs = time - segment.endMs`, store it;
  - on `done`, stop the rAF loop.
- `isTimeJump(previousTimeMs, currentTimeMs)` checked each frame while looping; on jump call `runner.stop('ad')` and show “Có thể đang quảng cáo — bấm Loop lại”.
- Listen to player errors: `101/150` → “Video không cho nhúng”; `2/5/100` → “Không phát được video”.
- On unmount: cancel rAF, stop loop with `'user'`, destroy adapter.
- Show `driftMs` and loop phase as diagnostic text.
- Update `App.tsx` to render `<SpikeScreen />` instead of the placeholder.

Keep styling minimal (Tailwind utility classes); this screen is deleted after P0.

- [ ] **Step 5: Run the reducer test and the build**

```bash
npm test -- tests/spike-state.test.ts
npm run build
```

Expected: reducer tests PASS; build succeeds.

- [ ] **Step 6: Commit**

```bash
git add mobile/src/spike mobile/src/App.tsx mobile/tests/spike-state.test.ts
git commit -m "feat(mobile): add p0 spike screen"
```

---

### Task 10: Caption bench

**Files:**
- Create: `mobile/src/spike/caption-bench.ts`, `mobile/src/spike/CaptionBench.tsx`, `mobile/tests/caption-bench.test.ts`
- Modify: `mobile/src/spike/SpikeScreen.tsx`

**Interfaces:**
- Consumes: `loadCaptions` from Task 5.
- Produces:

```ts
export type BenchEntry = {
  url: string;
  videoId: string | null;
  ok: boolean;
  reason?: string;
  elapsedMs: number;
  segmentCount?: number;
};

export type BenchSummary = {
  total: number;
  parsed: number;
  succeeded: number;
  failed: number;
  successRate: number;
  p50Ms: number;
  p95Ms: number;
};

export function percentile(values: number[], p: number): number;
export function summarizeBench(entries: BenchEntry[]): BenchSummary;
```

- [ ] **Step 1: Write the failing bench tests**

Create `mobile/tests/caption-bench.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { percentile, summarizeBench } from '@/spike/caption-bench';

describe('percentile', () => {
  it('uses nearest-rank percentiles', () => {
    expect(percentile([], 50)).toBe(0);
    expect(percentile([10, 20, 30, 40], 50)).toBe(20);
    expect(percentile([10, 20, 30, 40], 95)).toBe(40);
  });
});

describe('summarizeBench', () => {
  it('counts parsed, succeeded, failed and latencies', () => {
    const summary = summarizeBench([
      { url: 'a', videoId: 'a', ok: true, elapsedMs: 10, segmentCount: 5 },
      { url: 'b', videoId: 'b', ok: true, elapsedMs: 20, segmentCount: 7 },
      { url: 'c', videoId: 'c', ok: false, reason: 'no-captions', elapsedMs: 30 },
      { url: 'd', videoId: null, ok: false, reason: 'bad-url', elapsedMs: 0 },
    ]);

    expect(summary).toEqual({
      total: 4,
      parsed: 3,
      succeeded: 2,
      failed: 1,
      successRate: 2 / 3,
      p50Ms: 20,
      p95Ms: 30,
    });
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

```bash
npm test -- tests/caption-bench.test.ts
```

Expected: FAIL with “Cannot find module `@/spike/caption-bench`”.

- [ ] **Step 3: Implement the summary**

- `percentile` sorts ascending and uses nearest-rank: `sorted[Math.max(0, Math.ceil((p / 100) * n) - 1)]`; empty → 0.
- `summarizeBench` counts only entries with a non-null `videoId` as `parsed`; `succeeded`/`failed` count parsed entries; `successRate` is `succeeded / parsed` or 0; p50/p95 use `elapsedMs` of parsed entries.

- [ ] **Step 4: Build the bench UI**

`CaptionBench.tsx` requirements:

- Textarea with one URL per line, prefilled with 3 placeholder URLs (not hard-coded copyrighted content).
- **Chạy** button; sequential loop, `parseYouTubeUrl` per line, `loadCaptions` with `getVideo: async () => null` (bypass cache), `putVideo: async () => {}`, `now: Date.now`.
- 750ms delay between runs.
- Table: URL, ok/reason, latency, segments.
- Summary line from `summarizeBench`.
- **Copy JSON** button using `navigator.clipboard.writeText(JSON.stringify(entries, null, 2))`.
- Disable the button while running; show progress `x/y`.
- Mount `<CaptionBench />` below the player in `SpikeScreen`.

- [ ] **Step 5: Run the tests and build**

```bash
npm test -- tests/caption-bench.test.ts
npm run build
```

Expected: tests PASS; build succeeds.

- [ ] **Step 6: Commit**

```bash
git add mobile/src/spike mobile/tests/caption-bench.test.ts
git commit -m "feat(mobile): add caption bench for p0 spike"
```

---

### Task 11: Device run, measurements, go/no-go

**Files:**
- Create: `docs/product-truth/projects/riff/mobile-spike-results.md`
- Modify: none in `mobile/` unless the run exposes a blocker

**Interfaces:**
- Consumes: everything from Tasks 1–10.
- Produces: a written P0 verdict with real numbers, and a list of blockers for P1.

- [x] **Step 1: Run the full test suite**

```bash
cd /Users/namnguyen/Workspace/riff/mobile
npm test
```

Expected: all P0 tests PASS.

- [x] **Step 2: Build and install the current bundle**

iOS execution (2026-12-13): `npm run build` → `npx cap sync ios` → `xcodebuild … -scheme App -destination 'platform=iOS Simulator,id=59EA5042-…'` → `simctl install/launch`. The Android shell/APK below was deferred by the platform override.

```bash
npm run build
npx cap sync android
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
cd android
./gradlew assembleDebug
cd ..
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n com.riffecho.app/.MainActivity
```

Expected: app launches on the emulator/device.

- [x] **Step 3: Run the caption bench with 20 URLs**

Use the categories from the spec:

- 5 manual EN captions
- 5 ASR EN
- 2 native VI tracks
- 2 `tlang`-only
- 2 music/`[music]`
- 1 long video (>1h)
- 1 Shorts
- 1 age-restricted (expected fail)
- 1 live (expected fail)
- 1 no-caption (expected fail)

Paste the JSON into the results doc. Record p50/p95 and every failure reason.

- [x] **Step 4: Run the loop test**

For 10 segments (4–12s), run 5 loops each. Record:

- requested start/end;
- actual pause time and `driftMs`;
- median and p95 drift;
- behavior at 0.75×, 1×, 1.25×;
- one ad run, one rotation run, one background/foreground run.

- [ ] **Step 5: Check the platform edge cases** (iOS-only, partial — see the execution result)

- Player mounts on Android `https://localhost`.
- If iOS simulator is available, mount the same screen and record whether `capacitor://localhost` works.
- `101/150` shows the embed error.
- Backgrounding pauses playback and stops the loop.
- Rotating does not crash or lose the current segment.
- IndexedDB survives an app restart; the cached video badge appears on reload.

- [x] **Step 6: Write the results doc**

Create `docs/product-truth/projects/riff/mobile-spike-results.md` with:

```md
# RiffEcho Mobile — P0 Spike Results

- Date:
- Device/emulator:
- Android version / WebView:
- iOS simulator:
- Node / Capacitor:
- Branch / commit:

## Caption bench

| # | Category | URL | OK | Reason | Latency | Segments |
|---|---|---|---|---|---|---|

Summary: total / parsed / succeeded / failed / success rate / p50 / p95.

## Loop drift

| # | Segment | Start | End | Drift @0.75x | Drift @1x | Drift @1.25x |
|---|---|---|---|---|---|---|

Median / p95.

## Player checks

- Mount:
- Play / pause / seek:
- Embed error:
- Ad behavior:
- Background:
- Rotation:
- Fullscreen:

## Verdict

- Caption success ≥ 80% of videos with captions: yes/no
- Loop median ≤ 250ms, p95 ≤ 500ms: yes/no
- IFrame API stable on Android WebView: yes/no
- No server/CORS workaround needed: yes/no

**Decision:** GO / NO-GO

## Blockers for P1

-
```

- [x] **Step 7: Commit**

```bash
cd /Users/namnguyen/Workspace/riff
git add docs/product-truth/projects/riff/mobile-spike-results.md
git commit -m "docs(mobile): record p0 spike results and go/no-go"
```

**P0 execution result (2026-12-13):** iOS simulator only. Caption bench 21 URLs covering every spec category → **17/21 (81%)**, p50 194 ms, p95 366 ms; all 17 videos with an English track parsed (100%). Loop matrix 150 passes at 0.75×/1×/1.25× → medians 193/190/192 ms, p95 198/198/199 ms. IndexedDB survives relaunch. `capacitor://localhost` is rejected by YouTube with **error 153**; the IFrame mounts on a dev-only http origin. Verdict **GO for P1, iOS-only**, with the production origin as blocker 1. Full numbers and accepted deferrals: [`mobile-spike-results.md`](../../product-truth/projects/riff/mobile-spike-results.md).

---

## Self-Review

**Spec coverage (P0 only):** Task 1 covers the package boundary; Task 2 the native shells and SDK floors; Task 3 the native HTTP path; Task 4 storage; Task 5 caption acquisition/cache/errors; Tasks 6–8 the IFrame player and loop; Tasks 9–10 the measurable spike; Task 11 the device run and verdict. P1–P4 are intentionally outside this plan.

**Review Focus coverage:** Task 3 tests non-2xx, 204, abort and native rejection; Task 4 tests mixed keys, removal, byte size and quota; Task 5 tests cache hit/stale, empty track, ASR and failure passthrough (the `translated`/`tlang` path is P1, not P0); Task 6 tests clamping/subscriptions; Task 7 tests mount/delegation; Task 8 tests one-pass/gap/stop; Task 11 checks origin, embed error, ad, background and rotation on the device.

**Type consistency:** `NativeHttpClient`, `PlayerDriver`, `PlayerAdapter`, `LoopRunner`, `CaptionLoad` and `BenchEntry` are defined once and consumed with the same names in later tasks. `loadCaptions` returns `CaptionLoad`, not `TranscriptResult`; `spikeReduce` consumes `VideoRecord`; `createLoopRunner` returns `LoopAction[]`.

**Proportion:** This plan is deliberately P0-sized. It specifies interfaces, tests and exact config values; it does not write the product UI or the full caption parser.
