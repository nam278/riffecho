# RiffEcho promo videos

1920×1080, 30 fps promo videos made as code with
[fframes](https://github.com/dmtrKovalenko/fframes) 1.5.0. This is a separate
Rust crate: the extension and mobile builds, tests and CI never touch it.

| Cut | `RIFF_CUT` | Length | Source |
| --- | --- | --- | --- |
| **Full tour**: every main feature, extension then mobile | `full` (default) | 74.4 s | `src/full.rs`, `videos/full/` |
| Drawn: the panel is drawn in SVG | `drawn` | 26.2 s | `src/lib.rs` |


## Cấu trúc (theo bên VMS)

```
promo/
├─ scripts/
│  ├─ common.mjs      # args, paths, .env, load videos/<slug>/script.json
│  ├─ capture.mjs     # --login (mở profile để tự nhập key) + quay extension/mobile
│  └─ voice.mjs       # Gemini TTS → media/voice-<id>.wav
├─ videos/
│  └─ full/
│     ├─ kich-ban.md  # kịch bản tiếng Việt: cảnh, mặt, clip, thao tác, lời đọc
│     ├─ script.json  # bước + thời gian + lời đọc + clip + video YouTube
│     ├─ flow.mjs     # luồng quay extension (Playwright, profile đã lưu)
│     ├─ mobile.mjs   # cấu hình quay mobile (Maestro + simctl)
│     ├─ mobile/*.yaml# flow Maestro cho từng clip mobile (+ *-prep.yaml)
│     ├─ captions/    # bản lưu EN/VI của video pPt-u983hPU cho automation
│     └─ clips/       # 10 clip nguồn đã duyệt (extension 1080p, mobile 804×1748)
├─ .profile/extension # profile Chrome đã lưu (key thật nằm ở đây, gitignored)
├─ work/full/media/   # clip quay mới (gitignored), --install để đè vào clips/
├─ media/             # chỉ thứ cần để dựng: font, âm hiệu nhỏ, ảnh tĩnh dựng sẵn; music_*.flac và voice-*.wav sinh ra cục bộ (gitignored)
└─ out/               # video xuất (gitignored)
```

Video dùng cho cả hai bản: **Learn English with AVENGERS: Endgame**
<https://www.youtube.com/watch?v=pPt-u983hPU>. Chi tiết từng cảnh và câu
neo nằm trong `videos/full/kich-ban.md`.

### Quay lại footage

```bash
# 1. Build extension ở thư mục gốc repo (1.49.1)
pnpm run build

# 2. Mở cửa sổ để tự nhập Gemini key vào Cài đặt → AI rồi đóng cửa sổ.
#    Key ở lại promo/.profile/extension, script không đọc/ghi/không in key.
node scripts/capture.mjs --login

# 3. Quay extension (1920×1080 CSS, 2x → 3840×2160, YouTube ép 1080p)
node scripts/capture.mjs full --surface extension --step open
node scripts/capture.mjs full --surface extension --step chep --install

# 4. Quay mobile trên iPhone 18 Pro simulator (Maestro + simctl recordVideo)
node scripts/capture.mjs full --surface mobile --step phone --install

# 5. Xem lại work/full/media/ rồi mới --install (extension transcode 1080p, mobile chép vào videos/full/clips/)
```

Không commit `promo/.profile/` (thông tin phiên + key) hay `work/`/`out/`.
YouTube trả timedtext rỗng cho trình duyệt tự động nên flow dùng bản lưu
`videos/full/captions/avengers-{en,vi}.srv3`; ghi rõ điều này khi công bố hậu
trường. Các cảnh 5, 10, 13 dùng ảnh tĩnh trong `media/` (thẻ Mẫu câu, hẹn giờ,
năm skin) đã chụp lại từ extension 1.49.1 / mobile 1.15.1 với video
`pPt-u983hPU`; năm thẻ ngộ `f_ngo_{1,2,4,6,9}.png` giữ nguyên vì là art game.

## Render

Needs macOS (Metal), Rust and the Xcode command line tools. The first build
downloads Skia and FFmpeg libraries. Run everything from `promo/`.

```bash
cargo run --release -- preview                          # real-time window
cargo run --release -- render -o out/tour.mp4           # full tour
ffmpeg -i out/tour.mp4 -c copy -movflags +faststart out/riffecho-full-tour.mp4
# footage mới quay nằm ở videos/full/clips/ (trước đó là video/full/)
```

`out/` and `target/` stay out of git, and so do finished videos. The root
README links the full tour as an asset of the GitHub release `promo-2026-12`.
That tag must not start with `v` or `mobile-v` (they trigger `release.yml`), and
the release must not be marked as latest. The moving preview in the root README
is `store/assets/promo-tour.webp`, a ~12.5 s montage cut from the full tour.
Các clip nguồn cũ trong `video/full/` đã xoá; `videos/full/clips/` chứa 10 clip
nguồn mới đã quay và duyệt (extension transcode 1920×1080, mobile giữ
804×1748; raw 4K nằm trong `work/full/media/`, gitignored).

Check a change before a full render:

```bash
cargo run --release -- frame 12.5s                      # one frame
cargo run --release -- inspect --pops                   # cut-off text, one-frame glitches
cargo run --release -- audio analyze                    # voice-led mix: ~-17 LUFS integrated, peak at most -1 dBTP
```

## Vietnamese narration

The full tour has a Vietnamese voiceover generated with Google Gemini TTS
(`gemini-3.8-flash-tts`, voice `Charon`, style in `videos/full/script.json`):

```bash
cp .env.example .env        # put GEMINI_API_KEY in it (never commit .env)
node scripts/voice.mjs      # writes 14 media/voice-*.wav, one per scene
node scripts/voice.mjs --dry-run   # shows each line against its scene budget
node scripts/voice.mjs --slug full --force   # same script, explicit slug
```

The script trims each line to fit its scene (`lead`/`tail`), caches answers by
content in the ignored `work/voice/cache/`, and refuses to continue when a
line is too long for its scene. Without `GEMINI_API_KEY` it falls back to
macOS `say -v Linh` (a draft voice) or a silent estimate. `src/full.rs` places
each generated WAV 0.3 s after its `CUES` start, compresses and normalizes it
to -16.5 LUFS, and ducks the music (already mastered around -14 LUFS) by 12 dB
while the voice plays; whooshes, clicks and hits sit below the narration.

## Full tour storyboard

Cuts land on a 100 BPM beat (`CUES` in `src/full.rs`).

| Time | Scene | On screen |
| --- | --- | --- |
| 0.0 | `Open` | Xem on YouTube: EN and VI captions, tap a sentence to hear it |
| 9.6 | `Luyen` | Record, live Máy nghe, Kiểm tra, the missing word circled |
| 16.8 | `Chep` | Type the sentence, check, battle panel |
| 24.0 | `Game` | Boss falls, chân kinh page, 243 ngộ cards |
| 31.2 | `Mau` | Mẫu câu lesson |
| 36.0 | `Tra` | Double-click lookup on the page subtitle |
| 40.8 | `Hoi` | `/btw` chat |
| 45.6 | `Phone` | The mobile app |
| 49.2 | `Tim` | YouTube search, queue, playlists |
| 52.8 | `Dem` | Background audio and sleep timer |
| 55.2 | `Lai` | Nghe chép again, 19/19 |
| 58.8 | `Doc` | Trình duyệt dịch, one paragraph at a time |
| 62.4 | `Skins` | The five skins |
| 67.2 | `End` | Name, link, free / open source / no account |

## Files

| Path | What |
| --- | --- |
| `src/` | one file per cut, `main.rs` picks the cut |
| `media/` | fonts, stills and small sound effects needed to build; generated `music_*.flac` and `voice-*.wav` stay local and are gitignored (run `scripts/music_*.py` and `scripts/voice.mjs`) |
| `videos/<slug>/` | kịch bản, flow quay, bản lưu caption và clip nguồn (video nằm ngoài `media/` vì macro media của fframes không nhận video) |
| `.profile/<name>/` | profile trình duyệt đã lưu cho capture (gitignored, có thể chứa key/phiên) |
| `scripts/voice.mjs` | Gemini TTS narration generator; reads `videos/<slug>/script.json`, writes `media/voice-<id>.wav` (cached in ignored `work/voice/`) |
| `scripts/capture.mjs` | `--login` mở profile để tự nhập key; quay extension (Playwright) và mobile (Maestro) vào `work/full/media/` |
| `scripts/common.mjs` | dùng chung cho các script promo |
| `.env.example` | key/model override template for `scripts/voice.mjs`; copy to ignored `.env` |
| `scripts/music_full.py`, `scripts/music_drawn.py` | write the full/drawn music beds with numpy (needs `ffmpeg`); outputs `media/music_*.flac` are local/gitignored |

## How the footage was made

Footage đã quay lại cho **extension 1.49.1** và **mobile 1.15.1** bằng video
**Learn English with AVENGERS: Endgame** (`pPt-u983hPU`) theo
`videos/full/kich-ban.md`; clip 1.43.0 / 1.9.1 cũ đã xoá. Các phần dàn dựng:

- The voice in Luyện is a synthetic macOS voice through a virtual microphone
  (or a staged recognizer if documented in the take); transcript from Gemini Live.
- Extension captions are served from a saved copy of the video's own tracks
  (`videos/full/captions/`), because YouTube returns an empty caption file to
  an automated browser.
- The boss fight and full card collection use the hidden test phrases in
  `AGENTS.md`, rule 20.
- Waiting time for AI answers and long loads is cut out.
- YouTube playback is forced to **Full HD 1080p** for the extension clips.
- `media/f_ngo_{1,2,4,6,9}.png` are the five ngộ cards used by the Game scene
  (unchanged game art, kept); `f_cau_*`, `f_skin_*`, `f_timer`, `f_journey`
  were recaptured from 1.49.1 / 1.15.1 with the new video and are referenced
  as Rust fields in `full.rs` (unlike recorded camera clips in
  `videos/full/clips/`). The Nghe chép/`Lai` mobile take uses sentence 19
  (`Listen, buddy…`), not the anchor sentence.

## Rights

- Fonts: Lora © 2011 The Lora Project Authors (Reserved Font Name "Lora") and
  Nunito © 2014 The Nunito Project Authors, both under the
  [SIL Open Font License 1.1](https://scripts.sil.org/OFL).
- Music and sound effects are synthesized here, no samples.
- The narration is synthetic Google Gemini TTS output generated from
  `videos/full/script.json` (Charon voice). Check the Gemini API terms and Google's
  generated-output policies before reusing the narration outside this promo.
- The extension and mobile recordings show *Learn English with AVENGERS:
  Endgame* by Learn English With TV Series; the reader shows a VOA Learning
  English article. They belong to their owners and are **not** covered by this
  repo's licence. Check their terms before using a video in paid advertising.
