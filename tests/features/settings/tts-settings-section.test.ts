// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({
  controller: {
    ttsEnabled: false,
    ttsVoice: 'Kore',
    ttsModel: 'gemini-3.8-flash-lite-tts',
    kittenVoice: 'Eleanor',
    setTtsEnabled: vi.fn(),
    chooseTtsVoice: vi.fn(),
    chooseTtsModel: vi.fn(),
    chooseKittenVoice: vi.fn(),
  },
}));

vi.mock('@/features/ai/hooks/useTtsSettings', () => ({
  useTtsSettings: () => fake.controller,
}));

import { TtsSettingsSection } from '@/features/settings/components/TtsSettingsSection';

let root: Root | null = null;
let container: HTMLElement | null = null;

async function renderSection(): Promise<HTMLElement> {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(TtsSettingsSection));
  });
  return container;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
    true;
  fake.controller.ttsEnabled = false;
});

afterEach(async () => {
  if (root !== null) {
    await act(async () => root?.unmount());
    root = null;
  }
  container?.remove();
  container = null;
});

describe('TtsSettingsSection (#232 mirror of Máy nghe)', () => {
  it('shows only the Ưu tiên AI toggle while pronunciation AI is off', async () => {
    const el = await renderSection();

    expect(el.textContent).toContain('Phát âm');
    expect(el.textContent).toContain('Ưu tiên AI');
    expect(el.querySelector('[aria-label="Model phát âm Google Gemini"]')).toBeNull();
    expect(el.querySelector('[aria-label="Giọng đọc Google Gemini"]')).toBeNull();
    expect(el.textContent).toContain('Kitten TTS 2 Nano');
    expect(el.querySelector('[aria-label="Giọng đọc Kitten"]')).not.toBeNull();
  });

  it('reveals the model and voice selects while Ưu tiên AI is on', async () => {
    fake.controller.ttsEnabled = true;
    const el = await renderSection();

    expect(el.querySelector('[aria-label="Model phát âm Google Gemini"]')).not.toBeNull();
    expect(el.querySelector('[aria-label="Giọng đọc Google Gemini"]')).not.toBeNull();
  });
});
