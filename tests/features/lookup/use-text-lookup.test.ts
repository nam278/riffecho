// @vitest-environment happy-dom
/**
 * Selection-hook wiring for the sentence explanation offer (#236
 * review C1): the hook must hand the router the raw selection text.
 * `normalizeLookupText` strips sentence-final punctuation (needed for
 * dictionary queries), and the shared detector requires it — routing
 * after normalization made every sentence selection fall back to a
 * lookup card.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useTextLookup } from '@/features/lookup/hooks/useTextLookup';
import type { LookupResult } from '@/lib/lookup';

const SENTENCE = 'Climate talks resume today in the capital.';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let latest: ReturnType<typeof useTextLookup> | null = null;
const roots: Root[] = [];
const lookup = vi.fn(async () => ({}) as LookupResult);

function Probe({
  onRootSelection,
}: {
  onRootSelection: (
    text: string,
    anchor: { left: number; top: number; right: number; bottom: number },
  ) => Promise<'explain' | 'lookup' | 'drop'>;
}) {
  latest = useTextLookup({
    enabled: true,
    selection: true,
    doubleClick: true,
    autoOpen: true,
    videoId: 'video-1',
    scope: 'panel',
    lookup,
    onRootSelection,
  });
  return null;
}

function renderProbe(
  onRootSelection: (
    text: string,
    anchor: { left: number; top: number; right: number; bottom: number },
  ) => Promise<'explain' | 'lookup' | 'drop'>,
): void {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => {
    root.render(createElement(Probe, { onRootSelection }));
  });
}

function selectTranscript(): HTMLElement {
  const transcript = document.createElement('p');
  transcript.setAttribute('data-lookup-scope', '');
  transcript.setAttribute('data-lookup-text', '');
  transcript.textContent = SENTENCE;
  document.body.appendChild(transcript);

  const range = {
    getClientRects: () => [{ left: 10, top: 10, right: 220, bottom: 24 }],
  };
  const selection = {
    isCollapsed: false,
    toString: () => SENTENCE,
    anchorNode: transcript,
    focusNode: transcript,
    getRangeAt: () => range,
  };
  vi.spyOn(window, 'getSelection').mockReturnValue(
    selection as unknown as Selection,
  );
  return transcript;
}

async function fireSentenceSelection(element: HTMLElement): Promise<void> {
  await act(async () => {
    element.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        clientX: 10,
        clientY: 10,
      }),
    );
    element.dispatchEvent(
      new MouseEvent('mouseup', {
        bubbles: true,
        button: 0,
        detail: 2,
        clientX: 10,
        clientY: 10,
      }),
    );
    await Promise.resolve();
  });
}

beforeEach(() => {
  latest = null;
  lookup.mockClear();
});

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('useTextLookup root-selection routing', () => {
  it('hands the router the raw sentence with its final punctuation', async () => {
    const onRootSelection = vi.fn(async () => 'explain' as const);
    renderProbe(onRootSelection);
    const transcript = selectTranscript();

    await fireSentenceSelection(transcript);

    expect(onRootSelection).toHaveBeenCalledTimes(1);
    expect(onRootSelection).toHaveBeenCalledWith(
      SENTENCE,
      expect.objectContaining({ left: 10, top: 10 }),
    );
    expect(lookup).not.toHaveBeenCalled();
    expect(latest?.cards).toHaveLength(0);
  });

  it('opens the lookup card for the router\'s "lookup" decision', async () => {
    const onRootSelection = vi.fn(async () => 'lookup' as const);
    renderProbe(onRootSelection);
    const transcript = selectTranscript();

    await fireSentenceSelection(transcript);

    expect(onRootSelection).toHaveBeenCalledWith(
      SENTENCE,
      expect.anything(),
    );
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it('ignores gestures inside the open explanation card', async () => {
    const onRootSelection = vi.fn(async () => 'explain' as const);
    renderProbe(onRootSelection);
    const card = document.createElement('div');
    card.setAttribute('data-sentence-explain', '');
    card.textContent = SENTENCE;
    document.body.appendChild(card);

    await fireSentenceSelection(card);

    expect(onRootSelection).not.toHaveBeenCalled();
    expect(lookup).not.toHaveBeenCalled();
  });
});
