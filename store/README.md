# RiffEcho store package

Everything needed to submit **RiffEcho 1.40.0** to the Chrome Web Store.

| File | Use |
|---|---|
| `listing-vi.md` | **Default/primary** (Vietnamese) store listing copy |
| `listing-en.md` | Secondary English locale |
| `privacy-practices.md` | Copy-ready single purpose, permission justifications, data-usage answers and reviewer test path (plain text for the dashboard) |
| `submission-checklist.md` | Step-by-step dashboard checklist, preflight commands, optional Pages/API notes |
| `privacy-policy.md` | Privacy policy source |
| `privacy-policy.html` | Public page: <https://nam278.github.io/riffecho/store/privacy-policy.html> |
| `assets/screenshot-hero.png` | 1280×800 — YouTube page, in-page panel and bilingual subtitles |
| `assets/screenshot-popup.png` | 1280×800 — toolbar popup lookup and no-video /btw chat |
| `assets/screenshot-drill.png` | 1280×800 — repeat-after drill, one-sentence card and navigation row |
| `assets/screenshot-dictation.png` | 1280×800 — Nghe chép dictation and word-level diff |
| `assets/screenshot-style.png` | 1280×800 — Settings → Phụ đề |
| `assets/promo-440x280.png` | 440×280 small promo tile |
| `assets/icon-128.png` | Store icon copy (source: `public/icon/128.png`) |
| `assets/source/` | HTML template, Playwright renderer, raw captures and fonts to rebuild the graphics |
| `mobile/home.png` | Mobile (iOS/Android shared, 1206×2622) — Home: paste link, quick lookup/`/btw`, continue card |
| `mobile/xem.png` | Mobile — **Xem**: video, bilingual transcript, playing sentence highlighted |
| `mobile/luyen.png` | Mobile — **Luyện**: one-sentence card, Nghe mẫu / Ghi âm |
| `mobile/nghe-chep.png` | Mobile — **Nghe chép**: word-level diff result |
| `mobile/hanh-trinh.png` | Mobile — **Hành trình**: Tây Du Ký journey, chapters and companions |
| `mobile/README.md` | Mobile screenshot provenance (one app for iOS + Android, no per-platform variants) |

## Notes

- Screenshots are captured from the production build (`1.33.0`) at 1280×800
  with a fresh Chrome profile, the default **Sổ tay** skin, a stable captions
  fixture and the TED talk `H14bBuluwB8`. They show the in-page panel with the
  lookup card, the popup lookup and no-video chat drawer, the one-sentence
  Luyện card with the **Câu trước / Câu sau / Bỏ qua** row, the Nghe chép word
  diff with the Tây Du Ký HUD, and Settings → Phụ đề with the five tabs. No
  personal account data is visible.
- The hero uses a local TED fixture for the English track plus a matching
  Vietnamese fixture for the video's native VI track, so the bilingual page
  subtitle is visible without depending on a live caption fetch. The drill
  capture presents the on-device pack as ready (the capture profile has no
  speech pack) and shows the ready card/navigation rather than a fabricated
  **Kiểm tra** diff. The dictation capture shows a real word-level diff from a
  typed answer.
- The template and captures live in `assets/source/`; rerun
  `node store/assets/source/render-store-assets.mjs` after replacing captures.
  The five screenshots and the promo tile are rendered from that template.
- Do not upload the `.output` folder or the raw profile. The only package to
  upload is `.output/riff-1.40.0-chrome.zip`.
- The privacy policy is live at
  <https://nam278.github.io/riffecho/store/privacy-policy.html> (GitHub Pages from
  `main`). Keep that URL in the listing. The policy also covers the mobile app;
  its **Trình duyệt dịch** reading paths are declared in the "Mobile app —
  reading" section of `privacy-policy.md`/`privacy-policy.html` (mirrored for
  the mobile stores at the end of `privacy-practices.md`, kept separate from
  the Chrome dashboard answers there).
