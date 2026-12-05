# Store asset source

This folder rebuilds the Chrome Web Store graphics without a design app:

| File | Purpose |
|---|---|
| `store-screens.template.html` | 1280×800 screenshot template + 440×280 promo tile. Notebook paper, ink frame, offset shadow, RiffEcho wordmark and Vietnamese captions. |
| `render-store-assets.mjs` | Playwright renderer; writes the five screenshots and the promo tile to `store/assets/`. |
| `captures/` | Raw UI captures from the production build. The YouTube shots are 1280×800; the popup shots are 840×1280 (2×). |
| `fonts/` | Nunito variable subsets (Latin + Vietnamese) used by the template. |
| `icon.svg` | Copy of `public/icon/icon.svg` used in the template. |

## Rebuild

```bash
pnpm add -D playwright          # local tool only
pnpm exec playwright install chromium
node store/assets/source/render-store-assets.mjs
```

Outputs (all 1280×800, 24-bit PNG, no alpha):

- `../screenshot-hero.png`
- `../screenshot-popup.png`
- `../screenshot-drill.png`
- `../screenshot-dictation.png`
- `../screenshot-style.png`

Promo tile: `../promo-440x280.png` (440×280).

## Refreshing the captures

The captures were taken from `.output/chrome-mv3` (`1.28.0`) with a fresh Chrome
profile, the default **Sổ tay** skin, a stable captions fixture and the TED talk
`H14bBuluwB8`. They show the in-page panel, the toolbar popup, the drill card,
the dictation diff and Settings → Phụ đề. No account data is visible.

When the UI changes, recapture with Playwright, replace the matching file in
`captures/`, then rerun the renderer. Keep the YouTube captures at 1280×800 and
the popup captures at 2× (840×1280). The `popup-chat-drawer.png` is the chat
drawer cropped at y=190 from `popup-chat.png` so the store tile does not show
the blurred popup behind the drawer.

Do not use the old 1.17.0 captures: they show the Comic default and the
six-tab settings.
