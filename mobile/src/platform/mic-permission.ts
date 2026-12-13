/**
 * Microphone + speech-recognition permission probes (mobile spec §8.5).
 * The only place outside the speech engine that touches the Capgo plugin;
 * screens/hooks read the mapped `MicPermissionState` from `lib/recorder`.
 * On iOS the plugin status combines speech recognition and microphone.
 */
import { SpeechRecognition } from '@capgo/capacitor-speech-recognition';

import {
  micPermissionFromState,
  type MicPermissionState,
} from '@riff/lib/recorder';

export function mapSpeechPermissionState(
  state: string | undefined,
): MicPermissionState {
  return micPermissionFromState(state ?? '');
}

export async function checkMicPermission(): Promise<MicPermissionState> {
  try {
    const status = await SpeechRecognition.checkPermissions();
    return mapSpeechPermissionState(status.speechRecognition);
  } catch {
    return 'unknown';
  }
}

export async function requestMicPermission(): Promise<MicPermissionState> {
  try {
    const status = await SpeechRecognition.requestPermissions();
    return mapSpeechPermissionState(status.speechRecognition);
  } catch {
    return 'unknown';
  }
}
