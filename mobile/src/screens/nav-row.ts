/**
 * Câu trước / Câu sau / Bỏ qua on the practice cards (mobile spec §6.4/§6.5):
 * quiet, so the card's main actions lead. Passed to the shared
 * `SentenceNavRow` as `className`. The `!` beats the skins' unlayered
 * `shadow-[` / border rules.
 */
export const QUIET_NAV_ROW =
  '[&>button]:min-h-11 [&>button]:border-transparent! [&>button]:bg-transparent! [&>button]:text-[13px] [&>button]:shadow-none! [&>button:active]:bg-muted!';

/**
 * Fills the middle button (Câu sau) of that row: the next step after a Nghe
 * chép check (§6.4). The extra `nth-child` beats the quiet rules above.
 */
export const FILLED_NEXT =
  '[&>button:nth-child(2)]:border-foreground! [&>button:nth-child(2)]:bg-primary! [&>button:nth-child(2)]:text-primary-foreground! [&>button:nth-child(2):active]:bg-primary/80!';
