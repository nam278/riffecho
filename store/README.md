# RiffEcho store package

Everything needed to submit **RiffEcho 1.50.0** to the Chrome Web Store.

| File | Use |
|---|---|
| `listing-vi.md` | **Default/primary** (Vietnamese) store listing copy |
| `listing-en.md` | Secondary English locale |
| `privacy-practices.md` | Copy-ready single purpose, permission justifications, data-usage answers and reviewer test path (plain text for the dashboard) |
| `submission-checklist.md` | Step-by-step dashboard checklist, preflight commands, optional Pages/API notes |
| `privacy-policy.md` | Privacy policy source |
| `privacy-policy.html` | Public page: <https://nam278.github.io/riffecho/store/privacy-policy.html> |
| `assets/screenshot-hero.png` | 1280×800 — YouTube page, in-page panel and bilingual subtitles |
| `assets/screenshot-drill.png` | 1280×800 — repeat-after drill, one-sentence card and navigation row |
| `assets/screenshot-dictation.png` | 1280×800 — Nghe chép dictation and word-level diff |
| `assets/screenshot-lesson.png` | 1280×800 — **Mẫu câu**: phrases quoted from the captions |
| `assets/screenshot-popup.png` | 1280×800 — toolbar popup lookup and no-video /btw chat |
| `assets/screenshot-style.png` | 1280×800 — Settings → Hiển thị (four tabs); README only, the store takes five |
| `assets/screenshot-quiz.png` | 1280×800 — Quiz hiểu bài and the sentence explanation on the page subtitle; README only |
| `assets/promo-440x280.png` | 440×280 small promo tile |
| `assets/promo-tour.webp` | moving preview for the root README, cut from `promo/` (not a store asset) |
| `assets/icon-128.png` | Store icon copy (source: `public/icon/128.png`) |
| `assets/source/` | HTML template, Playwright renderer, raw captures and fonts to rebuild the graphics |
| `mobile/home.png` | Mobile (iOS/Android shared, 1206×2622) — Home: paste link, quick lookup/`/btw`, continue card |
| `mobile/xem.png` | Mobile — **Xem**: video, bilingual transcript, playing sentence highlighted |
| `mobile/luyen.png` | Mobile — **Luyện**: one-sentence card, Nghe mẫu / Ghi âm |
| `mobile/nghe-chep.png` | Mobile — **Nghe chép**: word-level diff result |
| `mobile/mau-cau.png` | Mobile — **Mẫu câu**: lesson cards with Nghe / Luyện nói / Chép |
| `mobile/hanh-trinh.png` | Mobile — **Hành trình**: Tây Du Ký journey, chapters and companions |
| `mobile/README.md` | Mobile screenshot provenance (one app for iOS + Android, no per-platform variants) |

## Notes

- Screenshots are captured from the production build (`1.49.1`) at 1280×800
  with a fresh Chrome profile, the default **Sổ tay** skin and **Learn English
  with AVENGERS: Endgame** (`pPt-u983hPU`). They show the in-page panel in Xem
  with bilingual subtitles, the Luyện card with pronunciation tips and the
  Tây Du Ký battle panel, the Nghe chép word-level diff (`15/16 từ, 1 thiếu`)
  with the battle panel, a Mẫu câu lesson, the popup lookup and no-video chat,
  and Settings → Hiển thị with the four shared tabs. `screenshot-quiz.png`
  shows the Quiz drawer and the sentence explanation on the subtitle strip. No
  personal account data is visible.
- The captions are the video's own English and Vietnamese tracks, served from a
  saved copy because YouTube returns empty captions to an automated browser.
  The dictation capture shows a real word-level diff from a typed answer. The
  Mẫu câu lesson, quiz questions and AI replies, the sentence explanation and
  the lookup definitions are sample fixture data written for the capture; every
  quoted sentence is in the captions, as the app requires. Luyện is captured
  with the default on-device engine (nothing was recorded or sent).
- The template and captures live in `assets/source/`; rerun
  `node store/assets/source/render-store-assets.mjs` after replacing captures.
  The seven screenshots and the promo tile are rendered from that template.
- Do not upload the `.output` folder or the raw profile. The only package to
  upload is `.output/riff-1.50.0-chrome.zip`.
- The privacy policy is live at
  <https://nam278.github.io/riffecho/store/privacy-policy.html> (GitHub Pages from
  `main`). Keep that URL in the listing. The policy covers the optional TinyASR
  model download from `raw.githubusercontent.com` and the optional Kitten TTS
  model download from `huggingface.co`, the local IndexedDB model caches in both
  apps, the `offscreen` permission for local Kitten synthesis, sentence
  explanation, the 3-question quiz, `/btw` voice input using the same Máy
  nghe engine (Gemini Live only when **Ưu tiên AI** is on), and the
  extension-only external subtitles on non-YouTube HTML5 video pages (local file
  load, online search via SubDL/OpenSubtitles/MySubs/OpenSubtitles v3 +
  Cinemeta with a typed movie title and empty search box, optional
  SubDL/OpenSubtitles keys stored locally, independent style/bottom position,
  per-line offsets, optional **Dịch AI** with a dedicated provider/model/effort
  and explicit **Tải danh sách model** catalog request, and chosen **Chính**/**Phụ**
  tracks + both offsets in the local `riffecho-external-subtitle` IndexedDB
  store, cleared from the popover's **Cài đặt phụ đề ngoài**). It also covers the
  mobile app;
  its **Trình duyệt dịch** reading paths are declared in the "Mobile app —
  reading" section of `privacy-policy.md`/`privacy-policy.html` (mirrored for
  the mobile stores at the end of `privacy-practices.md`, kept separate from
  the Chrome dashboard answers there).
- **Merge danger (1.50.0):** `Settings` is a strict schema. A stored profile
  from this version contains the new external-subtitle fields
  (`externalSubtitle`, `externalSubtitleStyle`, `externalSubtitleBottomPercent`,
  `aiExternalSubtitleProvider/Model/Effort`); an older build that reads it falls
  back to default Settings for that profile. Keep this in PRs and release notes.
