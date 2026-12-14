/**
 * On-device English pack probe for the Nghe & Nói tab (v1.33, ticket #131).
 *
 * Settings must not depend on the drill controller: that controller reports
 * `availability: null` while Gemini is preferred, and the learner still needs
 * to see/download the pack before switching back. This hook probes
 * `SpeechRecognition.available()` itself (the shared pure probe in
 * `lib/device-speech.ts`) and calls `install()` directly from the click, with
 * no background/offscreen download. It polls `available()` only while an
 * explicit install is pending, so the badge shows `downloading` instead of a
 * stale "chưa tải gói".
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  DEVICE_SPEECH_FALLBACK_QUALITY,
  DEVICE_SPEECH_LANGUAGE,
  probeDeviceSpeech,
  resolveDeviceSpeechSupport,
  type DeviceSpeechAvailability,
  type DeviceSpeechQuality,
} from '@/lib/device-speech';

export type DeviceSpeechController = {
  /** Null until the async probe settles; never a guessed `unavailable`. */
  availability: DeviceSpeechAvailability | null;
  /** The constructor exposes the static `install()`. */
  installSupported: boolean;
  installing: boolean;
  /** The last explicit install click failed; the button stays available. */
  installFailed: boolean;
  /** Resolves true when the engine reported a completed install. */
  install: () => Promise<boolean>;
};

export function useDeviceSpeech(): DeviceSpeechController {
  const [availability, setAvailability] =
    useState<DeviceSpeechAvailability | null>(null);
  const [installing, setInstalling] = useState(false);
  const [installFailed, setInstallFailed] = useState(false);
  const mountedRef = useRef(true);
  const installingRef = useRef(false);
  const installTokenRef = useRef(0);
  const qualityRef = useRef<DeviceSpeechQuality>(
    DEVICE_SPEECH_FALLBACK_QUALITY,
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      // Invalidate an in-flight install poll chain.
      installTokenRef.current += 1;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void probeDeviceSpeech().then((next) => {
      if (!cancelled && mountedRef.current) {
        qualityRef.current = next.quality;
        setAvailability(next.availability);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    if (installingRef.current) {
      return false;
    }
    const support = resolveDeviceSpeechSupport();
    const ctor = support.ctor;
    if (ctor === null || typeof ctor.install !== 'function') {
      return false;
    }

    installingRef.current = true;
    setInstalling(true);
    setInstallFailed(false);
    const quality = qualityRef.current;
    const token = installTokenRef.current + 1;
    installTokenRef.current = token;

    const startInstall = (nextQuality: DeviceSpeechQuality) =>
      ctor.install?.({
        langs: [DEVICE_SPEECH_LANGUAGE],
        processLocally: true,
        quality: nextQuality,
      });

    let installPromise: Promise<unknown>;
    try {
      // This call is evaluated in the button's click task, so Chrome keeps
      // the user gesture. `processLocally` is what makes Chrome 158 start the
      // download; without it `install()` resolves false immediately.
      installPromise = startInstall(quality) ?? Promise.resolve(false);
    } catch {
      installingRef.current = false;
      if (mountedRef.current) {
        setInstalling(false);
        setInstallFailed(true);
      }
      return false;
    }

    // Chrome only settles the install promise after the pack is ready, which
    // can take minutes. Poll `available()` while it is pending so the badge
    // shows "Đang tải gói" instead of the stale "Chưa tải gói" the whole time.
    void (async () => {
      while (installTokenRef.current === token && mountedRef.current) {
        const next = await probeDeviceSpeech();
        if (installTokenRef.current !== token || !mountedRef.current) {
          return;
        }
        qualityRef.current = next.quality;
        setAvailability(next.availability);
        if (next.availability === 'available') {
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    })();

    let installed: unknown = false;
    try {
      installed = await installPromise;
    } catch {
      installed = false;
    }
    // A stale dictation probe can resolve false before any download starts;
    // retry the default floor while the click's activation is still fresh.
    if (installed === false && quality !== DEVICE_SPEECH_FALLBACK_QUALITY) {
      try {
        installed = await startInstall(DEVICE_SPEECH_FALLBACK_QUALITY);
      } catch {
        installed = false;
      }
    }

    // Stop the poll chain and reconcile once with Chrome's final state.
    installTokenRef.current += 1;
    const next = await probeDeviceSpeech().catch(() => null);
    if (next !== null) {
      qualityRef.current = next.quality;
    }
    if (mountedRef.current) {
      if (next !== null) {
        setAvailability(next.availability);
      }
      setInstallFailed(
        installed === false && next?.availability !== 'available',
      );
    }
    installingRef.current = false;
    if (mountedRef.current) {
      setInstalling(false);
    }
    return installed !== false || next?.availability === 'available';
  }, []);

  return {
    availability,
    installSupported: resolveDeviceSpeechSupport().install,
    installing,
    installFailed,
    install,
  };
}
