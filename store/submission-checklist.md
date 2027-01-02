# Chrome Web Store submission checklist — RiffEcho 1.49.1

The developer account already exists. The `store/` package is merged to `main`,
and the privacy-policy URL is live.

## 0. Preflight (local)

```bash
git switch main
git pull --ff-only
pnpm install
pnpm run compile
pnpm test
pnpm run build
pnpm zip
node -e "console.log(require('./.output/chrome-mv3/manifest.json').version)"
```

Expected: typecheck passes, all tests pass, build succeeds,
manifest `1.49.1`, and `.output/riff-1.49.1-chrome.zip` exists. Do not upload a
zip built from a dirty tree.

## 1. Create the store item

1. Open <https://chrome.google.com/webstore/devconsole>.
2. **New item** → upload `.output/riff-1.49.1-chrome.zip`.
3. Copy the **item ID** from the dashboard; keep the tab open.
4. If prompted, accept the developer agreement and complete any account/2FA
   checks (already done).

## 2. Store listing

Use `store/listing-vi.md` as the **default/primary** locale. Add
`store/listing-en.md` as a secondary English locale.

| Field | Value |
|---|---|
| Name | `RiffEcho — Luyện nói tiếng Anh cho người Việt` |
| Short description | `Luyện nói tiếng Anh với video YouTube: riff ngắn, phụ đề song ngữ, nghe chép, tra từ và hỏi AI.` |
| Category | Education |
| Language | Vietnamese (default/primary) + English locale |
| Homepage | <https://github.com/nam278/riffecho> |
| Support | <https://github.com/nam278/riffecho/issues> |
| Privacy policy | <https://nam278.github.io/riffecho/store/privacy-policy.html> |

Upload graphics:

- Icon 128×128: `public/icon/128.png`
- Screenshots 1280×800, in order (CWS accepts at most five):
  1. `store/assets/screenshot-hero.png`
  2. `store/assets/screenshot-drill.png`
  3. `store/assets/screenshot-dictation.png`
  4. `store/assets/screenshot-lesson.png`
  5. `store/assets/screenshot-popup.png`
- Small promo tile 440×280: `store/assets/promo-440x280.png` (optional but
  recommended)

No YouTube demo video is required. If the dashboard asks for one, skip it; the
screenshots cover the core flow.

## 3. Privacy practices

Use the plain-text blocks in `store/privacy-practices.md`; do not paste its
Markdown tables into the 1,000-character dashboard fields.

- **Single purpose:** practising English with YouTube videos (repeat-after with
  live text — Chrome/OS on-device by default, optional TinyASR on-device engine
  and optional Gemini; watch and the 3-question quiz, dictation, optional AI
  lessons of phrases and grammar, bilingual subtitles, lookup and sentence
  explanation, optional Google pronunciation and quick AI chat); extension-only
  external subtitles on other HTML5 video pages (local file, online search,
  saved per-page tracks and offsets, popover settings, AI translation) are part
  of the same experience.
- **Permission justifications:** `storage`, `sidePanel`, `offscreen` (local
  Kitten TTS synthesis only when the speaker is pressed and its model is already
  downloaded), YouTube, `dictionaryapi.dev`, `opencode.ai`,
  `generativelanguage.googleapis.com`, the external-subtitle hosts
  (`api.subdl.com`, `dl.subdl.com`, `*.opensubtitles.com`, `mysubs.org`,
  `*.strem.io` for OpenSubtitles v3/Cinemeta/download shards), the `<all_urls>`
  content script (page-wide lookup + external subtitle button/overlay on
  non-YouTube pages), and the existing `optional_host_permissions` origin
  `https://raw.githubusercontent.com/*` requested only on the TinyASR download
  click. Explain that page-wide lookup is opt-out and only reads selected text.
- **Data usage:** check **Authentication information**, **Personal
  communications**, **User activity**, and **Website content**. Personal
  communications also covers live Luyện and `/btw` voice microphone audio and the
  spoken /btw question; Website content also
  covers lookup text sent to Google TTS when enabled, the selected phrase -
  and optional self-declared CEFR level - sent for sentence explanation, up to
  5 viewed sentences sent for the quiz, the title, channel, caption part
  and, for **Thêm câu**, lesson lines that **Mẫu câu** sends on a tap, and the
  movie title the learner types (the box starts empty; the page title is not
  read) + language filter an external-subtitle search sends to
  SubDL/OpenSubtitles/MySubs/OpenSubtitles v3/Cinemeta on **Tìm** or a result
  download (local files are never uploaded), and, with external-subtitle
  **Dịch AI** turned on, the active cue + up to 3 next cues (immediate neighbour
  context, no page metadata or whole file) sent to its dedicated provider; the
  explicit **Tải danh sách model** request carries no learner text. TinyASR's
  and Kitten TTS's model downloads send no learner content (standard connection
  metadata to GitHub / Hugging Face only). Do not check PII, health, financial,
  location, or web history.
- **Remote code:** No.
- Certify: no sale, no ads, no creditworthiness/lending, no human reading
  outside support/security/legal, Limited Use compliance.

## 4. Distribution

- Visibility: **Public** (use **Unlisted** only if you want a soft launch; the
  review is the same).
- Regions: all regions.
- Pricing: Free.

## 5. Submit for review

1. Click **Submit for review**.
2. Watch the developer email for questions. The `<all_urls>` content script
   (page-wide lookup + external subtitles), the outbound text paths and the
   opt-in live audio path are the most likely review questions; the
   justifications in `store/privacy-practices.md` answer them.
3. If rejected, fix the flagged issue, bump the version if the package changes,
   rebuild, re-zip, and resubmit.

### Reviewer test path (also in `store/privacy-practices.md`)

1. Install, open <https://www.youtube.com/watch?v=pPt-u983hPU> (Learn English
   with AVENGERS: Endgame, with English captions), click the RiffEcho toolbar
   icon, then **Mở side panel** or **Hiện trên trang** in the popup.
2. Try **Xem**, **Luyện**, **Nghe chép** and, with a configured provider,
   **Mẫu câu**. Recording uses the extension's own
   mic-permission page. Audio stays on the device by default (Chrome on-device
   recognition; the English pack downloads only from the **Tải gói tiếng Anh**
   click in Settings → Luyện tập). The optional **Dùng TinyASR** engine downloads
   its two model files (~35 MB) from GitHub's raw host only from its toggle or
   download button, verifies SHA-256, caches them in IndexedDB and recognises
   locally; **Xoá model TinyASR** removes them. If a Gemini key is configured and
   **Ưu tiên AI** is on, the take or a spoken `/btw` question streams to Gemini
   Live and no audio/transcript is stored. In Luyện, record one take and press
   **Kiểm tra** to see the word-level text-match diff; it is not a pronunciation
   score and no audio/transcript/diff is stored.
3. Select a word or phrase (up to 500 characters) in the transcript or the
   subtitle row to open lookup. Lookup is on by default and can be disabled in
   **Cài đặt → Chung**. Google pronunciation is off by default; when
   off, the card uses the downloaded Kitten TTS model (if present) and then the
   browser's on-device speech synthesis. Kitten TTS's model can be downloaded
   from Settings → Luyện tập and removed with **Xoá model Kitten**.
4. The popup has the same four tabs; its lookup field works without a video.
   `/btw` quick chat is optional and needs a configured provider. Its mic button
   speaks a question using the same Máy nghe engine (spoken text stays in the
   draft until Send); in the popup, without mic permission it shows a hint to
   grant it via the side panel.
5. AI translation, `/btw` (panel or popup), Mẫu câu lessons, Google TTS and
   Gemini live text need a configured provider (a reviewer-supplied OpenCode Go or Google Gemini key,
   or any OpenAI-compatible endpoint with Base URL + Model ID); on-device Máy
   nghe works without a key once the English pack is installed, and optional
   TinyASR works once its model is downloaded. Plan the AI
   features as optional, not required for the core test.
6. No account, login, payment or invite code.
7. External subtitles (extension only): open any non-YouTube page with an
   HTML5 video, hover the video to show the **Phụ đề** button, click it, and
   load a local `.srt`/`.vtt`/`.zip` file or type a movie title and press
   **Tìm** in the popover. Opening the popover sends no request and the page
   title is not read; MySubs and OpenSubtitles v3 work without a key, and
   optional SubDL/OpenSubtitles keys, the independent style, **Cách đáy video**
   and **Xoá phụ đề đã lưu** live in the popover's gear **Cài đặt phụ đề
   ngoài** (main Settings → Hiển thị → Phụ đề has only the **Phụ đề ngoài**
   switch). **Dịch AI** is off on every page load; while on it sends only the
   active cue and up to 3 next cues with neighbour context to the provider
   chosen in the popover. The chosen **Chính**/**Phụ** tracks and both offsets
   stay in the extension's local IndexedDB (`riffecho-external-subtitle`) per
   normalized page URL and clear per page in the popover or all pages with
   **Xoá phụ đề đã lưu**.

## 5.1. Manual QA — v1.49 (required before upload)

Run with a real Gemini key in a fresh Chrome profile and record the result next
to each item. The automated lane cannot call Gemini Live or Gemini TTS.

- [ ] **On-device default:** fresh profile → Luyện → **Ghi âm** shows on-device
  text with no Gemini key; Settings → Luyện tập shows the pack state and downloads the
  English pack only from the **Tải gói tiếng Anh** click; audio stays local.
- [ ] **TinyASR (optional on-device):** Settings → Luyện tập shows the TinyASR
  card; enabling **Dùng TinyASR** or pressing **Tải model TinyASR (~35 MB)** asks
  for `raw.githubusercontent.com` and downloads with progress; model files verify
  and cache in IndexedDB; relock/reload shows **Đã có model**; a take with
  **Ưu tiên AI** off shows TinyASR text and stays local; **Xoá model TinyASR**
  removes the cache and turns the engine off; **Ưu tiên AI** still wins over
  TinyASR; no fallback is silent.
- [ ] **Engine switch:** turn **Ưu tiên AI** on with a Gemini key → the next take
  uses Gemini Live and its disclosure names Google; turn it off → the next take
  uses on-device again; no silent fallback in either direction.
- [ ] **In-page policy:** inside the in-page panel, a Permissions-Policy block on
  on-device recognition shows **Ghi trong side panel Chrome** instead of retrying
  or falling back to Gemini.
- [ ] **Live transcript happy path:** Luyện → **Ghi âm** with the default
  on-device engine shows text without a key; with a Gemini key + **Ưu tiên AI**
  on, **Ghi âm** shows `Đang kết nối…` then interim words while speaking; final
  text remains after stop; the transcript itself has no percentage or target
  comparison; the on-demand **Kiểm tra** diff is a text match; privacy line is
  visible.
- [ ] **Live lifecycle:** stop immediately after start still shows buffered
  words; cancel, riff/video change, and panel close stop the socket and clear
  the transcript; TinyASR worker is disposed on engine switch/panel close; the
  local take is still playable after a provider/model failure.
- [ ] **Live gates:** missing Gemini key shows the key hint; changing **Model
  nghe trực tiếp** or **Ưu tiên AI** persists and applies to the next recording.
- [ ] **Both surfaces:** live text works in Chrome's side panel and the in-page
  panel; mic-policy fallback still works.
- [ ] **/btw voice:** in panel, in-page, popup and mobile Player/Home the mic
  button beside the composer uses the same engine/disclosure as Luyện (on-device
  / TinyASR local, Gemini only with **Ưu tiên AI** + key); speaking adds words to
  the draft (existing draft kept, capped at 2,000 chars) without sending; 30 s
  auto-stop; while listening the composer is read-only and send/context/practice/
  retry are locked; closing, New chat, hiding or switching engine releases the
  mic and clears the run; missing pack/model/key/permission shows a hint/error
  with no silent fallback; popup without permission points to the side panel;
  no audio/transcript is stored.
- [ ] **Google TTS:** enable in Settings → Luyện tập, choose a voice and each model,
  press the speaker in a lookup card; Google audio plays with a loading state;
  turn the toggle off / remove the key / go offline → downloaded Kitten TTS (if
  present) then on-device voice fallback, lookup still opens.
- [ ] **Kitten TTS (optional on-device):** Settings → Luyện tập shows the Kitten
  card with all ten voices (Eleanor default); pressing **Tải model Kitten**
  downloads seven static files (~29 MB) from `huggingface.co` with progress and
  stores them in IndexedDB (`riffecho-kitten-tts`); reload shows **Đã có model**;
  with Google TTS off, pressing the speaker synthesizes via the extension's
  offscreen document with **zero network requests** and a non-silent WAV; picking
  another voice changes the audio; **Xoá model Kitten** clears IndexedDB and
  returns to the OS voice; no audio/text is stored.
- [ ] **Lookup scroll anchor:** with a lookup card or the **Giải thích câu này** offer open in the panel, page-wide overlay or page subtitle, scroll the page/transcript → the card stays open and moves with the selected text (not stuck at the old viewport point); resizing the window repositions it too.
- [ ] **Long lookup:** a 2–5 word phrase up to 500 characters opens with a VI
  gloss and does not call `dictionaryapi.dev`; 501+ characters shows the limit
  copy; a single word still shows phonetics/definitions.
- [ ] **Dictation annotations:** `[music]`/`♪…♪` are ignored in missing/wrong/
  extra counts while the revealed answer keeps them.
- [ ] **Luyện Kiểm tra:** record one take with the on-device engine (no key) →
  **Kiểm tra** shows `Máy nghe nghe được` with the shared word-level diff and
  the `Bỏ qua từ lệch đầu/cuối` toggle behaves like Nghe chép; no score or
  percentage. Thử lại replaces the take and keeps the old recording until the
  new one saves; Câu trước / Câu sau / Bỏ qua stay available after a check.
- [ ] **Shared game:** with the game on, a first check in Luyện counts for
  the journey (a small foe takes one sentence, a boss has 400 HP and takes
  several) and shows the ngộ/reward; retry, Câu trước, Câu sau, Bỏ qua, empty/error/
  unavailable transcripts do not commit; a sentence already checked in Nghe
  chép does not count again in Luyện (and vice versa) in one panel session;
  game off still shows the diff but hides HUD/reward and keeps Tàng Kinh Các
  readable.
- [ ] **Mẫu câu:** with a provider set in Settings → Luyện tập, opening the tab
  pauses the video and sends nothing; **Tạo bài học** makes one request and
  every quoted sentence is in the captions; **Nghe** plays that sentence once,
  **Luyện nói** opens it in Luyện without recording; **Thêm câu** adds new
  ones; **Xoá bài học** removes `lesson:<videoId>`; **Chép prompt cho AI khác**
  sends nothing and works without a key.
- [ ] **Quiz hiểu bài (extension + mobile):** in **Xem**, **Quiz** opens the
  drawer/sheet; **Hỏi tôi 3 câu** sends at most 5 viewed sentences, returns 3
  MCQs × 4 options with the correct answers spread across positions; grading
  shows a count only (no percentage), stores nothing and never runs in the
  background; **Hỏi bộ khác** replaces the set; closing and reopening or
  changing video resets it.
- [ ] **Sentence explanation:** selecting a phrase of two or more words (panel,
  page subtitle, page-wide lookup, mobile Player/reader) shows **Giải thích
  câu này** only when AI is configured; the answer has four plain-text
  sections; choosing a self-declared CEFR level (A1–C2 or none) changes the
  prompt/cache key only (never a score); repeated taps reuse the bounded
  `ai-answer:*` cache; **Giải thích khác** bypasses the read and keeps the
  first cached answer; scrolling never dismisses the card and it follows the
  anchor; **Xoá cache AI** clears both the AI cache and explanation answers.
- [ ] **Luyện extras:** long sentences show pronunciation tips and phrase chips
  in the card (disabled during recording/take playback); Space/S/A/D/Q/R/Esc
  work with the panel focused on extension and hardware keyboard in mobile
  Luyện; mobile editor still types without triggering shortcuts.
- [ ] **Four tabs:** Chung / Hiển thị (Bản dịch, Phụ đề, Transcript) / Luyện
  tập / AI match on panel, popup and mobile; subtitle/transcript cards
  collapse and recolour live; Gemini defaults show `gemini-3.5-flash-lite`,
  `gemini-3.8-flash-lite-tts` (plus `gemini-3.8-flash-tts`) and
  `gemini-transcribe-live-1` (older live model still selectable).
- [ ] **Privacy:** DevTools network shows the Live token call goes to
  `generativelanguage.googleapis.com` with no key in the WebSocket URL; TinyASR
  requests only the two pinned model files from `raw.githubusercontent.com` on
  the explicit click; Kitten TTS requests only the seven pinned model files from
  `huggingface.co` on the **Tải model Kitten** click and none during synthesis;
  no audio/transcript/diff appears in `chrome.storage.local` or IndexedDB (only
  TinyASR model bytes in `riffecho-tinyasr`, Kitten model bytes in
  `riffecho-kitten-tts`, and chosen external subtitle tracks/offsets in
  `riffecho-external-subtitle`); the local `game:dictation` and `game:play`
  game records and external-subtitle settings are the only other local writes.

Result: **not run yet** — needs the maintainer's Gemini key and manual pass. Do
not claim v1.46 is QA-complete until every box is checked.

## 5.2. Manual QA — external subtitles (#281–#291, required before upload)

Run on a fresh Chrome profile on non-YouTube HTML5 pages (plus a YouTube page to
verify the surface is absent). The automated suite covers the pure logic; the
items below need a real browser.

- [ ] **Placement and show/hide:** on a page with a playing `<video>`, the
  horizontal **Phụ đề** button (Captions icon + label) sits centered 8 px below
  the video top; it appears on video hover/keyboard focus or while the popover
  is open and is click-through when hidden; it tracks the video on scroll,
  resize, fullscreen and inside a cross-origin iframe; it is absent on YouTube.
- [ ] **Popover shell:** ~480 px wide, opens below the button, clamps to the
  viewport and shifts up when there is no room; one scroll container; Escape
  closes an open select first, then the popover; focus returns on close; clicking
  outside (including a select portal) closes it.
- [ ] **Local files:** drag-drop `.srt`/`.vtt`/`.zip` onto the drop area or use
  **Chọn file**; UTF-8/UTF-16 BOM and Windows-1258/1252 fallback decode; cue
  line breaks and max 2 overlay lines render; invalid/empty/oversized files and
  bad ZIPs show the parser error; local files never trigger network requests.
- [ ] **Online search:** the search box starts empty (`Nhập tên phim…`) and
  does not auto-fill from the page title; no network request on opening the
  popover or **Cài đặt phụ đề ngoài**; **Tìm** / Enter queries SubDL and
  OpenSubtitles with optional keys and keyless MySubs/OpenSubtitles v3 in
  parallel; provider tabs show per-source results; a result tap makes it
  **Chính**/**Phụ**; clearing a key shows the keyless hint; 401/429/network
  errors show friendly copy.
- [ ] **Saved restore:** chosen **Chính**/**Phụ** tracks and both offsets
  restore after reload on the same normalized URL (hash/tracking/volatile
  params dropped, meaningful ids kept) with the “Đã khôi phục phụ đề đã lưu”
  hint; corrupt records are dropped; **Xoá phụ đề hiện tại**/**Xoá dòng phụ**
  and **Xoá phụ đề đã lưu** clear the expected records.
- [ ] **Offsets and style:** offset sliders (0.1 s steps) and numeric inputs
  (−3600..3600) shift primary/secondary cues independently and sync into
  `offsetSeconds`/`secondaryOffsetSeconds`; the secondary offset row is hidden
  in AI mode; the overlay style preview matches the on-video overlay (default
  EN/VI 125%, independent of YouTube subtitles); **Cách đáy video** moves the
  overlay 0–50% of video height; per-line and all resets affect only external
  subtitle style.
- [ ] **Dịch AI:** off on every page load; with AI configured the switch
  appears only when a primary track exists; turning it on requests only the
  active cue and up to 3 next cues with immediate neighbour context to the
  dedicated provider/model/effort (default follows AI tab; empty effort =
  `low`); `Đang dịch…` placeholder appears, cache hits reuse `ai-answer:*`, and
  **Xoá cache AI** clears them; turning it off or changing the AI config
  restores the original track; failures keep the original text with the error
  hint and are not cached; no page metadata or whole file leaves the browser.
- [ ] **Model catalog:** **Tải danh sách model** is the only model-list request
  (dynamic providers only; static/manual send nothing); the list loads per
  provider in memory; changing provider or reopening settings sends nothing.
- [ ] **Lookup:** selecting overlay text opens the lookup card in the shadow
  root; sentence-like selection offers **Giải thích câu này** only when AI is
  configured; with **Dừng video khi tra từ** on the video pauses while the card
  is open and resumes only if lookup paused it; page-wide lookup ignores
  gestures inside the external-subtitle overlay.
- [ ] **Keys and privacy:** SubDL/OpenSubtitles keys remain in
  `chrome.storage.local` background-only (not in content script messages or
  logs); the network panel shows the exact allowed hosts only; nothing is sent
  outside the explicit **Tìm**, result tap, enabled Dịch AI, or **Tải danh
  sách model** actions.
- [ ] **Main Settings:** Hiển thị → Phụ đề shows only the **Phụ đề ngoài**
  recovery switch; toggling it off hides the button; no style/keys/clear
  controls are present there.

## 6. Privacy policy URL (live)

GitHub Pages is enabled for this repo. Use:

```text
https://nam278.github.io/riffecho/store/privacy-policy.html
```

`store/privacy-policy.html` is the source. If the URL returns 404 after a
change, wait for the Pages build to finish. The Markdown fallback is
<https://github.com/nam278/riffecho/blob/main/store/privacy-policy.md>.

## 7. After publishing

- Update `AGENTS.md`/`README.md` with the store URL if you want it in the repo.
- For each release: bump `package.json`, run the full lane, `pnpm zip`, upload
  the new zip, submit. The store listing and privacy answers usually stay the
  same.
- Optional automation: the Chrome Web Store API needs an OAuth client ID,
  client secret and refresh token. Keep them in a password manager/CI secret,
  never in the repo. A future `chrome-webstore-upload-cli` job can upload the
  zip; the first submission and listing still need the dashboard.
