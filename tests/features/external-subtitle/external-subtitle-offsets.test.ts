// @vitest-environment happy-dom
/**
 * External-subtitle per-line offsets (#289): compact Chính/Phụ controls in
 * the popover, secondary row visibility, and Dịch AI staying on the primary
 * cue/offset (a secondary offset change never triggers AI work).
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExternalSubtitleSurface } from '@/features/external-subtitle/components/ExternalSubtitleSurface';
import { EXTERNAL_SUBTITLE_AI_CUE_MAX_CHARS } from '@/lib/external-subtitle-ai';
import { pickExternalSubtitleSettings } from '@/lib/external-subtitle-settings';
import { DEFAULT_SETTINGS } from '@/lib/storage';
import type { ExternalSubtitleTrack } from '@/lib/external-subtitle';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | null = null;
let container: HTMLElement | null = null;
let video: HTMLVideoElement | null = null;
let sendMessage: ReturnType<typeof vi.fn>;

const primaryTrack: ExternalSubtitleTrack = {
  name: 'movie.en.srt',
  cues: [
    { startMs: 1_000, endMs: 2_000, text: 'One' },
    { startMs: 4_000, endMs: 5_000, text: 'Two' },
    { startMs: 7_000, endMs: 8_000, text: 'Three' },
    { startMs: 10_000, endMs: 11_000, text: 'Four' },
    { startMs: 13_000, endMs: 14_000, text: 'Five' },
  ],
};

const secondaryTrack: ExternalSubtitleTrack = {
  name: 'movie.vi.srt',
  cues: [
    { startMs: 1_000, endMs: 2_000, text: 'Phụ một' },
    { startMs: 4_000, endMs: 5_000, text: 'Phụ hai' },
    { startMs: 13_000, endMs: 14_000, text: 'Phụ năm' },
  ],
};

type SurfaceOverrides = {
  track?: ExternalSubtitleTrack | null;
  secondaryTrack?: ExternalSubtitleTrack | null;
  offsetSeconds?: number;
  secondaryOffsetSeconds?: number;
  aiMode?: boolean;
  aiConfigured?: boolean;
  onOffsetChange?: (
    slot: 'primary' | 'secondary',
    offsetSeconds: number,
  ) => void;
};

function surfaceProps(overrides: SurfaceOverrides = {}) {
  return {
    aiConfigured: overrides.aiConfigured ?? false,
    aiMode: overrides.aiMode ?? false,
    aiSignature: '',
    offsetSeconds: overrides.offsetSeconds ?? 0,
    secondaryOffsetSeconds: overrides.secondaryOffsetSeconds ?? 0,
    onAiModeChange: () => {},
    onOffsetChange: overrides.onOffsetChange ?? (() => {}),
    onRemoveTrack: () => {},
    onTrackChange: () => {},
    saveError: null,
    secondaryTrack: overrides.secondaryTrack ?? null,
    settings: pickExternalSubtitleSettings(DEFAULT_SETTINGS),
    shadowRoot: null,
    track: overrides.track === undefined ? primaryTrack : overrides.track,
    video: video!,
  };
}

async function renderSurface(overrides: SurfaceOverrides = {}): Promise<void> {
  await act(async () => {
    root?.render(createElement(ExternalSubtitleSurface, surfaceProps(overrides)));
  });
  await settle();
}

async function openPopover(): Promise<void> {
  await act(async () => {
    document
      .querySelector<HTMLElement>('[aria-label="Phụ đề"]')
      ?.click();
  });
  await settle();
}

beforeEach(() => {
  sendMessage = vi.fn(async (message: unknown) => {
    const request = message as {
      type?: string;
      text?: string;
      targets?: Array<{ text: string }>;
    };
    if (request.type === 'EXTERNAL_SUBTITLE_AI_TRANSLATE') {
      return { ok: true, translation: `Dịch ${request.text ?? ''}` };
    }
    if (request.type === 'EXTERNAL_SUBTITLE_AI_TRANSLATE_BATCH') {
      return {
        ok: true,
        translations: (request.targets ?? []).map(
          (target) => `Dịch ${target.text}`,
        ),
      };
    }
    return { ok: true };
  });
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    media: '',
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
  });
  video = document.createElement('video');
  video.currentTime = 1.5;
  document.body.append(video);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  if (root !== null) {
    await act(async () => root?.unmount());
    root = null;
  }
  container?.remove();
  container = null;
  video?.remove();
  video = null;
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

function byLabel<T extends Element = HTMLElement>(
  host: ParentNode,
  label: string,
): T | null {
  return host.querySelector<T>(`[aria-label="${label}"]`);
}

async function setInputValue(
  input: HTMLInputElement,
  value: string,
): Promise<void> {
  const set = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!.set!;
  await act(async () => {
    set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await settle();
}

async function click(element: Element | null): Promise<void> {
  await act(async () => {
    element?.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
  });
  await settle();
}

describe('ExternalSubtitleSurface offset controls', () => {
  it('shows Chính and Phụ rows with slider, numeric input and reset when a secondary track is shown', async () => {
    const onOffsetChange = vi.fn();
    await renderSurface({ secondaryTrack, onOffsetChange });
    await openPopover();

    expect(container!.textContent).toContain('Lệch thời gian');
    const primaryInput = byLabel<HTMLInputElement>(
      container!,
      'Lệch thời gian dòng chính (giây)',
    );
    const secondaryInput = byLabel<HTMLInputElement>(
      container!,
      'Lệch thời gian dòng phụ (giây)',
    );
    const primarySlider = byLabel<HTMLInputElement>(
      container!,
      'Tinh chỉnh lệch thời gian dòng chính',
    );
    const secondarySlider = byLabel<HTMLInputElement>(
      container!,
      'Tinh chỉnh lệch thời gian dòng phụ',
    );
    expect(primaryInput).not.toBeNull();
    expect(secondaryInput).not.toBeNull();
    expect(primaryInput?.value).toBe('0');
    expect(secondaryInput?.value).toBe('0');
    expect(primaryInput?.min).toBe('-3600');
    expect(primaryInput?.max).toBe('3600');
    expect(primaryInput?.step).toBe('0.1');
    expect(primarySlider?.type).toBe('range');
    expect(primarySlider?.min).toBe('-30');
    expect(primarySlider?.max).toBe('30');
    expect(primarySlider?.step).toBe('0.1');
    expect(secondarySlider?.type).toBe('range');
    expect(secondarySlider?.min).toBe('-30');
    expect(secondarySlider?.max).toBe('30');
    expect(secondarySlider?.step).toBe('0.1');

    await setInputValue(secondaryInput!, '1.25');
    expect(onOffsetChange).toHaveBeenLastCalledWith('secondary', 1.3);
    await setInputValue(primaryInput!, '-2.34');
    expect(onOffsetChange).toHaveBeenLastCalledWith('primary', -2.3);
  });

  it('wires the sliders, clamps numeric input and resets each row to 0', async () => {
    const onOffsetChange = vi.fn();
    await renderSurface({
      offsetSeconds: 1.5,
      secondaryOffsetSeconds: -2.5,
      secondaryTrack,
      onOffsetChange,
    });
    await openPopover();

    expect(
      byLabel<HTMLInputElement>(container!, 'Lệch thời gian dòng chính (giây)')
        ?.value,
    ).toBe('1.5');
    expect(
      byLabel<HTMLInputElement>(container!, 'Lệch thời gian dòng phụ (giây)')
        ?.value,
    ).toBe('-2.5');

    const primarySlider = byLabel<HTMLInputElement>(
      container!,
      'Tinh chỉnh lệch thời gian dòng chính',
    )!;
    await setInputValue(primarySlider, '12.5');
    expect(onOffsetChange).toHaveBeenLastCalledWith('primary', 12.5);
    const secondarySlider = byLabel<HTMLInputElement>(
      container!,
      'Tinh chỉnh lệch thời gian dòng phụ',
    )!;
    await setInputValue(secondarySlider, '-7.5');
    expect(onOffsetChange).toHaveBeenLastCalledWith('secondary', -7.5);

    await setInputValue(
      byLabel<HTMLInputElement>(
        container!,
        'Lệch thời gian dòng phụ (giây)',
      )!,
      '99999',
    );
    expect(onOffsetChange).toHaveBeenLastCalledWith('secondary', 3600);

    await click(
      byLabel(container!, 'Đặt lại lệch thời gian dòng chính về 0'),
    );
    expect(onOffsetChange).toHaveBeenLastCalledWith('primary', 0);
    await click(byLabel(container!, 'Đặt lại lệch thời gian dòng phụ về 0'));
    expect(onOffsetChange).toHaveBeenLastCalledWith('secondary', 0);
  });

  it('hides the secondary offset row without a secondary track and while Dịch AI is the second line', async () => {
    await renderSurface({ secondaryTrack: null });
    await openPopover();
    expect(
      byLabel(container!, 'Lệch thời gian dòng chính (giây)'),
    ).not.toBeNull();
    expect(byLabel(container!, 'Lệch thời gian dòng phụ (giây)')).toBeNull();
    expect(
      byLabel(container!, 'Tinh chỉnh lệch thời gian dòng phụ'),
    ).toBeNull();

    await renderSurface({ secondaryTrack, aiMode: false, aiConfigured: true });
    expect(byLabel(container!, 'Lệch thời gian dòng phụ (giây)')).not.toBeNull();

    await renderSurface({ secondaryTrack, aiMode: true, aiConfigured: true });
    expect(
      byLabel(container!, 'Lệch thời gian dòng chính (giây)'),
    ).not.toBeNull();
    expect(byLabel(container!, 'Lệch thời gian dòng phụ (giây)')).toBeNull();
    expect(
      byLabel(container!, 'Tinh chỉnh lệch thời gian dòng phụ'),
    ).toBeNull();
  });
});

describe('ExternalSubtitleSurface Dịch AI and offsets', () => {
  it('keeps AI on the primary cue and ignores secondary offset changes', async () => {
    await renderSurface({
      secondaryTrack,
      aiMode: true,
      aiConfigured: true,
      offsetSeconds: 0,
      secondaryOffsetSeconds: 0,
    });
    await settle();

    const aiTranslateCalls = () =>
      sendMessage.mock.calls
        .map((call) => call[0] as { type?: string; text?: string })
        .filter(
          (message) => message.type === 'EXTERNAL_SUBTITLE_AI_TRANSLATE',
        );
    expect(aiTranslateCalls().map((message) => message.text)).toEqual(['One']);
    expect(
      container!.querySelector('.riff-external-subtitle__vi')?.textContent,
    ).toBe('Dịch One');

    const callsBeforeSecondaryChange = sendMessage.mock.calls.length;
    await renderSurface({
      secondaryTrack,
      aiMode: true,
      aiConfigured: true,
      offsetSeconds: 0,
      secondaryOffsetSeconds: -12,
    });
    await settle();
    // Secondary offset changed (the secondary track cue moved to "Phụ năm"),
    // but AI stays on the primary cue and sends nothing new.
    expect(sendMessage.mock.calls.length).toBe(callsBeforeSecondaryChange);
    expect(
      container!.querySelector('.riff-external-subtitle__vi')?.textContent,
    ).toBe('Dịch One');
  });

  it('translates the new primary cue when the primary offset changes it', async () => {
    await renderSurface({
      secondaryTrack,
      aiMode: true,
      aiConfigured: true,
      offsetSeconds: 0,
      secondaryOffsetSeconds: 0,
    });
    await settle();
    const aiTranslateCalls = () =>
      sendMessage.mock.calls
        .map((call) => call[0] as { type?: string; text?: string })
        .filter(
          (message) => message.type === 'EXTERNAL_SUBTITLE_AI_TRANSLATE',
        );
    expect(aiTranslateCalls().map((message) => message.text)).toEqual(['One']);

    // -12 s makes the primary cue clock read 13.5 s -> "Five" (not prefetched).
    await renderSurface({
      secondaryTrack,
      aiMode: true,
      aiConfigured: true,
      offsetSeconds: -12,
      secondaryOffsetSeconds: 0,
    });
    await settle();
    expect(aiTranslateCalls().map((message) => message.text)).toEqual([
      'One',
      'Five',
    ]);
    expect(
      container!.querySelector('.riff-external-subtitle__vi')?.textContent,
    ).toBe('Dịch Five');
  });

  it('sends capped AI text for a giant cue while the overlay shows the full cue', async () => {
    const giant = ` ${'A'.repeat(EXTERNAL_SUBTITLE_AI_CUE_MAX_CHARS + 400)} `;
    const giantTrack: ExternalSubtitleTrack = {
      name: 'giant.srt',
      cues: [{ startMs: 1_000, endMs: 2_000, text: giant }],
    };
    await renderSurface({
      track: giantTrack,
      aiMode: true,
      aiConfigured: true,
      offsetSeconds: 0,
      secondaryOffsetSeconds: 0,
    });
    await settle();

    const translate = sendMessage.mock.calls
      .map((call) => call[0] as { type?: string; text?: string })
      .find((message) => message.type === 'EXTERNAL_SUBTITLE_AI_TRANSLATE');
    expect(translate?.text).toBe(
      giant.trim().slice(0, EXTERNAL_SUBTITLE_AI_CUE_MAX_CHARS),
    );
    expect(translate?.text).toHaveLength(EXTERNAL_SUBTITLE_AI_CUE_MAX_CHARS);
    expect(
      container!.querySelector('.riff-external-subtitle__en')?.textContent,
    ).toBe(giant);
  });
});
