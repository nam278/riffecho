// @vitest-environment happy-dom
/**
 * The share image (ticket H3): one canvas path for both apps, and a ngộ card
 * carries the look of its tier.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  renderDictationGameShareBlob,
  type DictationGameShareImage,
} from '@/components/game/share-canvas';

type Call = {
  op: string;
  args: unknown[];
  fill: unknown;
  stroke: unknown;
  alpha: unknown;
};

let calls: Call[] = [];

/** A 2d context that records what was drawn and with which paint. */
function fakeContext() {
  let state: Record<string, unknown> = { globalAlpha: 1 };
  const stack: Record<string, unknown>[] = [];
  return new Proxy(
    {},
    {
      get(_, key: string) {
        if (key === 'measureText') {
          return (text: string) => ({ width: text.length * 10 });
        }
        if (key === 'save') return () => stack.push({ ...state });
        if (key === 'restore') return () => (state = stack.pop()!);
        if (key in state) return state[key];
        return (...args: unknown[]) =>
          calls.push({
            op: key,
            args,
            fill: state.fillStyle,
            stroke: state.strokeStyle,
            alpha: state.globalAlpha,
          });
      },
      set(_, key: string, value) {
        state[key] = value;
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
}

const INK = 'rgb(1, 1, 1)';
const PAPER = 'rgb(2, 2, 2)';
const ACCENT = 'rgb(3, 3, 3)';
const GOLD = 'rgb(4, 4, 4)';

beforeEach(() => {
  calls = [];
  const style = document.createElement('style');
  style.textContent = `:root { --card: ${PAPER}; --card-foreground: ${INK}; --foreground: ${INK}; --accent: ${ACCENT}; --accent-foreground: ${INK}; --secondary: ${GOLD}; --secondary-foreground: ${INK}; --primary: rgb(5, 5, 5); }`;
  document.head.append(style);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    fakeContext() as never,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
    (callback) => callback(new Blob(['png'], { type: 'image/png' })),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  document.head.innerHTML = '';
  delete document.documentElement.dataset.themeStyle;
});

const image = (
  tier?: DictationGameShareImage['tier'],
): DictationGameShareImage => ({
  filename: 'riffecho-ngo-2.png',
  stamp: 'Ngộ #2 · Chặng 1',
  title: 'Thạch Hầu Xuất Thế',
  body: 'một dòng ngộ',
  note: null,
  tier,
});

const texts = () =>
  calls.filter((call) => call.op === 'fillText').map((call) => call.args[0]);

/** The paint laid over the whole sheet after the paper itself. */
const tint = () =>
  calls
    .filter(
      (call) =>
        call.op === 'fillRect' && call.args[2] === 1080 && call.args[3] === 1350,
    )
    .slice(1)
    .map((call) => [call.fill, call.alpha]);

const frames = () =>
  calls
    .filter(
      (call) =>
        call.op === 'strokeRect' && [38, 58].includes(call.args[0] as number),
    )
    .map((call) => [call.args[0], call.stroke, call.alpha]);

/** The medal: its disc paint and the corners of the mark drawn on it. */
function medal(name: string) {
  const end = calls.findIndex(
    (call) => call.op === 'fillText' && call.args[0] === `Thẻ ${name}`,
  );
  const disc = calls.findIndex(
    (call) => call.op === 'arc' && call.args[0] === 540 && call.args[2] === 56,
  );
  const drawn = calls.slice(disc, end);
  return {
    disc: drawn.find((call) => call.op === 'fill')!.fill,
    corners: drawn.filter((call) => call.op === 'lineTo').length,
    rings: drawn.filter((call) => call.op === 'arc').length,
  };
}

describe('the share image of a ngộ card', () => {
  it('draws Thường as a thin frame with a ring', async () => {
    await renderDictationGameShareBlob(image('common'));

    expect(texts()).toContain('Thẻ Thường');
    expect(tint()).toEqual([]);
    expect(frames()).toEqual([[38, INK, 0.4]]);
    expect(medal('Thường')).toEqual({ disc: PAPER, corners: 0, rings: 2 });
  });

  it('draws Hiếm on the accent tint with an ink frame and a diamond', async () => {
    await renderDictationGameShareBlob(image('rare'));

    expect(texts()).toContain('Thẻ Hiếm');
    expect(tint()).toEqual([[ACCENT, 0.25]]);
    expect(frames()).toEqual([[38, INK, 1]]);
    expect(medal('Hiếm')).toEqual({ disc: ACCENT, corners: 3, rings: 1 });
  });

  it('draws Cực phẩm on the gold tint with a double frame and a star', async () => {
    await renderDictationGameShareBlob(image('epic'));

    expect(texts()).toContain('Thẻ Cực phẩm');
    expect(tint()).toEqual([[GOLD, 0.3]]);
    expect(frames()).toEqual([
      [38, INK, 1],
      [58, INK, 1],
    ]);
    expect(medal('Cực phẩm')).toEqual({ disc: GOLD, corners: 9, rings: 1 });
  });

  it('inks the Cực phẩm medal where the skin has no gold', async () => {
    document.documentElement.dataset.themeStyle = 'editorial';
    await renderDictationGameShareBlob(image('epic'));

    expect(medal('Cực phẩm').disc).toBe(INK);
  });

  it('leaves a page card as it was, with no tier', async () => {
    const blob = await renderDictationGameShareBlob(image());

    expect(blob.type).toBe('image/png');
    expect(texts().filter((text) => String(text).startsWith('Thẻ'))).toEqual([]);
    expect(tint()).toEqual([]);
    expect(frames()).toEqual([
      [38, INK, 1],
      [58, GOLD, 1],
    ]);
    expect(texts()).toContain('RiffEcho · Nghe chép');
    expect(texts().join(' ')).not.toMatch(/https?:|www\./);
  });
});

describe('a long ngộ line', () => {
  it('stops above the tier medal', async () => {
    await renderDictationGameShareBlob({
      ...image('epic'),
      body: 'chữ '.repeat(400),
    });

    const baselines = calls
      .filter(
        (call) => call.op === 'fillText' && String(call.args[0]).includes('chữ'),
      )
      .map((call) => call.args[2] as number);

    expect(baselines.length).toBeGreaterThan(3);
    // The medal's disc is centred at 1020 with a radius of 56.
    expect(Math.max(...baselines)).toBeLessThan(1020 - 56);
  });
});
