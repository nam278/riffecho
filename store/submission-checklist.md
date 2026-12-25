# Chrome Web Store submission checklist — RiffEcho 1.44.0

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

Expected: typecheck passes, **2618 tests / 142 files** pass, build succeeds,
manifest `1.44.0`, and `.output/riff-1.44.0-chrome.zip` exists. Do not upload a
zip built from a dirty tree.

## 1. Create the store item

1. Open <https://chrome.google.com/webstore/devconsole>.
2. **New item** → upload `.output/riff-1.44.0-chrome.zip`.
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
  live text — Chrome on-device by default, optional Gemini; watch, dictation,
  optional AI lessons of phrases and grammar, bilingual subtitles, lookup,
  optional Google pronunciation and quick AI chat).
- **Permission justifications:** `storage`, `sidePanel`, YouTube,
  `dictionaryapi.dev`, `opencode.ai`, `generativelanguage.googleapis.com`, and
  the `<all_urls>` content script. Explain that page-wide lookup is opt-out and
  only reads selected text.
- **Data usage:** check **Authentication information**, **Personal
  communications**, **User activity**, and **Website content**. Personal
  communications also covers live Luyện microphone audio; Website content also
  covers lookup text sent to Google TTS when enabled and the title, channel,
  caption part and, for **Thêm câu**, lesson lines that **Mẫu câu** sends on a
  tap. Do not check PII, health, financial, location, or web history.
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
2. Watch the developer email for questions. The `<all_urls>` content script,
   the five outbound text paths and the opt-in live audio path are the most
   likely review questions; the justifications in `store/privacy-practices.md`
   answer them.
3. If rejected, fix the flagged issue, bump the version if the package changes,
   rebuild, re-zip, and resubmit.

### Reviewer test path (also in `store/privacy-practices.md`)

1. Install, open <https://www.youtube.com/watch?v=H14bBuluwB8> (TED talk with
   English captions), click the RiffEcho toolbar icon, then **Mở side panel**
   or **Hiện trên trang** in the popup.
2. Try **Xem**, **Luyện**, **Nghe chép** and, with a configured provider,
   **Mẫu câu**. Recording uses the extension's own
   mic-permission page. Audio stays on the device by default (Chrome on-device
   recognition; the English pack downloads only from the **Tải gói tiếng Anh**
   click in Settings → Luyện tập). If a Gemini key is configured and **Ưu tiên AI** is
   on, the take streams to Gemini Live and no transcript is stored. In Luyện,
   record one take and press **Kiểm tra** to see the word-level text-match diff;
   it is not a pronunciation score and no audio/transcript/diff is stored.
3. Select a word or phrase (up to 500 characters) in the transcript or the
   subtitle row to open lookup. Lookup is on by default and can be disabled in
   **Cài đặt → Thiết lập chung**. Google pronunciation is off by default; when
   off, the card uses on-device speech synthesis.
4. The popup has the same five tabs; its lookup field works without a video.
   `/btw` quick chat is optional and needs a configured provider.
5. AI translation, `/btw` (panel or popup), Mẫu câu lessons, Google TTS and
   Gemini live text need a configured provider (a reviewer-supplied OpenCode Go or Google Gemini key,
   or any OpenAI-compatible endpoint with Base URL + Model ID); on-device Máy
   nghe works without a key once the English pack is installed. Plan the AI
   features as optional, not required for the core test.
6. No account, login, payment or invite code.

## 5.1. Manual QA — v1.43 (required before upload)

Run with a real Gemini key in a fresh Chrome profile and record the result next
to each item. The automated lane cannot call Gemini Live or Gemini TTS.

- [ ] **On-device default:** fresh profile → Luyện → **Ghi âm** shows on-device
  text with no Gemini key; Settings → Luyện tập shows the pack state and downloads the
  English pack only from the **Tải gói tiếng Anh** click; audio stays local.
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
  the transcript; the local take is still playable after a provider failure.
- [ ] **Live gates:** missing Gemini key shows the key hint; changing **Model
  nghe trực tiếp** or **Ưu tiên AI** persists and applies to the next recording.
- [ ] **Both surfaces:** live text works in Chrome's side panel and the in-page
  panel; mic-policy fallback still works.
- [ ] **Google TTS:** enable in Settings → Luyện tập, choose a voice and each model,
  press the speaker in a lookup card; Google audio plays with a loading state;
  turn the toggle off / remove the key / go offline → on-device voice fallback,
  lookup still opens.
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
- [ ] **Privacy:** DevTools network shows the Live token call goes to
  `generativelanguage.googleapis.com` with no key in the WebSocket URL; no
  audio/transcript/diff appears in `chrome.storage.local`; only the local
  `game:dictation` and `game:play` game records are written.

Result: **not run yet** — needs the maintainer's Gemini key and manual pass. Do
not claim v1.43 is QA-complete until every box is checked.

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
