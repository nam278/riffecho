// @vitest-environment happy-dom
/** The side-panel header (ticket I1): one brand row, one full-width tab row. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/features/session/components/SavedVideosDialog', () => ({
  SavedVideosDialog: () => null,
}));

import { PanelHeader } from '@/app/sidepanel/components/panel-header';
import type { PanelController } from '@/app/sidepanel/use-panel-controller';
import { captionTrackLabel } from '@/features/session/caption-track-label';
import type { PracticeMode } from '@/lib/modes';
import { PRACTICE_MODE_CAPABILITIES } from '@/lib/modes';

function header(mode: PracticeMode) {
  const panel = {
    captionLabel: 'Phụ đề tự động',
    handleModeChange: () => {},
    headerLoading: false,
    mode,
    modeCapabilities: PRACTICE_MODE_CAPABILITIES[mode],
    setSettingsOpen: () => {},
    showTranslationStatus: false,
    showVideoHeader: true,
    thumbnailUrl: null,
    translation: {},
    view: {
      video: { title: 'A weekend', channel: 'Everyday English', durationMs: 30_000 },
      durationMs: 30_000,
    },
  } as unknown as PanelController;
  const node = document.createElement('div');
  node.innerHTML = renderToStaticMarkup(createElement(PanelHeader, { panel }));
  return node;
}

describe('the panel header', () => {
  it.each(['watch', 'practice', 'dictation', 'phrases'] as const)(
    'names the %s mode only on its tab, with no badge or hint',
    (mode) => {
      const node = header(mode);
      const tabs = node.querySelector('[aria-label="Chế độ học"]')!;

      expect(tabs.textContent).toBe('XemLuyệnNghe chépMẫu câu');
      // Nothing else in the header repeats the mode or explains it.
      tabs.remove();
      expect(node.textContent).not.toMatch(
        /Đang xem|Luyện|Nghe chép|Mẫu câu|Phát liên tục|Nghe một câu/,
      );
    },
  );

  it('says where the captions come from in plain words, on the meta line', () => {
    const node = header('watch');

    expect(node.textContent).toContain('Everyday English · 0:30 · Phụ đề tự động');
    expect(node.textContent).not.toContain('ASR');
  });

  it('leaves the practice progress to the panel above the card', () => {
    expect(header('practice').querySelector('[role="progressbar"]')).toBeNull();
  });
});

describe('captionTrackLabel', () => {
  it.each([
    ['ready', 'asr', 'Phụ đề tự động'],
    ['ready', 'manual', 'Phụ đề gốc'],
    ['manual', 'asr', 'A/B thủ công'],
    ['loading', null, null],
  ] as const)('%s + %s', (status, track, label) => {
    expect(captionTrackLabel(status, track)).toBe(label);
  });
});
