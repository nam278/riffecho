# RiffEcho Mobile — P0 Spike Results

- Date: 2026-12-13
- Scope: **iOS simulator only**; the Android shell/APK was not built on this branch and the Android WebView gate is deferred by decision (weak Mac), not failed.
- iOS simulator: iPhone 18 Pro, iOS 27.2, WKWebView from Safari 27.2 (`59EA5042-1AFA-411C-834A-0C6ECBB55D6A`)
- Node / Capacitor / Xcode: Node 24.24.0 · Capacitor 9.2.0 · Xcode 27.2
- Branch / commits: `feat/mobile-p0-spike` · code `5e95d52`; this doc and the review-fix commit follow it.

## Caption bench

Method: the in-app **Caption bench** ran 21 public YouTube URLs sequentially with a 750 ms gap and no cache. Each URL goes `parseYouTubeUrl` → `loadCaptions` → `fetchAndroidTranscript` (InnerTube ANDROID) through `CapacitorHttp` (native URLSession), then the shared srv3/json3 parser. Fresh network only; no IndexedDB reads. The list covers every category the spec asks for; native-VI and tlang-only membership was verified by probing the InnerTube track list before the run.

| # | Category | Video | OK | Reason | Latency | Segments | Track/lang |
|---|---|---|---|---|---|---|---|
| 1 | manual EN / music | `dQw4w9WgXcQ` | yes | — | 329 ms | 32 | manual/en |
| 2 | manual EN / music | `kJQP7kiw5Fk` | yes | — | 223 ms | 43 | manual/en |
| 3 | manual EN | `JGwWNGJdvx8` | yes | — | 216 ms | 50 | manual/en |
| 4 | tlang-only (no VI track) | `RgKAFK5djSk` | yes | — | 203 ms | 41 | manual/en |
| 5 | tlang-only (no VI track) | `CevxZvSJLk8` | yes | — | 200 ms | 23 | manual/en |
| 6 | ASR EN | `aqz-KE-bpKQ` | yes | — | 192 ms | 22 | asr/en |
| 7 | ASR EN | `60ItHLz5WEA` | yes | — | 210 ms | 30 | asr/en |
| 8 | ASR EN | `XShx_KTJSB8` | yes | — | 235 ms | 484 | asr/en |
| 9 | ASR EN | `Y2NgeiX2uYI` | yes | — | 228 ms | 198 | asr/en |
| 10 | ASR EN | `uSOZaWMVv8c` | yes | — | 402 ms | 1892 | asr/en |
| 11 | native VI (+EN) | `arj7oStGLkU` | yes | — | 183 ms | 212 | manual/en |
| 12 | native VI (+EN) | `H14bBuluwB8` | yes | — | 192 ms | 81 | manual/en |
| 13 | Shorts | `lNVN_JStszU` | yes | — | 191 ms | 2 | asr/en |
| 14 | manual EN | `iG9CE55wbtY` | yes | — | 191 ms | 276 | manual/en |
| 15 | long >1h (6598 s) | `kyQKD-BgSA8` | yes | — | 366 ms | 1540 | asr/en-US |
| 16 | age-restricted | `K3ITdPPBZEQ` | no | `login-required` | 106 ms | — | — |
| 17 | live | `gCNeDWCI0vo` | no | `live-unsupported` | 123 ms | — | — |
| 18 | no English track (ko only) | `9bZkp7q19f0` | no | `no-captions` | 120 ms | — | — |
| 19 | no caption | `nfWlot6h_JM` | no | `no-captions` | 126 ms | — | — |
| 20 | manual EN / music | `2Vv-BfVoq4g` | yes | — | 176 ms | 28 | manual/en |
| 21 | manual EN / music | `OPf0YbXqDm0` | yes | — | 194 ms | 49 | manual/en |

Summary: **21 total · 21 parsed · 17 succeeded · 4 failed · 81% overall · p50 194 ms · p95 366 ms**. All **17/17 videos that returned an English track parsed successfully (100%)**. The four failures are the three expected-fail categories (age-restricted, live, no-caption) plus `9bZkp7q19f0`, which only has a Korean ASR track. `login-required` and `live-unsupported` are the correct reasons, not generic fetch errors. Gate: ≥80% of videos with captions → **pass**.

The app's per-entry JSON export is rendered in the bench's `<details>` block; the table above is its transcription. The earlier plan instruction to paste the JSON is superseded by this table.

Category coverage: 6 manual EN, 5 ASR EN, 2 native VI, 2 tlang-only, 4 music, 1 >1h, 1 Shorts, 1 age-restricted, 1 live, 2 no-English. The P0 loader is English-only by design: the native-VI TED videos also carry English, so it selects `manual/en`; it does not yet request a VI track or `tlang=vi` (P1). The tlang-only pair has no native VI track and is translatable.

Supporting sample (first run, before the category pass): 20 music/talk URLs → **18/20 (90%)**, p50 183 ms, p95 201 ms; the only failures were `9bZkp7q19f0` and `nfWlot6h_JM` with `no-captions`.


## Loop drift

Method: one pass per loop through `lib/loop.ts` on Big Buck Bunny (`aqz-KE-bpKQ`). Ten 4-second riffs starting at 10 s, 20 s … 100 s; five passes per riff at each rate; `repeats: 1`, `gapMs: 0`. `driftMs` = video time read at the pause action − riff `endMs`. It includes the 200 ms design tail and the rAF safety margin; it is pause latency, not accumulated A/V drift.

| Rate | Runs | Median | p95 |
|---|---|---|---|
| 0.75× | 50 | 193 ms | 198 ms |
| 1× | 50 | 190 ms | 198 ms |
| 1.25× | 50 | 192 ms | 199 ms |

Every one of the 150 passes stopped inside a 183–201 ms band. Supporting run: one 11 s paragraph, 20 passes at 1× → 183–199 ms, **median 193 ms, p95 198 ms**. Re-run after the timer-ownership cleanup: 20/20 passes, 183–200 ms, **median 191 ms, p95 199 ms**.

Gate: median ≤250 ms and p95 ≤500 ms → **pass at all three rates**.

## Player checks

- **Mount:** default `capacitor://localhost` → YouTube error **153** (“Video player configuration error”). With a dev-only `server.url` HTTP origin (`http://192.168.1.132:5173`) the same screen mounts and plays. This is the critical P0 origin finding.
- **Play / pause / seek:** pass on the HTTP origin; the player advanced, seeks to 10–104 s worked, and each pass paused at the riff end.
- **Embed error:** 153 surfaced as “Origin bị YouTube chặn”. The 101/150 and 2/5/100 copy exists and is unit-tested, but no 101/150 video was exercised on the simulator (accepted as deferred; the branch was not blocked on it).
- **Ad behavior:** no real ad observed. The forward-jump heuristic initially fired on the loop’s own seek; fixed with an arm frame + seek-settled gate before judging jumps. The pure `isTimeJump` rule is unit-tested, but a real ad insertion remains unmeasured.
- **Background:** partial. Launching Settings stops the loop (phase returns to `idle` and the video is paused on return), but the YouTube iframe kept playing for a few seconds while backgrounded because WKWebView suspends JS before `visibilitychange` lands. P1 must use `@capacitor/app` `appStateChange` to pause proactively.
- **Rotation / fullscreen:** not run. This Xcode install ships only the `simctl` runtime (no `Simulator.app` UI), so rotation and the IFrame fullscreen button cannot be triggered headlessly. Accepted as deferred for P0; must be covered before the P1 UI ships.
- **Bluetooth route change:** not run; P0 records no audio, so there is no audio route to exercise yet.
- **Storage:** pass. The cached badge appeared after terminating and relaunching the app (`cache · 10–16 ms`), so IndexedDB survives reload and the `VideoRecord` round-trips.
- **Safe area:** pass on iPhone 18 Pro; content clears the notch and home indicator.

**Controller acceptance (2026-12-13):** rotation, fullscreen, a real ad insertion, 101/150 embed copy and a Bluetooth route change are explicitly accepted as **unmeasured for P0** for the reasons above. They do not change the go/no-go because the four measured gates (captions, loop timing, IFrame playback, IndexedDB) pass; P1 owns a follow-up check for each before UI work. Background is recorded as **partial**, not passed.


## Verdict

- Caption success ≥80% of videos with captions: **yes** (17/17 captioned; 81% of the whole category sample).
- Loop median ≤250 ms, p95 ≤500 ms: **yes**, 190–193 ms median and 198–199 ms p95 across 0.75×/1×/1.25×.
- IFrame API stable on iOS WKWebView: **yes, but only behind an http(s) origin**; the default Capacitor scheme is rejected with 153.
- No server/CORS workaround needed: **captions yes** (native HTTP, no CORS); **player no** — it needs a real HTTP(S) origin, which currently comes from a dev-only Vite server. The ATS web-content exception used for that run was reverted from `Info.plist` after measurement, and `SPIKE_SERVER_URL` is now honored only when `NODE_ENV=development`.

**Decision: GO for P1**, conditional on solving the iOS WebView origin (blocker 1). Neither stop condition triggered: captions are far above 60%, and the IFrame API works on iOS once an http(s) origin exists.

Verdict is **iOS-only**: the Android WebView gate (origin, captions, loop) has not been measured.

## P1.0 — Production origin (2026-12-13, ticket #162)

Variants tried on the default `capacitor://localhost` scheme, same spike screen, iPhone 18 Pro simulator:

| Variant | Result |
|---|---|
| `origin: window.location.origin` (`capacitor://localhost`) | YouTube error **153** |
| `origin` omitted | YouTube error **153** |
| `origin: 'https://www.youtube.com'` | YouTube error **153** |

No scheme-only variant works. Decision: **embedded loopback HTTP server**.

- `mobile/ios/App/App/LocalServer.swift` (`NWListener`) serves the bundled `public` directory from `http://127.0.0.1:51823`; it binds loopback only and starts in `AppDelegate.didFinishLaunching`. SPA fallback to `index.html`; traversal contained to `public`.
- `capacitor.config.ts` defaults `server.url` to that origin (`LOCAL_SERVER_ORIGIN`); `SPIKE_SERVER_URL` still overrides only under `NODE_ENV=development` (and only that dev override sets the unscoped Android `cleartext` flag — the production default does not). `cap sync ios` must run before `xcodebuild`.
- ATS: `NSAllowsLocalNetworking` + an `127.0.0.1` exception (no arbitrary loads).

Verification (no dev server running): app booted from the embedded bundle, captions loaded in 327–387 ms, player mounted with the real thumbnail, and one autoloop pass at segment 255.0 s finished `phase: done · drift: 187ms · time 254.96s`. **Blocker 1 is resolved.**

Residual risks: fixed port 51823 (collision if another process in the simulator host binds it; the listener retries and `start()` waits for bind); Android still needs its own origin check (`https://localhost` may just work there, unverified); server lifetime/restart behaviour on backgrounding is P1.5 scope. The spike screen's origin selector is a dev harness only (`src/spike/`, deleted with the spike) and must not reach product UI.

Community references (2026-12-13): root cause is the missing/incorrect HTTP `Referer` on custom-scheme embeds — [ionic-team/capacitor#8205](https://github.com/ionic-team/capacitor/issues/8205) (closed without a framework fix), [angular/components#32244](https://github.com/angular/components/issues/32244). Alternatives: hosted HTTPS relay page ([dev.to write-up](https://dev.to/davidvesely/fixing-youtube-error-153-in-ios-capacitor-apps-a-simple-proxy-solution-607)) — needs a server, rejected here; [Cap-go/capacitor-youtube-player](https://github.com/Cap-go/capacitor-youtube-player) native player + Referer patch — patches Capacitor core at sync. The in-app loopback server matches [Kebechet/Maui.Hybrid.YouTube.Embed](https://github.com/Kebechet/Maui.Hybrid.YouTube.Embed) (MAUI iOS embeds served from `127.0.0.1`).

## Blockers for P1

1. **iOS origin — resolved by P1.0 (#162, 2026-12-13).** The app now serves its own bundle from `http://127.0.0.1:51823` via an embedded loopback server; no dev server, no arbitrary ATS loads. See the P1.0 section above. Android origin remains unverified.
2. **Android deferred.** No Android shell/APK is committed on this branch; caption/loop/origin behavior on Android WebView is unverified.
3. **Caption selection is P0-narrow.** The loader fetches English only. Native-VI selection, `tlang=vi`, and a `translated: true` result path are not implemented or exercised; the bench's native-VI pair succeeds because both videos also carry English. P1 must add and test those branches before translation work.
4. **Runtime edge checks.** Real ad interruption, rotation, fullscreen, 101/150 and Bluetooth route changes are accepted as unmeasured for P0 (see the controller-acceptance note); background is partial and needs `@capacitor/app` `appStateChange` before P1 playback.
5. **Network realism.** All numbers come from the simulator on LAN Wi-Fi; real-device cellular latency and caption variability are unknown.
