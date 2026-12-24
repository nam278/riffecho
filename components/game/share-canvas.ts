/**
 * The share image of Tàng Kinh Các, one canvas path for both apps (v1.32,
 * ticket H3): a static 1080×1350 portrait drawn locally, no URL, no network,
 * storage or permission. Each app only takes the PNG bytes where it needs
 * them (download, or the share sheet).
 *
 * Paper, ink and tier paints come from the active skin's CSS tokens with warm
 * fallbacks. Bangers and Nunito Variable are awaited before drawing; if a
 * font is missing, the canvas falls back to cursive/system like CSS does.
 */

import type { DictationGameTier } from '@/lib/dictation-game';
import { wrapShareText } from '@/lib/share-text';

import { BATTLE_TIER_NAMES } from './battle-view';

/** Portrait export size: 4:5, the spec's share card. */
export const DICTATION_GAME_SHARE_WIDTH = 1080;
export const DICTATION_GAME_SHARE_HEIGHT = 1350;

/** The local brand footer; no URL, no account. */
export const DICTATION_GAME_SHARE_BRAND = 'RiffEcho · Nghe chép';

/** What one share image says; each app's share model builds it. */
export type DictationGameShareImage = {
  /** Also seeds the paper grain. */
  filename: string;
  stamp: string;
  title: string;
  body: string;
  note: string | null;
  /** The tier look of a ngộ card; pages carry none. */
  tier?: DictationGameTier;
};

const CARD_WIDTH = DICTATION_GAME_SHARE_WIDTH;
const CARD_HEIGHT = DICTATION_GAME_SHARE_HEIGHT;

const CONTENT_LEFT = 112;
const CONTENT_RIGHT = CARD_WIDTH - CONTENT_LEFT;
const CONTENT_WIDTH = CONTENT_RIGHT - CONTENT_LEFT;

/** Bangers for the display title, Nunito Variable for every text block. */
const DICTATION_GAME_SHARE_DISPLAY_FONT =
  '"Bangers", "Comic Sans MS", "Chalkboard SE", cursive';
const DICTATION_GAME_SHARE_BODY_FONT =
  '"Nunito Variable", "Nunito", ui-rounded, system-ui, sans-serif';

const TOP_LABEL_BASELINE = 150;
const STAMP_TOP = 194;
const STAMP_HEIGHT = 50;
const TITLE_BASELINE = 350;
const TITLE_LINE_HEIGHT = 86;
const TITLE_MAX_LINES = 3;
const BODY_FONT_SIZE = 38;
const BODY_LINE_HEIGHT = 58;
const BODY_MAX_LINES = 12;
const NOTE_FONT_SIZE = 26;
const NOTE_LINE_HEIGHT = 36;
const NOTE_MAX_LINES = 5;
const FOOTER_RULE_Y = 1182;
const FOOTER_TEXT_BASELINE = 1248;
const MARK_SIZE = 58;
/** The tier medal of a ngộ card, above the footer. */
const MEDAL_Y = 1020;
const MEDAL_RADIUS = 56;
const MEDAL_NAME_BASELINE = 1134;

type DictationGameSharePalette = {
  paper: string;
  ink: string;
  /** The skin's primary: stamp, label and brand. */
  accent: string;
  gold: string;
  /** The Hiếm tint and what reads on it. */
  rare: string;
  onRare: string;
  onGold: string;
  /** Tạp chí has no gold, so its Cực phẩm medal is ink. */
  epicInk: boolean;
};

/** Warm paper/ink/red/gold used when a token is absent (e.g. bare page). */
const DICTATION_GAME_SHARE_FALLBACK_PALETTE = {
  paper: '#f7f0dd',
  ink: '#231b12',
  accent: '#9d2b20',
  gold: '#c79a2e',
  rare: '#7fb8c9',
};

function cssToken(
  styles: CSSStyleDeclaration,
  name: string,
  fallback: string,
): string {
  const value = styles.getPropertyValue(name).trim();
  return value.length === 0 ? fallback : value;
}

/**
 * Resolve the paints from the active skin. The computed custom properties
 * stay in the skin's colour space (Chrome 114+ canvas accepts oklch), so the
 * export follows light/dark and every skin without a second palette table.
 */
function resolveDictationGameSharePalette(
  root: HTMLElement = document.documentElement,
): DictationGameSharePalette {
  const styles = getComputedStyle(root);
  const fallback = DICTATION_GAME_SHARE_FALLBACK_PALETTE;
  const ink = cssToken(styles, '--card-foreground', fallback.ink);
  return {
    paper: cssToken(styles, '--card', fallback.paper),
    ink,
    accent: cssToken(styles, '--primary', fallback.accent),
    gold: cssToken(styles, '--secondary', fallback.gold),
    rare: cssToken(styles, '--accent', fallback.rare),
    onRare: cssToken(styles, '--accent-foreground', ink),
    onGold: cssToken(styles, '--secondary-foreground', ink),
    epicInk: root.dataset.themeStyle === 'editorial',
  };
}

async function loadShareFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) {
    return;
  }
  // Vietnamese sample text so the vietnamese unicode-range faces load too.
  const sample = 'RiffEcho · Nghe chép Chặng Ngộ Tổng kết Thẻ Hiếm Cực phẩm';
  // `ready` covers fonts already queued by the panel; the explicit loads pull
  // Bangers/Nunito in even when this is the first text that uses them.
  await document.fonts.ready;
  await Promise.allSettled([
    document.fonts.load(`76px ${DICTATION_GAME_SHARE_DISPLAY_FONT}`, sample),
    document.fonts.load(
      `600 ${BODY_FONT_SIZE}px ${DICTATION_GAME_SHARE_BODY_FONT}`,
      sample,
    ),
    document.fonts.load(
      `700 ${NOTE_FONT_SIZE}px ${DICTATION_GAME_SHARE_BODY_FONT}`,
      sample,
    ),
    document.fonts.load(`800 24px ${DICTATION_GAME_SHARE_BODY_FONT}`, sample),
  ]);
}

/** Draw the card at the exact export size. */
async function renderDictationGameShareCard(
  model: DictationGameShareImage,
): Promise<HTMLCanvasElement> {
  const palette = resolveDictationGameSharePalette();
  await loadShareFonts();

  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (ctx === null) {
    throw new Error('dictation-game-share: canvas-2d-unavailable');
  }

  drawShareCard(ctx, model, palette);
  return canvas;
}

/** The card as PNG bytes. */
export async function renderDictationGameShareBlob(
  model: DictationGameShareImage,
): Promise<Blob> {
  return canvasToPngBlob(await renderDictationGameShareCard(model));
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new Error('dictation-game-share: png-encode-failed'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

/* ------------------------------------------------------------------ */
/* Drawing                                                             */
/* ------------------------------------------------------------------ */

function drawShareCard(
  ctx: CanvasRenderingContext2D,
  model: DictationGameShareImage,
  palette: DictationGameSharePalette,
): void {
  ctx.save();
  ctx.clearRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  if (model.tier !== undefined) {
    drawTierTint(ctx, palette, model.tier);
  }

  drawPaperGrain(ctx, palette, model.filename);
  if (model.tier === undefined) {
    drawFrame(ctx, palette);
  } else {
    drawTierFrame(ctx, palette, model.tier);
  }
  // Ink on a tint: the skin's primary does not read on every one.
  drawTopLabel(
    ctx,
    palette,
    model.tier === undefined ? palette.accent : palette.ink,
  );

  const stampBottom = drawStamp(ctx, palette, model.stamp);
  const titleBottom = drawTitle(ctx, palette, model.title, stampBottom);
  const dividerY = Math.min(titleBottom + 36, 720);
  drawDivider(ctx, palette, dividerY);

  const noteLayout =
    model.note === null ? null : layoutNote(ctx, model.note);
  const bodyTop = dividerY + 62;
  const bodyBottomLimit =
    model.tier !== undefined
      ? MEDAL_Y - MEDAL_RADIUS - 28
      : noteLayout === null
        ? FOOTER_RULE_Y - 58
        : noteLayout.top - 28;
  const maxBodyLines = Math.max(
    1,
    Math.min(
      BODY_MAX_LINES,
      Math.floor((bodyBottomLimit - bodyTop) / BODY_LINE_HEIGHT) + 1,
    ),
  );
  const bodyLines = layoutBody(ctx, model.body, maxBodyLines);
  // Short passages sit a little lower than the divider so the page does not
  // read as top-heavy; long ones stay top-aligned.
  const slack = Math.max(
    0,
    (bodyBottomLimit - bodyTop - (bodyLines.length - 1) * BODY_LINE_HEIGHT) / 2,
  );
  // A tier card has its medal below, so its line sits midway to it.
  drawBody(
    ctx,
    palette,
    bodyLines,
    bodyTop + (model.tier === undefined ? Math.min(slack, 120) : slack),
  );

  if (noteLayout !== null) {
    drawNote(ctx, palette, noteLayout);
  }
  if (model.tier !== undefined) {
    drawTierMedal(ctx, palette, model.tier);
  }

  drawFooter(ctx, palette);
  ctx.restore();
}

/** Deterministic speckle: paper tooth, no network or random seed leaking. */
function drawPaperGrain(
  ctx: CanvasRenderingContext2D,
  palette: DictationGameSharePalette,
  seed: string,
): void {
  let state = hashString(seed);
  const random = () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  ctx.save();
  ctx.fillStyle = palette.ink;
  ctx.globalAlpha = 0.035;
  for (let index = 0; index < 620; index += 1) {
    const size = 0.8 + random() * 1.6;
    ctx.fillRect(random() * CARD_WIDTH, random() * CARD_HEIGHT, size, size);
  }

  ctx.fillStyle = palette.gold;
  ctx.globalAlpha = 0.08;
  for (let index = 0; index < 90; index += 1) {
    const size = 1 + random() * 2;
    ctx.fillRect(random() * CARD_WIDTH, random() * CARD_HEIGHT, size, size);
  }
  ctx.restore();
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  palette: DictationGameSharePalette,
): void {
  ctx.save();
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 6;
  ctx.strokeRect(38, 38, CARD_WIDTH - 76, CARD_HEIGHT - 76);

  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(58, 58, CARD_WIDTH - 116, CARD_HEIGHT - 116);

  ctx.fillStyle = palette.gold;
  for (const [x, y] of [
    [58, 58],
    [CARD_WIDTH - 58, 58],
    [58, CARD_HEIGHT - 58],
    [CARD_WIDTH - 58, CARD_HEIGHT - 58],
  ]) {
    drawDiamond(ctx, x!, y!, 7);
  }
  ctx.restore();
}

/** The tier's wash over the paper, as on screen; Thường stays plain. */
function drawTierTint(
  ctx: CanvasRenderingContext2D,
  palette: DictationGameSharePalette,
  tier: DictationGameTier,
): void {
  if (tier === 'common') return;
  ctx.save();
  ctx.globalAlpha = tier === 'rare' ? 0.25 : 0.3;
  ctx.fillStyle = tier === 'rare' ? palette.rare : palette.gold;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  ctx.restore();
}

/** Thường thin and faint, Hiếm solid ink, Cực phẩm a double rule. */
function drawTierFrame(
  ctx: CanvasRenderingContext2D,
  palette: DictationGameSharePalette,
  tier: DictationGameTier,
): void {
  ctx.save();
  ctx.strokeStyle = palette.ink;
  ctx.globalAlpha = tier === 'common' ? 0.4 : 1;
  ctx.lineWidth = tier === 'common' ? 6 : 12;
  ctx.strokeRect(38, 38, CARD_WIDTH - 76, CARD_HEIGHT - 76);
  if (tier === 'epic') {
    ctx.lineWidth = 4;
    ctx.strokeRect(58, 58, CARD_WIDTH - 116, CARD_HEIGHT - 116);
  }
  ctx.restore();
}

/**
 * The medal of the large card: a disc carrying ○, ◇ or ☆, and the tier's
 * name under it, so the tier reads without colour.
 */
function drawTierMedal(
  ctx: CanvasRenderingContext2D,
  palette: DictationGameSharePalette,
  tier: DictationGameTier,
): void {
  const x = CARD_WIDTH / 2;
  const disc =
    tier === 'common'
      ? { fill: palette.paper, mark: palette.ink }
      : tier === 'rare'
        ? { fill: palette.rare, mark: palette.onRare }
        : palette.epicInk
          ? { fill: palette.ink, mark: palette.paper }
          : { fill: palette.gold, mark: palette.onGold };

  ctx.save();
  ctx.fillStyle = disc.fill;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, MEDAL_Y, MEDAL_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = disc.mark;
  if (tier === 'common') {
    ctx.strokeStyle = disc.mark;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(x, MEDAL_Y, 24, 0, Math.PI * 2);
    ctx.stroke();
  } else if (tier === 'rare') {
    drawDiamond(ctx, x, MEDAL_Y, 32);
  } else {
    drawStar(ctx, x, MEDAL_Y, 34);
  }

  ctx.font = `800 34px ${DICTATION_GAME_SHARE_BODY_FONT}`;
  ctx.fillStyle = palette.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`Thẻ ${BATTLE_TIER_NAMES[tier]}`, x, MEDAL_NAME_BASELINE);
  ctx.restore();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
): void {
  ctx.beginPath();
  for (let point = 0; point < 10; point += 1) {
    const angle = (Math.PI * point) / 5 - Math.PI / 2;
    const reach = point % 2 === 0 ? radius : radius * 0.45;
    const to = [x + reach * Math.cos(angle), y + reach * Math.sin(angle)] as const;
    if (point === 0) ctx.moveTo(...to);
    else ctx.lineTo(...to);
  }
  ctx.closePath();
  ctx.fill();
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x, y - radius);
  ctx.lineTo(x + radius, y);
  ctx.lineTo(x, y + radius);
  ctx.lineTo(x - radius, y);
  ctx.closePath();
  ctx.fill();
}

function drawTopLabel(
  ctx: CanvasRenderingContext2D,
  palette: DictationGameSharePalette,
  color: string,
): void {
  ctx.save();
  ctx.font = `800 20px ${DICTATION_GAME_SHARE_BODY_FONT}`;
  ctx.letterSpacing = '8px';
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('TÀNG KINH CÁC', CARD_WIDTH / 2, TOP_LABEL_BASELINE);
  ctx.letterSpacing = '0px';

  ctx.fillStyle = palette.gold;
  drawDiamond(ctx, CARD_WIDTH / 2 - 168, TOP_LABEL_BASELINE - 7, 5);
  drawDiamond(ctx, CARD_WIDTH / 2 + 168, TOP_LABEL_BASELINE - 7, 5);
  ctx.restore();
}

/** The chapter/ngộ stamp; returns the bottom edge for the title layout. */
function drawStamp(
  ctx: CanvasRenderingContext2D,
  palette: DictationGameSharePalette,
  stamp: string,
): number {
  const label = stamp.toUpperCase();

  ctx.save();
  ctx.font = `800 24px ${DICTATION_GAME_SHARE_BODY_FONT}`;
  ctx.letterSpacing = '2px';
  const textWidth = ctx.measureText(label).width;
  const boxWidth = Math.min(textWidth + 52, CONTENT_WIDTH);
  const centerY = STAMP_TOP + STAMP_HEIGHT / 2;

  ctx.translate(CARD_WIDTH / 2, centerY);
  ctx.rotate(-0.03);
  ctx.fillStyle = palette.paper;
  ctx.fillRect(-boxWidth / 2, -STAMP_HEIGHT / 2, boxWidth, STAMP_HEIGHT);
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(-boxWidth / 2, -STAMP_HEIGHT / 2, boxWidth, STAMP_HEIGHT);
  ctx.fillStyle = palette.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 1);
  ctx.restore();

  return STAMP_TOP + STAMP_HEIGHT;
}

/** Bangers title, up to three lines; returns the last baseline + descender. */
function drawTitle(
  ctx: CanvasRenderingContext2D,
  palette: DictationGameSharePalette,
  title: string,
  stampBottom: number,
): number {
  ctx.save();
  ctx.font = `76px ${DICTATION_GAME_SHARE_DISPLAY_FONT}`;
  ctx.fillStyle = palette.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  const measure = (text: string) => ctx.measureText(text).width;
  const block = wrapShareText(
    title,
    CONTENT_WIDTH - 16,
    TITLE_MAX_LINES,
    measure,
  );

  let baseline = Math.max(TITLE_BASELINE, stampBottom + 106);
  for (const line of block.lines) {
    ctx.fillText(line, CARD_WIDTH / 2, baseline);
    baseline += TITLE_LINE_HEIGHT;
  }

  const bottom = baseline - TITLE_LINE_HEIGHT;
  ctx.restore();
  return bottom;
}

function drawDivider(
  ctx: CanvasRenderingContext2D,
  palette: DictationGameSharePalette,
  y: number,
): void {
  const width = 250;
  ctx.save();
  strokeGoldInkRule(
    ctx,
    palette,
    CARD_WIDTH / 2 - width / 2,
    CARD_WIDTH / 2 + width / 2,
    y,
    { gold: 8, ink: 2.5 },
  );

  ctx.fillStyle = palette.accent;
  drawDiamond(ctx, CARD_WIDTH / 2, y, 6);
  ctx.restore();
}

/** Gold under-rule peeking below a thin ink rule; used by divider + footer. */
function strokeGoldInkRule(
  ctx: CanvasRenderingContext2D,
  palette: DictationGameSharePalette,
  fromX: number,
  toX: number,
  y: number,
  widths: { gold: number; ink: number },
): void {
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = widths.gold;
  ctx.beginPath();
  ctx.moveTo(fromX, y + 3);
  ctx.lineTo(toX, y + 3);
  ctx.stroke();

  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = widths.ink;
  ctx.beginPath();
  ctx.moveTo(fromX, y);
  ctx.lineTo(toX, y);
  ctx.stroke();
}

function layoutBody(
  ctx: CanvasRenderingContext2D,
  body: string,
  maxLines: number,
): string[] {
  ctx.save();
  ctx.font = `600 ${BODY_FONT_SIZE}px ${DICTATION_GAME_SHARE_BODY_FONT}`;
  const measure = (text: string) => ctx.measureText(text).width;
  const block = wrapShareText(body, CONTENT_WIDTH, maxLines, measure);
  ctx.restore();
  return block.lines;
}

function drawBody(
  ctx: CanvasRenderingContext2D,
  palette: DictationGameSharePalette,
  lines: readonly string[],
  firstBaseline: number,
): void {
  ctx.save();
  ctx.font = `600 ${BODY_FONT_SIZE}px ${DICTATION_GAME_SHARE_BODY_FONT}`;
  ctx.fillStyle = palette.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  let baseline = firstBaseline;
  for (const line of lines) {
    ctx.fillText(line, CARD_WIDTH / 2, baseline);
    baseline += BODY_LINE_HEIGHT;
  }
  ctx.restore();
}

type NoteLayout = {
  lines: string[];
  top: number;
  height: number;
};

function layoutNote(
  ctx: CanvasRenderingContext2D,
  note: string,
): NoteLayout {
  ctx.save();
  ctx.font = `700 ${NOTE_FONT_SIZE}px ${DICTATION_GAME_SHARE_BODY_FONT}`;
  const measure = (text: string) => ctx.measureText(text).width;
  const block = wrapShareText(note, CONTENT_WIDTH - 76, NOTE_MAX_LINES, measure);
  ctx.restore();

  const height = block.lines.length * NOTE_LINE_HEIGHT + 44;
  return {
    lines: block.lines,
    top: FOOTER_RULE_Y - 54 - height,
    height,
  };
}

function drawNote(
  ctx: CanvasRenderingContext2D,
  palette: DictationGameSharePalette,
  layout: NoteLayout,
): void {
  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = palette.gold;
  ctx.fillRect(CONTENT_LEFT, layout.top, CONTENT_WIDTH, layout.height);
  ctx.globalAlpha = 0.4;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(CONTENT_LEFT, layout.top, CONTENT_WIDTH, layout.height);
  ctx.globalAlpha = 1;

  ctx.fillStyle = palette.accent;
  ctx.fillRect(CONTENT_LEFT, layout.top, 6, layout.height);

  ctx.font = `700 ${NOTE_FONT_SIZE}px ${DICTATION_GAME_SHARE_BODY_FONT}`;
  ctx.fillStyle = palette.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let baseline = layout.top + 32;
  for (const line of layout.lines) {
    ctx.fillText(line, CONTENT_LEFT + 34, baseline);
    baseline += NOTE_LINE_HEIGHT;
  }
  ctx.restore();
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  palette: DictationGameSharePalette,
): void {
  ctx.save();
  strokeGoldInkRule(
    ctx,
    palette,
    CONTENT_LEFT,
    CONTENT_RIGHT,
    FOOTER_RULE_Y,
    { gold: 5, ink: 1.5 },
  );

  ctx.font = `800 30px ${DICTATION_GAME_SHARE_BODY_FONT}`;
  ctx.fillStyle = palette.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(DICTATION_GAME_SHARE_BRAND, CONTENT_LEFT, FOOTER_TEXT_BASELINE);

  drawBrandMark(
    ctx,
    palette,
    CONTENT_RIGHT - MARK_SIZE,
    FOOTER_TEXT_BASELINE - MARK_SIZE / 2,
  );
  ctx.restore();
}

/**
 * Small local mark: an ink-outlined square with a hand-lettered R and one gold
 * diamond. No icon file, no URL, no personal identifier.
 */
function drawBrandMark(
  ctx: CanvasRenderingContext2D,
  palette: DictationGameSharePalette,
  x: number,
  y: number,
): void {
  ctx.save();
  ctx.fillStyle = palette.paper;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x, y, MARK_SIZE, MARK_SIZE, 8);
  ctx.fill();
  ctx.stroke();

  ctx.font = `42px ${DICTATION_GAME_SHARE_DISPLAY_FONT}`;
  ctx.fillStyle = palette.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = '0px';
  ctx.fillText('R', x + MARK_SIZE / 2, y + MARK_SIZE / 2 + 2);

  ctx.fillStyle = palette.gold;
  drawDiamond(ctx, x + MARK_SIZE - 4, y + 4, 6);
  ctx.restore();
}
