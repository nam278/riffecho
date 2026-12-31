// @vitest-environment happy-dom
/**
 * The layout promises a DOM test can hold: no scrollbar nobody asked for in the
 * popup and the panel, where a system shows them all the time. happy-dom lays
 * nothing out, so each case names the one rule that keeps the bar away.
 */
import { readFileSync } from 'node:fs';

import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PreferenceToggle } from '@/components/PreferenceToggle';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import App from '@/app/popup/App';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@/app/popup/use-popup-controller', () => ({
  usePopupController: () => ({
    sections: { btw: { enabled: false }, lookup: { enabled: false } },
    tabs: { tab: 'general', visitedTabs: new Set(), selectTab: () => {} },
    inPageGate: { enabled: true, hint: null },
    surfaceError: null,
    showLookupInput: false,
    lookup: { cards: [] },
    popupBtw: { open: false, conversation: null },
    aiConfig: { providerLabel: 'Google Gemini' },
    scriptureLibraryOpen: false,
  }),
}));
vi.mock('@/features/settings/components/SettingsContent', () => ({
  SettingsContent: () => null,
}));
vi.mock('@/features/lookup/components/LookupStack', () => ({
  LookupStack: () => null,
}));
vi.mock('@/features/ai/components/BtwDialog', () => ({
  BtwDialog: () => null,
}));
vi.mock('@/features/dictation-game/components/ScriptureLibrary', () => ({
  ScriptureLibrary: () => null,
}));
vi.mock('@/components/ui/sonner', () => ({ Toaster: () => null }));

let root: Root | null = null;

async function render(element: ReactElement) {
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root?.render(element));
}

afterEach(async () => {
  await act(async () => root?.unmount());
  document.body.innerHTML = '';
});

describe('layout with scrollbars always shown', () => {
  it('keeps the popup title and both surface buttons on one row', async () => {
    await render(createElement(App));
    const row = document.querySelector('header h1')!.parentElement!;

    expect(row.querySelectorAll('button')).toHaveLength(2);
    expect(row.textContent).toContain('Mở side panel');
    expect(row.textContent).toContain('Hiện trên trang');
    expect(row.classList.contains('flex-wrap')).toBe(false);
  });

  it('draws no underline box below a boxed tab, which would scroll its row', async () => {
    await render(
      createElement(
        Tabs,
        { value: 'a' },
        createElement(
          TabsList,
          null,
          createElement(TabsTrigger, { value: 'a' }, 'A'),
        ),
      ),
    );

    expect(document.querySelector('[role="tab"]')!.classList).toContain(
      'group-data-[variant=default]/tabs-list:after:hidden',
    );
  });

  it('ends the switch hit area at the row edge it sits on', async () => {
    await render(
      createElement(PreferenceToggle, {
        checked: false,
        label: 'Bật tra từ',
        onChange: () => {},
      }),
    );

    expect(document.querySelector('[role="switch"]')!.classList).toContain(
      'after:right-0',
    );
  });

  it('clips a progress bar both ways, not sideways only', async () => {
    await render(createElement(Progress, { value: 50 }));
    const track = document.querySelector('[data-slot="progress-track"]')!;

    expect(track.classList).toContain('overflow-hidden');
    expect(track.classList).not.toContain('overflow-x-hidden');
  });

  it('styles every scrollbar of the app in one place', () => {
    const css = readFileSync('app/sidepanel/style.css', 'utf8');

    expect(css.match(/scrollbar-width: thin/g)).toHaveLength(1);
    expect(css).toMatch(/scrollbar-color:[^;]*currentColor/);
  });

  it('restates the body font unlayered so the extension-page default cannot win', () => {
    const css = readFileSync('app/sidepanel/style.css', 'utf8');

    // Chrome injects an unlayered body { font-family; font-size: 75% } into
    // extension pages, which beats a body rule inside @layer base.
    expect(css).toMatch(
      /^body \{\r?\n  font-family: var\(--font-sans\);\r?\n  font-size: 1rem;\r?\n\}$/m,
    );
  });
});
