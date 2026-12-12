# RiffEcho Mobile — P0 Spike Results

- Date: 2026-12-13
- Scope: **iOS simulator only**; Android shell/APK and Android WebView gate deferred by decision (weak Mac), not failed.
- iOS simulator: iPhone 18 Pro, iOS 27.2, WKWebView from Safari 27.2 (`59EA5042-1AFA-411C-834A-0C6ECBB55D6A`)
- Node / Capacitor / Xcode: Node 24.24.0 · Capacitor 9.2.0 · Xcode 27.2
- Branch / commits: `feat/mobile-p0-spike` · `c2ec4a2` (results doc updates `c3a5508`, `64fc634`)

## Caption bench

Method: the in-app **Caption bench** ran 20 public YouTube URLs sequentially with a 750 ms gap and no cache. Each URL goes `parseYouTubeUrl` → `loadCaptions` → `fetchAndroidTranscript` (InnerTube ANDROID) through `CapacitorHttp` (native URLSession), then the shared srv3/json3 parser. Fresh network only; no IndexedDB reads.

| # | Category | Video | OK | Reason | Latency | Segments | Track/lang |
|---|---|---|---|---|---|---|---|
| 1 | music / ASR | `aqz-KE-bpKQ` | yes | — | 317 ms | 22 | asr/en |
| 2 | talk / manual | `jNQXAC9IVRw` | yes | — | 173 ms | 4 | manual/en |
| 3 | music / manual | `dQw4w9WgXcQ` | yes | — | 193 ms | 32 | manual/en |
| 4 | music / no caption | `9bZkp7q19f0` | no | `no-captions` | 121 ms | — | — |
| 5 | music / manual | `kJQP7kiw5Fk` | yes | — | 194 ms | 43 | manual/en |
| 6 | music / manual | `JGwWNGJdvx8` | yes | — | 192 ms | 50 | manual/en |
| 7 | music / manual | `RgKAFK5djSk` | yes | — | 160 ms | 41 | manual/en |
| 8 | music / manual | `OPf0YbXqDm0` | yes | — | 188 ms | 49 | manual/en |
| 9 | music / manual | `fJ9rUzIMcZQ` | yes | — | 183 ms | 43 | manual/en |
| 10 | music / manual | `CevxZvSJLk8` | yes | — | 179 ms | 23 | manual/en |
| 11 | music / manual | `hT_nvWreIhg` | yes | — | 181 ms | 54 | manual/en |
| 12 | music / ASR | `60ItHLz5WEA` | yes | — | 201 ms | 30 | asr/en |
| 13 | music / manual | `pRpeEdMmmQ0` | yes | — | 196 ms | 30 | manual/en |
| 14 | music / manual | `YQHsXMglC9A` | yes | — | 190 ms | 41 | manual/en |
| 15 | music / no caption | `nfWlot6h_JM` | no | `no-captions` | 117 ms | — | — |
| 16 | music / manual | `7wtfhZwyrcc` | yes | — | 181 ms | 33 | manual/en |
| 17 | music / manual | `2Vv-BfVoq4g` | yes | — | 184 ms | 28 | manual/en |
| 18 | talk / manual | `iG9CE55wbtY` | yes | — | 196 ms | 276 | manual/en |
| 19 | music / manual | `32sYGCOYJUM` | yes | — | 166 ms | 43 | manual/en |
| 20 | music / manual | `knW7-x7Y7RE` | yes | — | 175 ms | 40 | manual/en |

Summary: **20 total · 20 parsed · 18 succeeded · 2 failed · 90% overall · p50 183 ms · p95 201 ms**. Both failures are `no-captions` from InnerTube, so **18/18 videos that returned a track parsed successfully (100%)**. Gate: ≥80% of videos with captions → **pass**.

Coverage gap: this sample does not include native-VI tracks, `tlang`-only videos, live, age-restricted, Shorts, or a >1h video. Those categories, plus the JSON export, must be added before P1 (the bench supports arbitrary URL lists).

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
- **Embed error:** 153 surfaced as “Origin bị YouTube chặn”. 101/150 are mapped but were not exercised (no such video in the sample).
- **Ad behavior:** no real ad observed. The forward-jump heuristic initially fired on the loop’s own seek; fixed with an arm frame + seek-settled gate before judging jumps.
- **Background:** partial. Launching Settings stops the loop (phase returns to `idle` and the video is paused on return), but the YouTube iframe kept playing for a few seconds while backgrounded because WKWebView suspends JS before `visibilitychange` lands. P1 should use `@capacitor/app` `appStateChange` to pause proactively.
- **Rotation:** not run (no simulator automation for rotation in this pass).
- **Fullscreen:** not run.
- **Storage:** pass. The cached badge appeared after terminating and relaunching the app (`cache · 10–16 ms`), so IndexedDB survives reload and the `VideoRecord` round-trips.
- **Safe area:** pass on iPhone 18 Pro; content clears the notch and home indicator.

## Verdict

- Caption success ≥80% of videos with captions: **yes** (18/18 captioned; 90% of the whole sample).
- Loop median ≤250 ms, p95 ≤500 ms: **yes**, 190–193 ms median and 198–199 ms p95 across 0.75×/1×/1.25×.
- IFrame API stable on iOS WKWebView: **yes, but only behind an http(s) origin**; the default Capacitor scheme is rejected with 153.
- No server/CORS workaround needed: **captions yes** (native HTTP, no CORS); **player no** — it needs a real HTTP(S) origin, which currently comes from a dev-only Vite server. The ATS web-content exception used for that run was reverted from `Info.plist` after measurement.

**Decision: GO for P1**, conditional on solving the iOS WebView origin (blocker 1). Neither stop condition triggered: captions are far above 60%, and the IFrame API works on iOS once an http(s) origin exists.

Verdict is **iOS-only**: the Android WebView gate (origin, captions, loop) has not been measured.

## Blockers for P1

1. **iOS origin (critical).** `capacitor://localhost` cannot host the YouTube IFrame. `server.url` + an ATS web-content exception is a dev-only workaround; the exception was reverted from `Info.plist` after the run and must not ship. P1 needs a production-safe http(s) origin: an embedded localhost HTTP server serving the bundled assets, or a different delivery model. Decide before building product UI.
2. **Android deferred.** Shell and APK exist, but caption/loop/origin behavior on Android WebView is unverified.
3. **Caption category coverage.** Native VI, `tlang`-only, live, age-restricted, Shorts and >1h videos still need the bench, with the JSON exported into this doc.
4. **Runtime edge checks.** Real ad interruption, rotation, fullscreen and 101/150 copy remain unmeasured; background is partial (loop stops, but the iframe plays briefly before WKWebView suspends JS).
5. **Network realism.** All numbers come from the simulator on LAN Wi-Fi; real-device cellular latency and caption variability are unknown.
