# Store asset source

This folder rebuilds the Chrome Web Store graphics without a design app:

| File | Purpose |
|---|---|
| `store-screens.template.html` | 1280×800 screenshot template + 440×280 promo tile. Notebook paper, ink frame, offset shadow, RiffEcho wordmark and Vietnamese captions. |
| `render-store-assets.mjs` | Playwright renderer; writes the seven screenshots (five store + two README-only) and the promo tile to `store/assets/`. |
| `render-icons.mjs` | Playwright renderer; regenerates `public/icon/16–128.png` and `store/assets/icon-128.png` from the master SVG. |
| `captures/` | Raw UI captures from the production build (`yt-watch.png`, `yt-drill.png`, `yt-dictation.png`, `yt-lesson.png`, `yt-settings-subtitle.png`, `yt-quiz.png`; popup shots 840×1160). |
| `fonts/` | Nunito variable subsets (Latin + Vietnamese) used by the template. |
| `icon.svg` | Copy of `public/icon/icon.svg` used in the template; `render-icons.mjs` refreshes it. |

## Rebuild

```bash
pnpm add -D playwright          # local tool only
pnpm exec playwright install chromium
node store/assets/source/render-icons.mjs
node store/assets/source/render-store-assets.mjs
```

`render-icons.mjs` reads `public/icon/icon.svg`, refreshes the template copy,
writes `public/icon/{16,32,48,96,128}.png` with transparent corners, and copies
the 128px master to `store/assets/icon-128.png`.

Store outputs (all 1280×800, 24-bit PNG, no alpha):

- `../screenshot-hero.png`
- `../screenshot-drill.png`
- `../screenshot-dictation.png`
- `../screenshot-lesson.png`
- `../screenshot-popup.png`
- `../screenshot-style.png` (README only; the store takes five)
- `../screenshot-quiz.png` (README only)

Promo tile: `../promo-440x280.png` (440×280).

## Refreshing the captures

The captures were taken from `.output/chrome-mv3` (`1.49.1`) with a fresh Chrome
profile, the default **Sổ tay** skin, a 360px in-page panel and **Learn English
with AVENGERS: Endgame** (`pPt-u983hPU`). An automated browser gets empty
captions from YouTube, so the video's own EN and VI tracks (`promo/videos/full/
captions/avengers-{en,vi}.srv3`) are answered from a saved copy; the dictionary
entry, AI replies (the Mẫu câu lesson, quiz questions, sentence explanation and
`/btw` answer) are sample fixtures. Turn YouTube's own CC off first: it shows
the answer in Nghe chép. No account data is visible.

When the UI changes, recapture with Playwright, replace the matching file in
`captures/`, then rerun the renderer. Keep the YouTube captures at 1280×800 and
the popup captures at 2× (840×1160).

Do not use the old 1.17.0 captures: they show the Comic default and the
six-tab settings.
