// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';

import { useSettingsTabs } from '@/features/settings/hooks/useSettingsTabs';
import type { SettingsTab } from '@/features/settings/tabs';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe('where Settings opens', () => {
  it('goes to the asked tab, then stays where the learner moves', async () => {
    let latest: ReturnType<typeof useSettingsTabs>;
    function Probe({ open, at }: { open: boolean; at?: SettingsTab }) {
      latest = useSettingsTabs(open, at);
      return null;
    }
    const root = createRoot(document.createElement('div'));
    const render = (open: boolean, at?: SettingsTab) =>
      act(async () => root.render(createElement(Probe, { open, at })));

    await render(false);
    expect(latest!.tab).toBe('general');
    await render(true, 'speaking');
    expect(latest!.tab).toBe('speaking');
    expect(latest!.visitedTabs.has('speaking')).toBe(true);
    await act(async () => latest.selectTab('ai'));
    await render(true, 'speaking');
    expect(latest!.tab).toBe('ai');
    await act(async () => root.unmount());
  });
});
