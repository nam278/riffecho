# RiffEcho promo videos

1920×1080, 30 fps promo videos made as code with
[fframes](https://github.com/dmtrKovalenko/fframes) 1.5.0. This is a separate
Rust crate: the extension and mobile builds, tests and CI never touch it.

| Cut | `RIFF_CUT` | Length | Source |
| --- | --- | --- | --- |
| **Full tour**: every main feature, extension then mobile | `full` (default) | 74.4 s | `src/full.rs`, `video/full/` |
| Real surfaces: Luyện in the panel, Nghe chép on the phone | `real` | 27.4 s | `src/real.rs`, `video/panel.mp4` |
| Drawn: the panel is drawn in SVG | `drawn` | 26.2 s | `src/lib.rs` |

## Render

Needs macOS (Metal), Rust and the Xcode command line tools. The first build
downloads Skia and FFmpeg libraries. Run everything from `promo/`.

```bash
cargo run --release -- preview                          # real-time window
cargo run --release -- render -o out/tour.mp4           # full tour
RIFF_CUT=real cargo run --release -- render -o out/real.mp4
ffmpeg -i out/tour.mp4 -c copy -movflags +faststart out/riffecho-full-tour.mp4
```

`out/` and `target/` stay out of git, and so do finished videos. The root
README links the full tour as an asset of the GitHub release `promo-2026-12`.
That tag must not start with `v` or `mobile-v` (they trigger `release.yml`), and
the release must not be marked as latest. The moving preview in the root README
is `store/assets/promo-tour.webp`, 13 s cut from the full tour.

Check a change before a full render:

```bash
cargo run --release -- frame 12.5s                      # one frame
cargo run --release -- inspect --pops                   # cut-off text, one-frame glitches
cargo run --release -- audio analyze                    # aim: -14 LUFS, true peak under -1 dBTP
```

## Full tour storyboard

Cuts land on a 100 BPM beat (`CUES` in `src/full.rs`).

| Time | Scene | On screen |
| --- | --- | --- |
| 0.0 | `Open` | Xem on YouTube: EN and VI captions, tap a sentence to hear it |
| 9.6 | `Luyen` | Record, live Máy nghe, Kiểm tra, the two missing words circled |
| 16.8 | `Chep` | Type the sentence, check, battle panel |
| 24.0 | `Game` | Boss falls, chân kinh page, 243 ngộ cards |
| 31.2 | `Mau` | Mẫu câu lesson |
| 36.0 | `Tra` | Double-click lookup on the page subtitle |
| 40.8 | `Hoi` | `/btw` chat |
| 45.6 | `Phone` | The mobile app |
| 49.2 | `Tim` | YouTube search, queue, playlists |
| 52.8 | `Dem` | Background audio and sleep timer |
| 55.2 | `Lai` | Nghe chép again, 18/18 |
| 58.8 | `Doc` | Trình duyệt dịch, one paragraph at a time |
| 62.4 | `Skins` | The five skins |
| 67.2 | `End` | Name, link, free / open source / no account |

## Files

| Path | What |
| --- | --- |
| `src/` | one file per cut, `main.rs` picks the cut |
| `media/` | fonts, stills, sounds and music, compiled into the binary |
| `video/` | screen recordings; outside `media/` because fframes' media macro rejects video |
| `scripts/music_*.py` | write the music with numpy (needs `ffmpeg`); run from `promo/` |

## How the footage was made

Real screens of extension 1.43.0 and mobile 1.9.1, with these staged parts:

- The voice in Luyện is a synthetic macOS voice through a virtual microphone.
  The transcript is what Gemini Live returned for it.
- Extension captions were served from a saved copy, because YouTube returns an
  empty caption file to an automated browser.
- The boss fight and the full card collection were reached with the hidden
  test phrases described in `AGENTS.md`, rule 20.
- Waiting time for AI answers is cut out.

## Rights

- Fonts: Lora © 2011 The Lora Project Authors (Reserved Font Name "Lora") and
  Nunito © 2014 The Nunito Project Authors, both under the
  [SIL Open Font License 1.1](https://scripts.sil.org/OFL).
- Music and sound effects are synthesized here, no samples.
- The recordings show a TED talk, TED search results and a VOA Learning English
  article. They belong to their owners and are **not** covered by this repo's
  licence. Check their terms before using a video in paid advertising.
