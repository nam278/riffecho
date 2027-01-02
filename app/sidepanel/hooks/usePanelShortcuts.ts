/**
 * Keyboard shortcuts while the side panel has focus (P2-6): Space plays or
 * stops the Luyện sample, S stops, A/D move to the previous/next sentence,
 * Q/R step the playback rate, Escape closes an open lookup/explanation card
 * or chat. Typing in any field or a dialog/modal keeps its keys; modifiers
 * are never intercepted. Extension-only (a desktop keyboard surface).
 */
import { useEffect } from 'react';

import { PLAYBACK_RATES, nearestPlaybackRate } from '@/lib/playback-rate';

import type { PanelController } from '../use-panel-controller';

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    tag === 'BUTTON' ||
    tag === 'A' ||
    tag === 'SUMMARY' ||
    target.isContentEditable ||
    target.getAttribute('role') === 'button'
  );
}

export function usePanelShortcuts(panel: PanelController): void {
  const {
    btw,
    closeSentenceExplain,
    controlsDisabled,
    handleNext,
    handlePlay,
    handlePrevious,
    lookup,
    modeCapabilities,
    recorder,
    session,
    settingsOpen,
    journeyOpen,
    manualOpen,
    scriptureLibraryOpen,
    view,
  } = panel;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.isComposing ||
        isEditable(event.target)
      ) {
        return;
      }
      if (event.key === 'Escape') {
        if (lookup.cards.length > 0 || panel.sentenceExplain !== null) {
          lookup.closeAll();
          closeSentenceExplain();
          event.preventDefault();
        } else if (btw.open) {
          btw.setOpen(false);
          event.preventDefault();
        }
        return;
      }
      if (
        !modeCapabilities.drill ||
        controlsDisabled ||
        settingsOpen ||
        journeyOpen ||
        manualOpen ||
        scriptureLibraryOpen ||
        document.querySelector('[role="dialog"]') !== null
      ) {
        return;
      }
      if (event.repeat && event.key !== 'q' && event.key !== 'Q' && event.key !== 'r' && event.key !== 'R') {
        return;
      }
      const key = event.key.toLowerCase();
      const playing =
        view.loopPhase === 'playing' || view.loopPhase === 'gap';
      if (key === ' ') {
        event.preventDefault();
        if (recorder.active) return;
        if (playing) void session.stopRiff();
        else handlePlay();
      } else if (key === 's') {
        event.preventDefault();
        void session.stopRiff();
      } else if (key === 'a') {
        event.preventDefault();
        if (!recorder.active) handlePrevious();
      } else if (key === 'd') {
        event.preventDefault();
        if (!recorder.active) handleNext();
      } else if (key === 'q' || key === 'r') {
        event.preventDefault();
        const current = nearestPlaybackRate(view.rate);
        const index = PLAYBACK_RATES.indexOf(current);
        const step = key === 'q' ? -1 : 1;
        const next = PLAYBACK_RATES[index + step];
        if (next !== undefined) session.setRate(next);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [
    btw,
    closeSentenceExplain,
    controlsDisabled,
    handleNext,
    handlePlay,
    handlePrevious,
    journeyOpen,
    lookup,
    manualOpen,
    modeCapabilities.drill,
    panel.sentenceExplain,
    recorder.active,
    scriptureLibraryOpen,
    session,
    settingsOpen,
    view.loopPhase,
    view.rate,
  ]);
}
