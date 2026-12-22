// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';

import {
  isLeftEdge,
  lockSwipe,
  ownsDrag,
  releaseVelocity,
  shouldCommit,
} from '@/app/swipe';
import {
  neighbourTab,
  planSwipe,
  previousTab,
  visitTab,
} from '@/app/tab-history';
import type { TabId } from '@/state/routes';

describe('swipe geometry', () => {
  it('decides the direction once the finger has moved, and only clearly sideways', () => {
    expect(lockSwipe(5, 5)).toBe('wait');
    expect(lockSwipe(20, 5)).toBe('swipe');
    expect(lockSwipe(-20, 5)).toBe('swipe');
    expect(lockSwipe(14, 12)).toBe('ignore');
    expect(lockSwipe(2, 30)).toBe('ignore');
  });

  it('commits past a quarter of the width or with a flick, never against one', () => {
    expect(shouldCommit({ distance: 110, width: 400, velocity: 0 })).toBe(
      true,
    );
    expect(shouldCommit({ distance: -110, width: 400, velocity: 0 })).toBe(
      true,
    );
    expect(shouldCommit({ distance: 80, width: 400, velocity: 0.1 })).toBe(
      false,
    );
    expect(shouldCommit({ distance: -50, width: 400, velocity: -0.9 })).toBe(
      true,
    );
    expect(shouldCommit({ distance: 200, width: 400, velocity: -0.9 })).toBe(
      false,
    );
    expect(shouldCommit({ distance: 12, width: 400, velocity: 2 })).toBe(
      false,
    );
  });

  it('reads release velocity over the end of the movement', () => {
    expect(
      releaseVelocity([
        { time: 0, position: 100 },
        { time: 200, position: 120 },
      ]),
    ).toBe(0);
    expect(
      releaseVelocity([
        { time: 100, position: 100 },
        { time: 130, position: 130 },
        { time: 150, position: 178 },
      ]),
    ).toBeCloseTo(78 / 50);
  });

  it('reads the left edge as back on iOS and Android, for right-edge next and left-edge back', () => {
    expect(isLeftEdge(10, 'ios')).toBe(true);
    expect(isLeftEdge(10, 'android')).toBe(true);
    expect(isLeftEdge(40, 'ios')).toBe(false);
    expect(isLeftEdge(40, 'android')).toBe(false);
    expect(isLeftEdge(10, 'web')).toBe(false);
    // Right edge has no special start block: dragging it left opens the next tab if there is one.
    expect(
      planSwipe({
        direction: 'left',
        hasLayers: false,
        fromBackEdge: false,
        tabs: ['home', 'reader', 'settings'],
        active: 'home',
        trail: [],
      }),
    ).toEqual({ tab: 'reader' });
    expect(
      planSwipe({
        direction: 'left',
        hasLayers: false,
        fromBackEdge: false,
        tabs: ['home', 'reader', 'settings'],
        active: 'settings',
        trail: [],
      }),
    ).toBe('resist');
  });

  it('leaves the finger to controls that drag sideways themselves', () => {
    document.body.innerHTML = `
      <div id="surface">
        <p id="text">a</p>
        <div data-own-drag><span id="fullscreen">t</span></div>
        <div role="dialog"><p id="sheet">s</p></div>
        <div role="slider"><span id="chart">c</span></div>
        <input id="range" type="range" />
        <input id="field" />
        <div id="scroller" style="overflow-x: auto"><span id="scrolled">s</span></div>
        <video id="video" controls></video>
      </div>`;
    const byId = (id: string) => document.getElementById(id) as HTMLElement;
    const surface = byId('surface');
    Object.defineProperty(byId('scroller'), 'scrollWidth', { value: 500 });
    Object.defineProperty(byId('scroller'), 'clientWidth', { value: 300 });

    expect(ownsDrag(byId('text'), surface)).toBe(false);
    for (const id of [
      'fullscreen',
      'sheet',
      'chart',
      'range',
      'scrolled',
      'video',
    ]) {
      expect(ownsDrag(byId(id), surface), id).toBe(true);
    }
    expect(ownsDrag(byId('field'), surface)).toBe(true);
    byId('field').focus();
    expect(ownsDrag(byId('field'), surface)).toBe(true);
  });
});

describe('tab history', () => {
  const all: readonly TabId[] = ['home', 'journey', 'reader', 'settings'];

  it('walks the visited tabs, most recent first, each once', () => {
    let trail = visitTab([], 'home', 'settings', all);
    trail = visitTab(trail, 'settings', 'reader', all);
    trail = visitTab(trail, 'reader', 'journey', all);
    trail = visitTab(trail, 'journey', 'settings', all);
    expect(trail).toEqual(['home', 'reader', 'journey']);
    expect(previousTab(trail, all)).toEqual({
      tab: 'journey',
      trail: ['home', 'reader'],
    });
    expect(previousTab(['reader'], all)).toEqual({
      tab: 'reader',
      trail: [],
    });
    expect(previousTab([], all)).toBeNull();
  });

  it('skips a tab that is no longer visible', () => {
    expect(previousTab(['home', 'journey'], ['home', 'reader'])).toEqual({
      tab: 'home',
      trail: [],
    });
    expect(previousTab(['journey'], ['home', 'reader'])).toBeNull();
  });

  it('never leads back to the open tab after the one before it hid', () => {
    const trail = visitTab([], 'reader', 'journey', all);
    expect(visitTab(trail, 'journey', 'reader', ['reader'])).toEqual([]);
  });

  it('plans what a drag does', () => {
    const plan = (
      change: Partial<Parameters<typeof planSwipe>[0]>,
    ) =>
      planSwipe({
        direction: 'right',
        hasLayers: false,
        fromBackEdge: false,
        tabs: ['home', 'reader', 'settings'],
        active: 'reader',
        trail: ['settings'],
        ...change,
      });
    expect(plan({})).toEqual({ tab: 'home' });
    expect(plan({ direction: 'left' })).toEqual({ tab: 'settings' });
    expect(plan({ active: 'home' })).toBe('resist');
    expect(plan({ active: 'settings', direction: 'left' })).toBe('resist');
    // From the edge: the tab the user came from, else the neighbour.
    expect(plan({ fromBackEdge: true })).toBe('back');
    expect(plan({ fromBackEdge: true, trail: [] })).toEqual({ tab: 'home' });
    // A pushed screen: right goes back, left does nothing.
    expect(plan({ hasLayers: true })).toBe('back');
    expect(plan({ hasLayers: true, direction: 'left' })).toBeNull();
  });

  it('has no neighbour past the first and last visible tab', () => {
    expect(neighbourTab(['home', 'reader'], 'home', 1)).toBe('reader');
    expect(neighbourTab(['home', 'reader'], 'reader', -1)).toBe('home');
    expect(neighbourTab(['home', 'reader'], 'home', -1)).toBeNull();
    expect(neighbourTab(['home', 'reader'], 'reader', 1)).toBeNull();
    expect(neighbourTab([], 'home', 1)).toBeNull();
  });
});
