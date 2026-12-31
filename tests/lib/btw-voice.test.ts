import { describe, expect, it } from 'vitest';

import {
  BTW_VOICE_MAX_LENGTH,
  btwVoiceDisclosure,
  btwVoiceErrorCopy,
  btwVoiceHint,
  composeBtwVoiceDraft,
} from '@/lib/btw-voice';

describe('composeBtwVoiceDraft', () => {
  it('replaces the previous partial instead of appending it twice', () => {
    expect(composeBtwVoiceDraft('Why is', 'this a riff')).toBe(
      'Why is this a riff',
    );
    expect(composeBtwVoiceDraft('Why is', 'this a riff?')).toBe(
      'Why is this a riff?',
    );
  });

  it('starts from the spoken phrase when the draft is empty', () => {
    expect(composeBtwVoiceDraft('', '  explain this  ')).toBe(
      'explain this',
    );
    expect(composeBtwVoiceDraft('   ', 'explain this')).toBe('explain this');
  });

  it('leaves the captured draft untouched when nothing was heard', () => {
    expect(composeBtwVoiceDraft('why is   ', '')).toBe('why is   ');
    expect(composeBtwVoiceDraft('why', '   ')).toBe('why');
  });

  it('caps the composed question at the composer limit', () => {
    const base = 'a'.repeat(BTW_VOICE_MAX_LENGTH - 2);
    const result = composeBtwVoiceDraft(base, 'hello');
    expect(result.length).toBe(BTW_VOICE_MAX_LENGTH);
    expect(result.startsWith(`${base} `)).toBe(true);
  });
});

describe('btwVoiceDisclosure', () => {
  it('names the selected engine and says voice is not stored', () => {
    expect(btwVoiceDisclosure('gemini')).toContain(
      'Khi nói, âm thanh được gửi trực tiếp tới Google Gemini',
    );
    expect(btwVoiceDisclosure('tinyasr')).toContain('TinyASR');
    expect(btwVoiceDisclosure('device', 'extension')).toContain(
      'Chrome nhận dạng',
    );
    expect(btwVoiceDisclosure('device', 'mobile')).toContain(
      'hệ thống nhận dạng giọng nói',
    );
    for (const engine of ['gemini', 'tinyasr', 'device'] as const) {
      expect(btwVoiceDisclosure(engine)).not.toContain('Khi ghi');
      expect(btwVoiceDisclosure(engine)).toContain('không lưu âm thanh');
    }
  });
});

describe('btwVoiceErrorCopy', () => {
  it('keeps surface-specific permission instructions', () => {
    expect(btwVoiceErrorCopy('permission', 'extension')).toContain(
      'Chưa được cấp quyền micro',
    );
    expect(btwVoiceErrorCopy('permission', 'mobile')).toContain(
      'cài đặt thiết bị',
    );
    expect(btwVoiceErrorCopy('popup-permission')).toContain(
      'side panel Chrome',
    );
    expect(btwVoiceErrorCopy('policy')).toContain('side panel Chrome');
    expect(btwVoiceErrorCopy('engine')).toContain('Không khởi động được');
  });
});

describe('btwVoiceHint', () => {
  const base = {
    engine: 'device' as const,
    ready: true,
    supported: true,
    availability: 'available' as const,
  };

  it('stays quiet until settings are read or when ready', () => {
    expect(btwVoiceHint({ ...base, ready: false })).toBeNull();
    expect(btwVoiceHint(base)).toBeNull();
    expect(btwVoiceHint({ ...base, engine: 'gemini' })).toBeNull();
  });

  it('points TinyASR model problems at Settings', () => {
    expect(
      btwVoiceHint({
        ...base,
        engine: 'tinyasr',
        tinyasrModel: 'missing',
      }),
    ).toContain('Model TinyASR chưa tải');
    expect(
      btwVoiceHint({
        ...base,
        engine: 'tinyasr',
        tinyasrModel: 'downloading',
      }),
    ).toBe('Đang tải model TinyASR…');
    expect(
      btwVoiceHint({
        ...base,
        engine: 'tinyasr',
        tinyasrModel: 'error',
      }),
    ).toContain('Không tải được model TinyASR');
    expect(
      btwVoiceHint({
        ...base,
        engine: 'tinyasr',
        tinyasrModel: 'ready',
      }),
    ).toBeNull();
  });

  it('explains a missing English pack, and the in-page handoff', () => {
    expect(
      btwVoiceHint({ ...base, availability: 'downloadable' }),
    ).toContain('Cần gói tiếng Anh');
    expect(btwVoiceHint({ ...base, availability: 'downloading' })).toContain(
      'Đang tải gói tiếng Anh',
    );
    expect(
      btwVoiceHint({
        ...base,
        availability: 'unavailable',
        inPageFrame: true,
      }),
    ).toContain('mở side panel Chrome');
    expect(btwVoiceHint({ ...base, supported: false })).toContain(
      'chưa hỗ trợ',
    );
  });
});
