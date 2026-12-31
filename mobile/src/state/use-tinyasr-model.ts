/**
 * React binding for the shared TinyASR model controller (mobile). `probe`
 * only reads IndexedDB; `download` starts only from an explicit tap.
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import type { TinyasrModelSnapshot } from '@riff/lib/tinyasr/core';

import { getTinyasrModelController } from '@/platform/tinyasr-model';

export type TinyasrModelControllerView = TinyasrModelSnapshot & {
  ready: boolean;
  download: () => void;
  remove: () => void;
};

export function useTinyasrModel(): TinyasrModelControllerView {
  const controller = getTinyasrModelController();
  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );

  useEffect(() => {
    void controller.probe();
    // The cache lives in IndexedDB, which another extension page/WebView
    // cannot update us about; re-read it when this surface becomes visible.
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void controller.probe();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [controller]);

  const download = useCallback(() => {
    void controller.download();
  }, [controller]);

  const remove = useCallback(() => {
    void controller.remove();
  }, [controller]);

  return {
    ...snapshot,
    ready: snapshot.status === 'ready',
    download,
    remove,
  };
}
