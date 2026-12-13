import { describe, expect, it } from 'vitest';

import {
  pickRecordingMime,
  pushLevel,
  rmsLevel,
  WAVEFORM_BARS,
} from '@/platform/recorder';
import { mapSpeechPermissionState } from '@/platform/mic-permission';

describe('pickRecordingMime', () => {
  it('prefers audio/mp4 on iOS (spec §8.5 platform split)', () => {
    expect(pickRecordingMime(() => true)).toBe('audio/mp4');
    expect(pickRecordingMime(() => true, 'ios')).toBe('audio/mp4');
  });

  it('prefers webm/opus on Android and web', () => {
    expect(pickRecordingMime(() => true, 'android')).toBe(
      'audio/webm;codecs=opus',
    );
    expect(pickRecordingMime(() => true, 'web')).toBe(
      'audio/webm;codecs=opus',
    );
  });

  it('falls through unsupported candidates in platform order', () => {
    expect(
      pickRecordingMime((mime) => mime !== 'audio/mp4', 'ios'),
    ).toBe('audio/webm;codecs=opus');
    expect(
      pickRecordingMime((mime) => mime === 'audio/webm', 'ios'),
    ).toBe('audio/webm');
    expect(
      pickRecordingMime((mime) => mime === 'audio/mp4', 'android'),
    ).toBe('audio/mp4');
  });

  it('returns empty string for the platform default when none supported', () => {
    expect(pickRecordingMime(() => false)).toBe('');
  });
});

describe('rmsLevel', () => {
  it('is zero for silence', () => {
    expect(rmsLevel(new Uint8Array(256).fill(128))).toBe(0);
  });

  it('is zero for an empty sample set', () => {
    expect(rmsLevel([])).toBe(0);
  });

  it('scales deviation to 0..1 and clamps', () => {
    expect(rmsLevel([128 + 64, 128 - 64])).toBeCloseTo(0.5);
    expect(rmsLevel([255, 0])).toBeLessThanOrEqual(1);
    expect(rmsLevel([255, 0])).toBeCloseTo(Math.sqrt((127 * 127 + 128 * 128) / 2) / 128);
  });
});

describe('pushLevel', () => {
  it('keeps a rolling window of the newest bars', () => {
    let bars: number[] = [];
    for (let value = 0; value < WAVEFORM_BARS + 5; value += 1) {
      bars = pushLevel(bars, value / 100);
    }
    expect(bars).toHaveLength(WAVEFORM_BARS);
    expect(bars[0]).toBeCloseTo(0.05);
    expect(bars[bars.length - 1]).toBeCloseTo((WAVEFORM_BARS + 4) / 100);
  });

  it('clamps levels into 0..1', () => {
    expect(pushLevel([], 2)).toEqual([1]);
    expect(pushLevel([], -1)).toEqual([0]);
  });
});

describe('mapSpeechPermissionState', () => {
  it('maps plugin states through the shared lib mapper', () => {
    expect(mapSpeechPermissionState('granted')).toBe('granted');
    expect(mapSpeechPermissionState('denied')).toBe('denied');
    expect(mapSpeechPermissionState('prompt')).toBe('prompt');
    expect(mapSpeechPermissionState(undefined)).toBe('unknown');
    expect(mapSpeechPermissionState('whatever')).toBe('unknown');
  });
});
