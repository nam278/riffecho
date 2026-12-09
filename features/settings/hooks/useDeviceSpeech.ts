/**
 * On-device English pack probe for the Nói tab (v1.33, ticket #131).
 *
 * Settings must not depend on the drill controller: that controller reports
 * `availability: null` while Gemini is preferred, and the learner still needs
 * to see/download the pack before switching back. This hook probes
 * `SpeechRecognition.available()` itself and calls `install()` directly from
 * the click, with no background/offscreen download and no polling.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  DEVICE_SPEECH_LANGUAGE,
  DEVICE_SPEECH_QUALITY,
  normalizeDeviceSpeechAvailability,
  resolveDeviceSpeechSupport,
  type DeviceSpeechAvailability,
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

async function probeDeviceSpeech(): Promise<DeviceSpeechAvailability> {
  const support = resolveDeviceSpeechSupport();
  const ctor = support.ctor;
  if (!support.onDevice || ctor === null) {
    return 'unsupported';
  }
  if (typeof ctor.available !== 'function') {
    return 'unavailable';
  }
  try {
    const value = await ctor.available({
      langs: [DEVICE_SPEECH_LANGUAGE],
      processLocally: true,
      quality: DEVICE_SPEECH_QUALITY,
    });
    return normalizeDeviceSpeechAvailability(value);
  } catch {
    return 'unavailable';
  }
}

export function useDeviceSpeech(): DeviceSpeechController {
  const [availability, setAvailability] =
    useState<DeviceSpeechAvailability | null>(null);
  const [installing, setInstalling] = useState(false);
  const [installFailed, setInstallFailed] = useState(false);
  const mountedRef = useRef(true);
  const installingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void probeDeviceSpeech().then((next) => {
      if (!cancelled && mountedRef.current) {
        setAvailability(next);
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
    try {
      // This call is evaluated in the button's click task, so Chrome keeps
      // the user gesture. RiffEcho never downloads the pack on its own.
      const installed = await ctor.install({
        langs: [DEVICE_SPEECH_LANGUAGE],
      });
      const next = await probeDeviceSpeech();
      if (mountedRef.current) {
        setAvailability(next);
        setInstallFailed(installed === false);
      }
      return installed !== false;
    } catch {
      if (mountedRef.current) {
        setInstallFailed(true);
      }
      return false;
    } finally {
      installingRef.current = false;
      if (mountedRef.current) {
        setInstalling(false);
      }
    }
  }, []);

  return {
    availability,
    installSupported: resolveDeviceSpeechSupport().install,
    installing,
    installFailed,
    install,
  };
}
