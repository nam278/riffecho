/**
 * Tàng Kinh Các share-card canvas (v1.32, issue #125).
 *
 * Draws the 1080×1350 portrait and downloads it as a local PNG. The card is a
 * static image — reduced motion has nothing to disable — and no network,
 * storage or permission is involved: `toBlob` → object URL → temporary
 * `<a download>` → revoke.
 *
 * Paper, ink and gold come from the active skin's CSS tokens with warm
 * fallbacks, so the export matches the panel theme. Bangers and Nunito
 * Variable are awaited before drawing; if a font is missing, the canvas
 * falls back to cursive/system like CSS does.
 *
 * The strings themselves come from the pure `share.ts` model; this module
 * only measures, wraps and paints.
 */

import { DICTATION_GAME_SHARE_BRAND } from './copy';
import {
  DICTATION_GAME_SHARE_HEIGHT,
  DICTATION_GAME_SHARE_WIDTH,
  wrapShareText,
  type DictationGameShareCardModel,
} from './share';

const CARD_WIDTH = DICTATION_GAME_SHARE_WIDTH;
const CARD_HEIGHT = DICTATION_GAME_SHARE_HEIGHT;

const CONTENT_LEFT = 112;
const CONTENT_RIGHT = CARD_WIDTH - CONTENT_LEFT;
const CONTENT_WIDTH = CONTENT_RIGHT - CONTENT_LEFT;

/** Bangers for the display title, Nunito Variable for every text block. */
export const DICTATION_GAME_SHARE_DISPLAY_FONT =
  '"Bangers", "Comic Sans MS", "Chalkboard SE", cursive';
export const DICTATION_GAME_SHARE_BODY_FONT =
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

export type DictationGameSharePalette = {
  paper: string;
  ink: string;
  accent: string;
  gold: string;
};

/** Warm paper/ink/red/gold used when a token is absent (e.g. bare page). */
const DICTATION_GAME_SHARE_FALLBACK_PALETTE: DictationGameSharePalette = {
  paper: '#f7f0dd',
  ink: '#231b12',
  accent: '#9d2b20',
  gold: '#c79a2e',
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
 * Resolve paper/ink/gold from the active skin. The computed custom properties
 * stay in the skin's colour space (Chrome 114+ canvas accepts oklch), so the
 * export follows light/dark and every skin without a second palette table.
 */
export function resolveDictationGameSharePalette(
  root: HTMLElement = document.documentElement,
): DictationGameSharePalette {
  const styles = getComputedStyle(root);
  return {
    paper: cssToken(
      styles,
      '--card',
      DICTATION_GAME_SHARE_FALLBACK_PALETTE.paper,
    ),
    ink: cssToken(
      styles,
      '--card-foreground',
      DICTATION_GAME_SHARE_FALLBACK_PALETTE.ink,
    ),
    accent: cssToken(
      styles,
      '--primary',
      DICTATION_GAME_SHARE_FALLBACK_PALETTE.accent,
    ),
    gold: cssToken(
      styles,
      '--secondary',
      DICTATION_GAME_SHARE_FALLBACK_PALETTE.gold,
    ),
  };
}

async function loadShareFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) {
    return;
  }
  // Vietnamese sample text so the vietnamese unicode-range faces load too.
  const sample = 'RiffEcho · Nghe chép Chặng Ngộ Tổng kết';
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

/** Build the canvas at the exact export size. */
async function renderDictationGameShareCard(
  model: DictationGameShareCardModel,
  palette: DictationGameSharePalette = resolveDictationGameSharePalette(),
): Promise<HTMLCanvasElement> {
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

/** Convenience for callers that only want the PNG bytes. */
export async function renderDictationGameSharePng(
  model: DictationGameShareCardModel,
  palette?: DictationGameSharePalette,
): Promise<Blob> {
  const canvas = await renderDictationGameShareCard(model, palette);
  return canvasToPngBlob(canvas);
}

/**
 * Export and download the card locally. A module-level guard makes a second
 * call return false while one export is in flight, across both entry points.
 */
export async function exportDictationGameShareCard(
  model: DictationGameShareCardModel,
): Promise<boolean> {
  if (shareExportInFlight) {
    return false;
  }
  shareExportInFlight = true;
  try {
    const blob = await renderDictationGameSharePng(model);
    downloadBlob(blob, model.filename);
    return true;
  } finally {
    shareExportInFlight = false;
  }
}

let shareExportInFlight = false;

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

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    // Revoke on a later task so Chrome has started the download.
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
}

/* ------------------------------------------------------------------ */
/* Drawing                                                             */
/* ------------------------------------------------------------------ */

function drawShareCard(
  ctx: CanvasRenderingContext2D,
  model: DictationGameShareCardModel,
  palette: DictationGameSharePalette,
): void {
  ctx.save();
  ctx.clearRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  drawPaperGrain(ctx, palette, model.filename);
  drawFrame(ctx, palette);
  drawTopLabel(ctx, palette);

  const stampBottom = drawStamp(ctx, palette, model.stamp);
  const titleBottom = drawTitle(ctx, palette, model.title, stampBottom);
  const dividerY = Math.min(titleBottom + 36, 720);
  drawDivider(ctx, palette, dividerY);

  const noteLayout =
    model.note === null ? null : layoutNote(ctx, model.note);
  const bodyTop = dividerY + 62;
  const bodyBottomLimit =
    noteLayout === null ? FOOTER_RULE_Y - 58 : noteLayout.top - 28;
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
  drawBody(ctx, palette, bodyLines, bodyTop + Math.min(slack, 120));

  if (noteLayout !== null) {
    drawNote(ctx, palette, noteLayout);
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
): void {
  ctx.save();
  ctx.font = `800 20px ${DICTATION_GAME_SHARE_BODY_FONT}`;
  ctx.letterSpacing = '8px';
  ctx.fillStyle = palette.accent;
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
