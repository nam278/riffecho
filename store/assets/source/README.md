# Store asset source

This folder rebuilds the Chrome Web Store graphics without a design app:

| File | Purpose |
|---|---|
| `store-screens.template.html` | 1280×800 screenshot template + 440×280 promo tile. Notebook paper, ink frame, offset shadow, RiffEcho wordmark and Vietnamese captions. |
| `render-store-assets.mjs` | Playwright renderer; writes the five screenshots and the promo tile to `store/assets/`. |
| `render-icons.mjs` | Playwright renderer; regenerates `public/icon/16–128.png` and `store/assets/icon-128.png` from the master SVG. |
| `captures/` | Raw UI captures from the production build. The YouTube shots are 1280×800; the popup shots are 840×1160 (2×). |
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
- `../screenshot-popup.png`
- `../screenshot-drill.png`
- `../screenshot-dictation.png`
- `../screenshot-style.png`

Promo tile: `../promo-440x280.png` (440×280).

## Refreshing the captures

The captures were taken from `.output/chrome-mv3` (`1.33.0`) with a fresh Chrome
profile, the default **Sổ tay** skin, a stable captions fixture and the TED talk
`H14bBuluwB8`. They show the in-page panel with the lookup card, the popup
lookup and no-video chat, the one-sentence Luyện card with the shared
**Câu trước / Câu sau / Bỏ qua** row, the Nghe chép word diff with the Tây Du
Ký HUD, and Settings → Phụ đề with the five tabs. No account data is visible.

When the UI changes, recapture with Playwright, replace the matching file in
`captures/`, then rerun the renderer. Keep the YouTube captures at 1280×800 and
the popup captures at 2× (840×1160). The popup chat capture is stored
pre-cropped as `popup-chat-drawer.png` (crop at y=190) so the store tile does not
show the blurred popup behind the drawer; keep that crop when refreshing it.

Do not use the old 1.17.0 captures: they show the Comic default and the
six-tab settings.
