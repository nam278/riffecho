// Ported verbatim from riff/features/dictation-game for mobile P3 (#178); mobile-only changes: none (imports resolve via mobile aliases).
/** Shared ink/paper tokens and small SVG helpers for the portrait heads. */

export const INK = 'var(--foreground)';
export const PAPER = 'var(--background)';

/** Lines for a small fan of pine needles: [x1, y1, x2, y2] per needle. */
export function needleFan(
  cx: number,
  cy: number,
  centre: number,
  length: number,
  count = 5,
  spread = 26,
): string {
  const lines: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0 : i / (count - 1) - 0.5;
    const angle = ((centre + t * 2 * spread) * Math.PI) / 180;
    const x = (cx + Math.cos(angle) * length).toFixed(1);
    const y = (cy + Math.sin(angle) * length).toFixed(1);
    lines.push(`M${cx} ${cy}L${x} ${y}`);
  }
  return lines.join('');
}

/**
 * An outlined stroke: a wide INK path with a narrower coloured path on top.
 * Inside a `<g fill="none" strokeLinecap="round">` leave `cap` unset so the
 * paths inherit it; standalone, pass `cap` to set both on the paths.
 */
export function InkStroke({
  d,
  outer,
  inner,
  colour,
  cap,
}: {
  d: string;
  outer: number | string;
  inner: number | string;
  colour: string;
  cap?: 'round' | 'butt' | 'square';
}) {
  const own = cap ? { fill: 'none', strokeLinecap: cap } : {};
  return (
    <>
      <path d={d} {...own} stroke={INK} strokeWidth={outer} />
      <path d={d} {...own} stroke={colour} strokeWidth={inner} />
    </>
  );
}

export function Needles({
  d,
  colour,
  width = 1.5,
}: {
  d: string;
  colour: string;
  width?: number;
}) {
  return (
    <g fill="none" strokeLinecap="round">
      <InkStroke colour={colour} d={d} inner={width} outer={width + 1.5} />
    </g>
  );
}

/** A tiny extra eye: white, with a pupil. */
export function LittleEye({ cx, cy, r = 1.35 }: { cx: number; cy: number; r?: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} fill={PAPER} r={r} stroke={INK} strokeWidth="0.7" />
      <circle cx={cx + 0.15} cy={cy + 0.1} fill={INK} r={r * 0.5} />
    </g>
  );
}

/** One coin-shaped spot: a round coin with a square hole. */
export function CoinSpot({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  const hole = r * 0.8;
  return (
    <g>
      <circle cx={cx} cy={cy} fill={PAPER} r={r} stroke={INK} strokeWidth="0.9" />
      <rect fill={INK} height={hole} width={hole} x={cx - hole / 2} y={cy - hole / 2} />
    </g>
  );
}
