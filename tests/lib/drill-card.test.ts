import { describe, expect, it } from 'vitest';

import {
  drillCardStatus,
  drillContextLabel,
  drillRangeSummary,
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
      'Đã có bản ghi — nghe giọng mình, Thử lại, Kiểm tra, hoặc Câu tiếp.',
    );
    expect(
      drillCardStatus({ ...baseStatus, hasTake: true, nextAvailable: false }),
    ).toBe(
      'Đã có bản ghi — nghe giọng mình, Thử lại hoặc Kiểm tra; đã hết câu tiếp.',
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
    ).toBe('Đã có bản ghi — nghe giọng mình, Thử lại, hoặc Câu tiếp.');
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
      'Đã kiểm tra — xem chữ Máy nghe nghe được; Thử lại hoặc Câu tiếp.',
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
