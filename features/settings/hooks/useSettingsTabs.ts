import { useCallback, useEffect, useState } from 'react';

import {
  DEFAULT_SETTINGS_TAB,
  isSettingsTab,
  type SettingsTab,
} from '../tabs';

export type SettingsTabsController = {
  tab: SettingsTab;
  visitedTabs: ReadonlySet<string>;
  selectTab: (value: string) => void;
};

/**
 * Tab state shared by the sidebar dialog and the toolbar popup. The AI tab
 * stays mounted after its first visit so an unsaved key or manually typed
 * model ID survives switching tabs while the surface is open. `openAt` is the
 * tab a surface was opened for.
 */
export function useSettingsTabs(
  active: boolean,
  openAt?: SettingsTab,
): SettingsTabsController {
  const [tab, setTab] = useState<SettingsTab>(DEFAULT_SETTINGS_TAB);
  const [visitedTabs, setVisitedTabs] = useState<ReadonlySet<string>>(
    () => new Set([DEFAULT_SETTINGS_TAB]),
  );

  const selectTab = useCallback((value: string) => {
    if (!isSettingsTab(value)) {
      return;
    }
    setTab(value);
    setVisitedTabs((previous) =>
      previous.has(value) ? previous : new Set(previous).add(value),
    );
  }, []);

  useEffect(() => {
    if (active && openAt !== undefined) selectTab(openAt);
  }, [active, openAt, selectTab]);

  // At the narrowest width the tab strip can scroll sideways. Keep the
  // active tab in view even when the surface is resized while open.
  useEffect(() => {
    if (!active) {
      return;
    }
    document
      .getElementById('settings-tabs')
      ?.querySelector<HTMLElement>('[data-active]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active, tab]);

  return { tab, visitedTabs, selectTab };
}
