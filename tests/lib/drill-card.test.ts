import { describe, expect, it } from 'vitest';

import { DEVICE_SPEECH_UNSUPPORTED_COPY } from '@/lib/device-speech';
import {
  drillCardStatus,
  drillContextLabel,
  drillRangeSummary,
  liveTranscriptCardHint,
  liveTranscriptDisclosure,
  type DrillCardStatusInput,
} from '@/lib/drill-card';

const baseStatus: DrillCardStatusInput = {
  hasRange: true,
  hasTake: false,
  checked: false,
  canCheck: true,
  nextAvailable: false,
  recorderStage: 'idle',
  recorderError: null,
  micBlocked: false,
  samplePlaying: false,
  playbackStage: 'idle',
  playbackError: null,
  disabledReason: null,
  manualDisabled: false,
};

describe('drill card context', () => {
  it('names the sentence position inside the transcript', () => {
    expect(
      drillContextLabel({
        hasRange: true,
        rangeSource: 'segment',
        activeIndex: 2,
        total: 10,
      }),
    ).toBe('Câu 3/10');
    expect(
      drillContextLabel({
        hasRange: true,
        rangeSource: 'segment',
        activeIndex: -1,
        total: 10,
      }),
    ).toBe('Câu đang chọn');
  });

  it('names manual ranges and the missing-range state', () => {
    expect(
      drillContextLabel({
        hasRange: true,
        rangeSource: 'manual',
        activeIndex: 2,
        total: 10,
      }),
    ).toBe('A/B thủ công');
    expect(
      drillContextLabel({
        hasRange: false,
        rangeSource: null,
        activeIndex: -1,
        total: 0,
      }),
    ).toBe('Chưa chọn câu');
  });

  it('summarises the range with a rounded duration', () => {
    expect(drillRangeSummary(null)).toBeNull();
    expect(drillRangeSummary({ startMs: 4000, endMs: 8000 })).toBe(
      '0:04–0:08 · 4s',
    );
  });
});

describe('liveTranscriptDisclosure', () => {
  it('keeps the device disclosure on the machine', () => {
    const copy = liveTranscriptDisclosure('device');

    expect(copy).toContain('âm thanh chỉ ở trên máy');
    expect(copy).not.toContain('Google');
    expect(copy).toContain('không lưu âm thanh hay bản chép');
  });

  it('names TinyASR as the on-device engine when it is chosen', () => {
    const copy = liveTranscriptDisclosure('tinyasr');

    expect(copy).toContain('TinyASR');
    expect(copy).not.toContain('Google');
    expect(copy).not.toContain('Chrome');
    expect(copy).toContain('âm thanh chỉ ở trên máy');
  });

  it('names Google Gemini only when the AI engine is chosen', () => {
    const copy = liveTranscriptDisclosure('gemini');

    expect(copy).toContain('Google Gemini');
    expect(copy).toContain('gửi trực tiếp');
    expect(copy).toContain('không lưu âm thanh hay bản chép');
  });
});

describe('liveTranscriptCardHint', () => {
  it('points a missing English pack at Settings → Luyện tập', () => {
    expect(
      liveTranscriptCardHint({
        engine: 'device',
        supported: true,
        availability: 'downloadable',
      }),
    ).toBe('Máy nghe cần gói tiếng Anh — tải trong Cài đặt → Luyện tập.');
  });

  it('hands an iframe pack install to the side panel', () => {
    expect(
      liveTranscriptCardHint({
        engine: 'device',
        supported: true,
        availability: 'downloadable',
        inPageFrame: true,
      }),
    ).toBe(
      'Máy nghe cần gói tiếng Anh — mở side panel Chrome để tải gói trong Cài đặt → Luyện tập.',
    );
    expect(
      liveTranscriptCardHint({
        engine: 'device',
        supported: true,
        availability: 'unavailable',
        inPageFrame: true,
      }),
    ).toBe(
      'Máy nghe cần gói tiếng Anh — mở side panel Chrome để tải gói trong Cài đặt → Luyện tập.',
    );
  });

  it('explains an unsupported on-device engine', () => {
    expect(
      liveTranscriptCardHint({
        engine: 'device',
        supported: false,
        availability: null,
      }),
    ).toBe(DEVICE_SPEECH_UNSUPPORTED_COPY);
  });

  it('explains a pack download already in progress', () => {
    expect(
      liveTranscriptCardHint({
        engine: 'device',
        supported: true,
        availability: 'downloading',
      }),
    ).toBe('Đang tải gói tiếng Anh cho Máy nghe…');
  });

  it('points an unreadable pack status at Settings → Luyện tập', () => {
    expect(
      liveTranscriptCardHint({
        engine: 'device',
        supported: true,
        availability: 'unavailable',
      }),
    ).toBe(
      'Chưa kiểm tra được gói tiếng Anh trên máy — mở Cài đặt → Luyện tập để thử tải lại.',
    );
  });

  it('stays quiet when the device pack is ready or unknown', () => {
    expect(
      liveTranscriptCardHint({
        engine: 'device',
        supported: true,
        availability: 'available',
      }),
    ).toBeNull();
    expect(
      liveTranscriptCardHint({
        engine: 'device',
        supported: true,
        availability: null,
      }),
    ).toBeNull();
  });

  it('points a missing TinyASR model at Settings → Luyện tập', () => {
    expect(
      liveTranscriptCardHint({
        engine: 'tinyasr',
        supported: true,
        availability: null,
        tinyasrModel: 'missing',
      }),
    ).toBe('Model TinyASR chưa tải — tải trong Cài đặt → Luyện tập.');
    expect(
      liveTranscriptCardHint({
        engine: 'tinyasr',
        supported: true,
        availability: null,
        tinyasrModel: 'downloading',
      }),
    ).toBe('Đang tải model TinyASR…');
    expect(
      liveTranscriptCardHint({
        engine: 'tinyasr',
        supported: true,
        availability: null,
        tinyasrModel: 'error',
      }),
    ).toContain('Không tải được model TinyASR');
    expect(
      liveTranscriptCardHint({
        engine: 'tinyasr',
        supported: true,
        availability: null,
        tinyasrModel: 'ready',
      }),
    ).toBeNull();
  });

  it('leaves Gemini copy to the disclosure and runtime error', () => {
    expect(
      liveTranscriptCardHint({
        engine: 'gemini',
        supported: true,
        availability: null,
      }),
    ).toBeNull();
  });
});

describe('drill card status line', () => {
  it('reports recorder stages before every other state', () => {
    expect(
      drillCardStatus({ ...baseStatus, recorderStage: 'permission' }),
    ).toBe('Đang chờ cấp quyền micro…');
    expect(
      drillCardStatus({ ...baseStatus, recorderStage: 'recording' }),
    ).toBe('Đang thu — bấm Dừng khi nói xong.');
    expect(
      drillCardStatus({ ...baseStatus, recorderStage: 'saving' }),
    ).toBe('Đang lưu bản ghi…');
    expect(
      drillCardStatus({
        ...baseStatus,
        recorderStage: 'recording',
        disabledReason: 'Đang quảng cáo — tạm dừng luyện.',
      }),
    ).toBe('Đang thu — bấm Dừng khi nói xong.');
  });

  it('names a Permissions-Policy block before the generic mic block', () => {
    expect(
      drillCardStatus({
        ...baseStatus,
        recorderError: 'mic-policy-blocked',
        // A policy-blocked iframe can also report the site permission as
        // denied; the cause is still the page, so it wins over the block copy.
        micBlocked: true,
      }),
    ).toContain('side panel');
  });

  it('reports media errors and playback before the guidance copy', () => {
    expect(drillCardStatus({ ...baseStatus, micBlocked: true })).toBe(
      'Micro đang bị chặn — mở cài đặt micro để cấp quyền.',
    );
    expect(
      drillCardStatus({ ...baseStatus, recorderError: 'start-failed' }),
    ).toContain('khởi động');
    expect(
      drillCardStatus({
        ...baseStatus,
        playbackError: 'Không phát được bản ghi — thử lại.',
      }),
    ).toBe('Không phát được bản ghi — thử lại.');
  });

  it('reports take and sample playback', () => {
    expect(drillCardStatus({ ...baseStatus, playbackStage: 'take' })).toBe(
      'Đang phát giọng của bạn…',
    );
    expect(drillCardStatus({ ...baseStatus, samplePlaying: true })).toBe(
      'Đang phát mẫu…',
    );
  });

  it('surfaces the shared disabled reason for blocked video states', () => {
    expect(
      drillCardStatus({
        ...baseStatus,
        hasRange: false,
        disabledReason: 'Đang quảng cáo — tạm dừng luyện.',
      }),
    ).toBe('Đang quảng cáo — tạm dừng luyện.');
  });

  it('keeps the no-range copy explicit', () => {
    expect(drillCardStatus({ ...baseStatus, hasRange: false })).toBe(
      'Chưa có câu để luyện — bấm Đặt A/B để chọn đoạn.',
    );
    expect(
      drillCardStatus({
        ...baseStatus,
        hasRange: false,
        manualDisabled: true,
      }),
    ).toBe('Đang tải phụ đề — chờ một chút rồi bấm Đặt A/B.');
  });

  it('guides the learner before and after a take', () => {
    expect(drillCardStatus(baseStatus)).toBe(
      'Bấm Nghe mẫu để nghe câu này, hoặc Ghi âm khi sẵn sàng.',
    );
    expect(
      drillCardStatus({ ...baseStatus, hasTake: true, nextAvailable: true }),
    ).toBe(
      'Đã có bản ghi — nghe giọng mình, Thử lại, Kiểm tra, hoặc Câu sau.',
    );
    expect(
      drillCardStatus({ ...baseStatus, hasTake: true, nextAvailable: false }),
    ).toBe(
      'Đã có bản ghi — nghe giọng mình, Thử lại hoặc Kiểm tra; đã hết danh sách câu.',
    );
  });

  it('does not promise Kiểm tra when the transcript is not ready', () => {
    expect(
      drillCardStatus({
        ...baseStatus,
        hasTake: true,
        canCheck: false,
        nextAvailable: true,
      }),
    ).toBe('Đã có bản ghi — nghe giọng mình, Thử lại, hoặc Câu sau.');
    expect(
      drillCardStatus({
        ...baseStatus,
        hasTake: true,
        canCheck: false,
        nextAvailable: false,
      }),
    ).toBe('Đã có bản ghi — nghe giọng mình hoặc Thử lại.');
  });

  it('reports the checked diff instead of the take guidance', () => {
    expect(
      drillCardStatus({
        ...baseStatus,
        hasTake: true,
        checked: true,
        nextAvailable: true,
      }),
    ).toBe(
      'Đã kiểm tra — xem chữ Máy nghe nghe được; Thử lại hoặc Câu sau.',
    );
    expect(
      drillCardStatus({
        ...baseStatus,
        hasTake: true,
        checked: true,
        nextAvailable: false,
      }),
    ).toBe('Đã kiểm tra — xem chữ Máy nghe nghe được; Thử lại.');
  });
});
