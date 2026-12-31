/** React binding for the shared Kitten TTS model controller (mobile). */
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import type { KittenTtsModelSnapshot } from '@riff/lib/kitten-tts/core';

import { getKittenTtsModelController } from '@/platform/kitten-tts-model';

export type KittenTtsModelControllerView = KittenTtsModelSnapshot & {
  ready: boolean;
  download: () => void;
  remove: () => void;
};

export function useKittenTtsModel(): KittenTtsModelControllerView {
  const controller = getKittenTtsModelController();
  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );

  useEffect(() => {
    void controller.probe();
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

  return { ...snapshot, ready: snapshot.status === 'ready', download, remove };
}
