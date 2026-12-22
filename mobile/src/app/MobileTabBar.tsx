import {
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

import {
  House,
  Map,
  Newspaper,
  Settings as SettingsIcon,
} from 'lucide-react';

import type { TabId } from '@/state/routes';

import { SlidingHighlight } from './SlidingHighlight';
import {
  DRAG_THRESHOLD_PX,
  dragOffset,
  isOutsideBar,
  tabIndexAt,
  tabStripBounds,
} from './tab-bar-drag';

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

/** From the nav's outer edge to its tabs: the 1px border and the padding. */
const BAR_PADDING_PX = 5;
/** A drag's own click comes within this; a later one is a tap. */
const CLICK_AFTER_DRAG_MS = 50;

type Press = { pointerId: number; x: number; y: number; dragging: boolean };
type Drag = { offset: number; index: number; outside: boolean };

type MobileTabBarProps = {
  tabs: readonly TabId[];
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
};

/**
 * Floating glass pill at the bottom over the scrolling content, ported
 * from the VMS mobile reference (owner-directed 2026-12-22): icon over
 * label and one highlight that slides to the open tab. It can be dragged
 * along the bar; the tab under it opens on release only. Touch targets
 * stay ≥44pt.
 */
export function MobileTabBar({
  tabs,
  activeTab,
  onTabChange,
}: MobileTabBarProps) {
  const press = useRef<Press | null>(null);
  const suppressClick = useRef(false);
  const suppressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  const activeIndex = tabs.findIndex((tab) => tab === activeTab);
  const highlighted = drag && !drag.outside ? drag.index : activeIndex;

  const readDrag = (event: ReactPointerEvent<HTMLElement>): Drag => {
    const bar = event.currentTarget.getBoundingClientRect();
    const strip = tabStripBounds(bar, tabs.length, BAR_PADDING_PX);
    return {
      offset: dragOffset(event.clientX, strip),
      index: tabIndexAt(event.clientX, strip),
      outside: isOutsideBar(event.clientY, bar),
    };
  };

  const endPress = () => {
    press.current = null;
    setDrag(null);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    suppressClick.current = false;
    if (!event.isPrimary || event.button !== 0 || tabs.length < 2) return;
    press.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      dragging: false,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const current = press.current;
    if (current?.pointerId !== event.pointerId) return;
    // Released where the bar could not see it.
    if (event.buttons === 0) {
      endPress();
      return;
    }
    if (!current.dragging) {
      const dx = Math.abs(event.clientX - current.x);
      if (dx < DRAG_THRESHOLD_PX || dx < Math.abs(event.clientY - current.y)) {
        return;
      }
      current.dragging = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    setDrag(readDrag(event));
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    const current = press.current;
    if (current?.pointerId !== event.pointerId) return;
    if (current.dragging) {
      // The click that follows a drag is not a tap on a tab.
      suppressClick.current = true;
      if (suppressTimer.current !== null) clearTimeout(suppressTimer.current);
      suppressTimer.current = setTimeout(() => {
        suppressClick.current = false;
        suppressTimer.current = null;
      }, CLICK_AFTER_DRAG_MS);
      const { index, outside } = readDrag(event);
      const target = tabs[index];
      if (!outside && target !== undefined && target !== activeTab) {
        onTabChange(target);
      }
    }
    endPress();
  };

  return (
    // Floating over content that runs to the bottom edge, clearing the
    // gap and home-indicator inset like VMS (body drops its bottom padding
    // for the shell; screens add `--tab-bar-clearance` at their end).
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 px-3 pb-[calc(var(--tab-bar-gap)+var(--safe-bottom))]">
      <nav
        aria-label="Điều hướng chính"
        className="glass-bar pointer-events-auto relative mx-auto flex h-[var(--tab-bar-height)] w-full max-w-md touch-none items-stretch rounded-full p-1 select-none"
        onClickCapture={(event) => {
          if (suppressClick.current) {
            suppressClick.current = false;
            event.stopPropagation();
          }
        }}
        onLostPointerCapture={(event) => {
          // A button losing its own implicit capture bubbles here too.
          if (event.target === event.currentTarget) endPress();
        }}
        onPointerCancel={endPress}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <SlidingHighlight
          className="glass-pill rounded-full"
          count={tabs.length}
          gap={0}
          index={highlighted}
          inset={BAR_PADDING_PX - 1}
          key={tabs.join()}
          offsetPx={drag && !drag.outside ? drag.offset : null}
        />
        {tabs.map((tab) => {
          const Icon = TAB_ICONS[tab];
          const active = tab === activeTab;
          const on = tabs[highlighted] === tab;
          return (
            <button
              aria-current={active ? 'page' : undefined}
              className={`glass-tab relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-0.5 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring${
                on ? '' : ' active:bg-foreground/8'
              }`}
              data-on={on || undefined}
              key={tab}
              onClick={() => onTabChange(tab)}
              type="button"
            >
              <Icon
                aria-hidden="true"
                className="size-[22px] shrink-0"
                strokeWidth={on ? 2.4 : 2}
              />
              <span className="max-w-full truncate text-center text-[11px] leading-tight font-medium">
                {TAB_LABELS[tab]}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
