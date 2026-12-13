/**
 * App shell (mobile spec §6.1/§6.10): Học / Hành trình / Trình duyệt
 * dịch / Cài đặt bottom tabs with a minimal route stack. Launch
 * lands on Home; recents + resume come from the library controller
 * over IndexedDB.
 */
import { useEffect, useState } from 'react';

import { House, Map, Newspaper, Settings as SettingsIcon } from 'lucide-react';

import type { RiffStorage } from '@riff/lib/storage';

import { mobileStorageArea } from '@/platform/storage';
import { savePracticeMode } from '@/state/library';
import { useDictationGame } from '@/state/use-dictation-game';
import { ArticleScreen } from '@/screens/Article';
import { HomeScreen } from '@/screens/Home';
import { JourneyScreen } from '@/screens/Journey';
import { LibraryScreen } from '@/screens/Library';
import { PlayerScreen } from '@/screens/Player';
import { ReaderHomeScreen } from '@/screens/ReaderHome';
import { SettingsScreen } from '@/screens/Settings';
import { tabForRoute, visibleTabs, type Route, type TabId } from '@/state/routes';
import { useAppearance } from '@/state/use-appearance';

const TAB_LABELS: Record<TabId, string> = {
  home: 'Học',
  journey: 'Hành trình',
  reader: 'Trình duyệt',
  settings: 'Cài đặt',
};

const TAB_ICONS: Record<TabId, typeof House> = {
  home: House,
  journey: Map,
  reader: Newspaper,
  settings: SettingsIcon,
};

export function AppShell({ storage }: { storage: RiffStorage }) {
  const [route, setRoute] = useState<Route>({ name: 'home' });
  const appearance = useAppearance(storage, route.name);
  // Null until the stored flag loads — Journey stays hidden meanwhile so
  // opted-out users never see it flash.
  const [dictationGame, setDictationGame] = useState<boolean | null>(null);

  // Load the game flag on mount and reload it whenever we land back on a
  // tab so the Journey tab follows the stored setting after a Player
  // round-trip.
  useEffect(() => {
    let cancelled = false;
    void storage
      .getIndex()
      .then((index) => {
        if (!cancelled) setDictationGame(index.settings.dictationGame);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [route.name, storage]);

  // Tây Du Ký game (#174): app-session scoped like the extension's panel
  // session (spec §7.5) — the counted set lives here so leaving and
  // re-entering a video in the same app run cannot re-count a sentence.
  // Loaded only while the stored flag is on; off keeps the profile.
  const game = useDictationGame(storage, dictationGame ?? false);

  // Player focus mode (layout review): while in a video, the Focus button
  // can hide this bottom nav (the Player hides the mode tabs itself).
  // Default on in the practice modes, off in Xem; leaving the Player
  // always restores the nav.
  const [playerFocus, setPlayerFocus] = useState(false);
  useEffect(() => {
    if (route.name !== 'player') {
      setPlayerFocus(false);
    }
  }, [route.name]);

  const tabs = visibleTabs(dictationGame ?? false);
  const activeTab = tabForRoute(route);
  // If the game is off (e.g. toggled in a future Settings), never strand the
  // user on the hidden Journey route.
  const showJourney = route.name === 'journey' && dictationGame === true;

  const selectTab = (tab: TabId) => {
    if (tab === 'home') setRoute({ name: 'home' });
    else if (tab === 'journey') setRoute({ name: 'journey' });
    else if (tab === 'reader') setRoute({ name: 'reader' });
    else setRoute({ name: 'settings' });
  };

  // The article host's native WebView owns the frame while shown:
  // the tab pill hides so the container (and the native frame
  // measured from it) gets the full height (#218).
  const hideTabBar =
    (route.name === 'player' && playerFocus) || route.name === 'article';

  return (
    <div
      className="flex h-full min-h-0 flex-col text-foreground"
      data-skin-surface=""
    >
      {route.name === 'player' ? (
        <PlayerScreen
          focus={playerFocus}
          game={game}
          mode={route.mode}
          onBack={() => setRoute({ name: 'home' })}
          onFocusChange={setPlayerFocus}
          onModeChange={(mode) => {
            setRoute({ name: 'player', videoId: route.videoId, mode });
            setPlayerFocus(mode !== 'watch');
            void savePracticeMode(storage, mode).catch(() => undefined);
          }}
          storage={storage}
          videoId={route.videoId}
        />
      ) : route.name === 'library' ? (
        <LibraryScreen
          onBack={() =>
            setRoute(
              route.from === 'journey'
                ? { name: 'journey' }
                : { name: 'settings' },
            )
          }
          onBackToPractice={() => setRoute({ name: 'home' })}
          storage={storage}
        />
      ) : showJourney ? (
        <JourneyScreen
          onOpenLibrary={() => setRoute({ name: 'library', from: 'journey' })}
          onPrestige={game.prestige}
          onResetGame={game.resetGame}
          profile={game.profile}
        />
      ) : route.name === 'settings' ? (
        <SettingsScreen
          onAppearanceChange={(theme, skin) => {
            appearance.setTheme(theme);
            appearance.setSkin(skin);
          }}
          onDataCleared={() => setRoute({ name: 'home' })}
          onGameChange={setDictationGame}
          onOpenLibrary={() =>
            setRoute({ name: 'library', from: 'settings' })
          }
          onResetGame={game.resetGame}
          storage={storage}
        />
      ) : route.name === 'reader' ? (
        <ReaderHomeScreen
          historyArea={mobileStorageArea}
          onOpenArticle={(url) => setRoute({ name: 'article', url })}
        />
      ) : route.name === 'article' ? (
        <ArticleScreen
          historyArea={mobileStorageArea}
          onBack={() => setRoute({ name: 'reader' })}
          storage={storage}
          url={route.url}
        />
      ) : (
        <HomeScreen
          onOpenPlayer={(videoId, mode) => {
            setRoute({ name: 'player', videoId, mode });
            setPlayerFocus(mode !== 'watch');
          }}
          storage={storage}
        />
      )}

      {/* Floating iOS-native-style tab pill (owner-directed): icon over
          label, the active tab sits on its own rounded highlight. It stays
          in flow (nothing scrolls under it) and keeps ≥44pt targets. No
          env(safe-area-inset-bottom) here: body already pads it in
          styles.css, adding it again lifted the pill ~34pt too high. */}
      {hideTabBar ? null : (
        <div className="shrink-0 px-3 pt-2 pb-2">
          <nav
            aria-label="Điều hướng chính"
            className="comic-shadow-sm flex items-center gap-1 rounded-full border-2 border-foreground bg-card p-1.5"
          >
            {tabs.map((tab) => {
              const Icon = TAB_ICONS[tab];
              const active = activeTab === tab;
              return (
                <button
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-2 py-1 ${
                    active
                      ? 'bg-secondary text-secondary-foreground'
                      : 'text-muted-foreground'
                  }`}
                  key={tab}
                  onClick={() => selectTab(tab)}
                  type="button"
                >
                  <Icon
                    aria-hidden="true"
                    className={`size-[22px] ${active ? 'fill-current' : ''}`}
                  />
                  <span className="text-center text-[10px] leading-tight font-black">
                    {TAB_LABELS[tab]}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      )}
    </div>
  );
}
