/**
 * Câu trước / Câu sau / Bỏ qua on the practice cards (mobile spec §6.4/§6.5):
 * quiet, so the card's main actions lead. Passed to the shared
 * `SentenceNavRow` as `className`. The `!` beats the skins' unlayered
 * `shadow-[` / border rules.
 */
export const QUIET_NAV_ROW =
  '[&>button]:min-h-11 [&>button]:border-transparent! [&>button]:bg-transparent! [&>button]:text-[13px] [&>button]:shadow-none! [&>button:active]:bg-muted!';
