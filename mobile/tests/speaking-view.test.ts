import { describe, expect, it } from 'vitest';

import {
  geminiKeyStatusView,
  micPermissionView,
  osSpeechStatusView,
} from '@/state/speaking-view';

describe('osSpeechStatusView', () => {
  it('covers probing, on-device ready, model-missing, permission, unsupported', () => {
    expect(osSpeechStatusView(null).label).toBe('Đang kiểm tra…');
    expect(osSpeechStatusView({ available: true })).toEqual({
      label: 'Sẵn sàng trên máy',
      hint: 'Máy nghe chạy ngay trên máy; âm thanh không rời máy và không cần key.',
    });
    expect(
      osSpeechStatusView({ available: false, reason: 'model-missing' }).label,
    ).toBe('Cần tải model');
    expect(
      osSpeechStatusView({ available: false, reason: 'permission' }).label,
    ).toBe('Chưa được phép');
    expect(
      osSpeechStatusView({ available: false, reason: 'unsupported' }).label,
    ).toBe('Không hỗ trợ');
  });
});

describe('geminiKeyStatusView', () => {
  it('covers reading, configured, missing, and read-failed', () => {
    expect(geminiKeyStatusView(null).label).toBe('Đang đọc…');
    expect(geminiKeyStatusView('configured').label).toBe('Đã lưu key');
    expect(geminiKeyStatusView('missing').label).toBe('Chưa có key');
    // Extension-verbatim missing-key hint (parity audit #226).
    expect(geminiKeyStatusView('missing').hint).toBe(
      'Chưa có key Google Gemini; chọn Google Gemini ở tab AI rồi thêm key để bật Ưu tiên AI.',
    );
    expect(geminiKeyStatusView('read-failed').label).toBe(
      'Không đọc được key',
    );
    expect(geminiKeyStatusView('read-failed').hint).toContain(
      'Không đọc được key Google Gemini đã lưu',
    );
  });
});

describe('micPermissionView', () => {
  it('covers granted, denied, prompt, unknown, null', () => {
    expect(micPermissionView('granted').label).toBe('Đã cho phép');
    expect(micPermissionView('denied').label).toBe('Bị từ chối');
    expect(micPermissionView('prompt').label).toBe('Chưa hỏi');
    expect(micPermissionView('unknown').label).toBe('Không rõ');
    expect(micPermissionView(null).label).toBe('Không rõ');
  });
});
