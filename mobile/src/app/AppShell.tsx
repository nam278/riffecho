/**
 * App shell (mobile spec §6.1/§6.10): Học / Hành trình / Trình duyệt
 * dịch / Cài đặt bottom tabs with a minimal route stack. Launch
 * lands on Home; recents + resume come from the library controller
 * over IndexedDB.
 */
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';


import {
  PRACTICE_MODE_CAPABILITIES,
  type PracticeMode,
} from '@riff/lib/modes';
import type { RiffStorage } from '@riff/lib/storage';

import { installAppBack } from '@/app/back';
import { MobileTabBar } from '@/app/MobileTabBar';
import { isLeftEdge } from '@/app/swipe';
import { previousTab, planSwipe, visitTab } from '@/app/tab-history';
import { useSwipe } from '@/app/use-swipe';
import { mobileStorageArea } from '@/platform/storage';
import { platformName } from '@/platform/app-lifecycle';
import { forgetChannels } from '@/state/channel-ids';
import { createBrowseMemory } from '@/state/browse';
import { savePracticeMode } from '@/state/library';
import { createAutoNextSession, rememberView } from '@/state/next-video';
import type { PlaylistReload } from '@/state/playlist-resume';
import { useDictationGame } from '@/state/use-dictation-game';
import { ArticleScreen } from '@/screens/Article';
import { HomeScreen } from '@/screens/Home';
import { JourneyScreen } from '@/screens/Journey';
import { LibraryScreen } from '@/screens/Library';
import { PlayerScreen, type NoticeSlot } from '@/screens/Player';
import { PlaylistNoticeBar } from '@/screens/PlaylistNotice';
import { ReaderHomeScreen } from '@/screens/ReaderHome';
import { SettingsScreen } from '@/screens/Settings';
import {
  parentRoute,
  routeForTab,
  tabForRoute,
  visibleTabs,
  type Route,
  type TabId,
} from '@/state/routes';
import { useAppearance } from '@/state/use-appearance';

/**
 * Focus starts on where the learner works through sentences one at a time.
 * Xem and Mẫu câu are lists to read, so they keep the bars.
 */
function focusByDefault(mode: PracticeMode): boolean {
  const { drill, dictation } = PRACTICE_MODE_CAPABILITIES[mode];
  return drill || dictation;
}

/** The playlist line of the Player, which places it (mobile spec §6.2). */
function playlistNoticeFor(
  route: Extract<Route, { name: 'player' }>,
  setRoute: Dispatch<SetStateAction<Route>>,
): ((slot: NoticeSlot) => ReactNode) | undefined {
  const { playlistNotice: kind, source, videoId } = route;
  if (!kind || source?.kind !== 'playlist') return undefined;
  const change = (found: PlaylistReload) =>
    setRoute((current) => {
      if (current.name !== 'player') return current;
      const now = current.source;
      return {
        ...current,
        playlistNotice: found.notice ?? undefined,
        // **Tự chuyển video** goes down the list from here.
        ...(found.notice === null && now?.kind === 'playlist'
          ? {
              source: {
                ...now,
                title: found.title ?? now.title,
                row: found.row ?? now.row,
              },
            }
          : {}),
      };
    });
  return (slot) => (
    <PlaylistNoticeBar
      {...slot}
      kind={kind}
      onChange={change}
      playlistId={source.playlistId}
      videoId={videoId}
    />
  );
}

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

  // Home's search results and channel view outlive the Home screen, so the
  // Player returns to them; memory only, never stored (mobile spec §6.2).
  const [homeBrowse, setHomeBrowse] = useState(createBrowseMemory);

  // **Tự chuyển video** (§6.3): what was played and the lists it goes down,
  // for this app run only.
  const [autoNext, setAutoNext] = useState(createAutoNextSession);

  // Player focus mode (layout review): while in a video, Focus hides the
  // screen's chrome — header, mode tabs and this bottom nav (owner
  // 2027-01-02). Default on in Luyện and Nghe chép (`focusByDefault`);
  // leaving the Player always restores the nav.
  const [playerFocus, setPlayerFocus] = useState(false);
  // Reader article focus hides the header and bottom tabs on request;
  // entering an article keeps them visible by default (owner 2027-01-02).
  const [articleFocus, setArticleFocus] = useState(false);
  // While Focus is on, chrome starts hidden and an edge tap reveals it
  // again (owner 2027-01-02). One transient flag covers both screens;
  // leaving the route, toggling Focus, changing mode or video resets it.
  const [focusRevealed, setFocusRevealed] = useState(false);
  const revealFocus = () => setFocusRevealed(true);
  useEffect(() => {
    if (route.name !== 'player') {
      setPlayerFocus(false);
    }
    if (route.name !== 'article') {
      setArticleFocus(false);
    }
    setFocusRevealed(false);
  }, [route.name]);

  const tabs = useMemo(
    () => visibleTabs(dictationGame ?? false),
    [dictationGame],
  );
  const activeTab = tabForRoute(route);
  // Tabs the user came from, for swipe-back from the left edge (reference
  // tab history); hidden tabs drop out through visitTab/previousTab.
  const trail = useRef<readonly TabId[]>([]);
  const shownTab = useRef<TabId>(activeTab);
  useEffect(() => {
    const from = shownTab.current;
    shownTab.current = activeTab;
    if (from !== activeTab) {
      trail.current = visitTab(trail.current, from, activeTab, tabs);
    }
  }, [activeTab, tabs]);
  // If the game is off (e.g. toggled in a future Settings), never strand the
  // user on the hidden Journey route.
  const showJourney = route.name === 'journey' && dictationGame === true;

  const selectTab = (tab: TabId) => {
    setRoute(routeForTab(tab));
  };

  // Swipe right on a pushed screen (Player, Library, Article) goes back to
  // its parent; on a root tab from the iOS left edge it returns to the
  // previous tab visited. Android back and the VMS back stack share this
  // route/tab fallback once no layer (sheet, fullscreen, article history)
  // takes the press; false at the start of history lets Android exit.
  const goToPreviousTab = (): boolean => {
    const step = previousTab(trail.current, tabs);
    if (step === null) return false;
    trail.current = step.trail;
    shownTab.current = step.tab;
    setRoute(routeForTab(step.tab));
    return true;
  };

  const goBack = (): boolean => {
    const parent = parentRoute(route);
    if (parent !== null) {
      setRoute(parent);
      // Back into a video, as it was entered.
      if (parent.name === 'player') {
        setPlayerFocus(focusByDefault(parent.mode));
        setFocusRevealed(false);
      }
      return true;
    }
    return goToPreviousTab();
  };
  const backFallbackRef = useRef(goBack);
  backFallbackRef.current = goBack;
  useEffect(() => installAppBack(() => backFallbackRef.current()), []);

  // Middle-of-screen horizontal drag switches to the neighbouring tab or
  // goes back (reference useSwipe): the screen follows the finger and
  // slides in/out as the route changes. Sheets/dialogs, inputs,
  // horizontal scrollers, sliders and fullscreen video keep their drags.
  const surfaceRef = useRef<HTMLDivElement>(null);
  useSwipe(surfaceRef, (direction, startX) => {
    const plan = planSwipe({
      direction,
      hasLayers: parentRoute(route) !== null,
      fromBackEdge: isLeftEdge(startX, platformName()),
      tabs,
      active: activeTab,
      trail: trail.current,
    });
    if (plan === 'back') {
      return {
        run: () => {
          goBack();
        },
      };
    }
    if (plan === null || plan === 'resist') return plan;
    return { run: () => setRoute(routeForTab(plan.tab)) };
  });

  // Focus hides both screens' chrome until an edge tap reveals it
  // (`focusRevealed`); the bottom tab pill belongs to that hidden chrome
  // and, for Article, its clearance leaves room for the native frame.
  // Articles keep the tabs by default (owner 2027-01-02).
  const playerChromeHidden = route.name === 'player' && playerFocus && !focusRevealed;
  const articleChromeHidden =
    route.name === 'article' && articleFocus && !focusRevealed;
  const hideTabBar = playerChromeHidden || articleChromeHidden;

  return (
    <div
      className="relative flex h-full min-h-0 flex-col overflow-hidden text-foreground"
      data-app-shell=""
      data-skin-surface=""
      data-tab-bar={hideTabBar ? undefined : ''}
    >
      <div
        className="relative flex min-h-0 flex-1 touch-pan-y flex-col"
        ref={surfaceRef}
      >
        {route.name === 'player' ? (
          <PlayerScreen
            autoNext={autoNext}
            focus={playerFocus}
            focusRevealed={focusRevealed}
            game={game}
            mode={route.mode}
            // Auto-next names no mode and only moves a watched video; the
            // bar under the video keeps the mode it was tapped in.
            onAdvance={(videoId, source, mode) => {
              setFocusRevealed(false);
              setRoute((current) =>
                current.name === 'player' &&
                (mode !== undefined || current.mode === 'watch')
                  ? {
                      name: 'player',
                      videoId,
                      mode: mode ?? 'watch',
                      source,
                    }
                  : current,
              );
            }}
            onBack={() => setRoute({ name: 'home' })}
            onFocusChange={(next) => {
              setPlayerFocus(next);
              setFocusRevealed(false);
            }}
            onModeChange={(mode) => {
              setRoute({ ...route, mode });
              setPlayerFocus(focusByDefault(mode));
              setFocusRevealed(false);
              void savePracticeMode(storage, mode).catch(() => undefined);
            }}
            onRevealFocus={revealFocus}
            notice={playlistNoticeFor(route, setRoute)}
            onOpenSettings={() =>
              setRoute({
                name: 'settings',
                openAtLesson: true,
                returnTo: route,
              })
            }
            source={route.source}
            storage={storage}
            videoId={route.videoId}
          />
        ) : route.name === 'library' ? (
          <LibraryScreen
            cardsOf={route.cardsOf}
            onBack={() => setRoute(parentRoute(route) ?? { name: 'settings' })}
            onBackToPractice={() => setRoute({ name: 'home' })}
            storage={storage}
          />
        ) : showJourney ? (
          <JourneyScreen
            focusCards={route.name === 'journey' && route.focusCards}
            onOpenCards={(volume) =>
              setRoute({ name: 'library', from: 'journey', cardsOf: volume })
            }
            onOpenLibrary={() =>
              setRoute({ name: 'library', from: 'journey' })
            }
            onPrestige={game.prestige}
            onResetGame={game.resetGame}
            play={game.play}
            profile={game.profile}
          />
        ) : route.name === 'settings' ? (
          <SettingsScreen
            onBack={route.returnTo === undefined ? undefined : goBack}
            openAtLesson={route.openAtLesson}
            onAppearanceChange={(theme, skin) => {
              appearance.setTheme(theme);
              appearance.setSkin(skin);
            }}
            onDataCleared={() => {
              // The game still holds the wiped journey and counted set.
              void game.resetGame();
              setHomeBrowse(createBrowseMemory());
              setAutoNext(createAutoNextSession());
              forgetChannels();
              setRoute({ name: 'home' });
            }}
            onGameChange={setDictationGame}
            onOpenLibrary={() =>
              setRoute({
                name: 'library',
                from: 'settings',
                returnTo: route.returnTo,
              })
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
            focus={articleFocus}
            focusRevealed={focusRevealed}
            historyArea={mobileStorageArea}
            onBack={() => setRoute({ name: 'reader' })}
            onFocusChange={(next) => {
              setArticleFocus(next);
              setFocusRevealed(false);
            }}
            onRevealFocus={revealFocus}
            storage={storage}
            url={route.url}
          />
        ) : (
          <HomeScreen
            memory={homeBrowse}
            queue={autoNext.queue}
            onOpenPlayer={(videoId, mode, source, playlistNotice) => {
              rememberView(autoNext, homeBrowse.browse.view);
              setRoute({
                name: 'player',
                videoId,
                mode,
                source,
                playlistNotice,
              });
              setPlayerFocus(focusByDefault(mode));
              setFocusRevealed(false);
            }}
            storage={storage}
          />
        )}
      </div>

      {/* Floating tab row in flow (mobile spec §6.1, owner 2026-12-22):
          transparent bar with a sliding highlight, no bar background or
          blur; keeps ≥44pt targets and keeps content from scrolling
          underneath. No env(safe-area-inset-bottom) here: body already
          pads it in styles.css. */}
      {hideTabBar ? null : (
        <MobileTabBar
          activeTab={activeTab}
          onTabChange={selectTab}
          tabs={tabs}
        />
      )}
    </div>
  );
}
