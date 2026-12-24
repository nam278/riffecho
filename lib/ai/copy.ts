/** Vietnamese copy of an AI request failure, for whatever view shows it. */
import type { AiFailureKind } from './types';

export function aiFailureCopy(
  kind: AiFailureKind,
  providerLabel: string = 'AI',
): string {
  switch (kind) {
    case 'not-configured':
      return `Chưa có API key. Dán key ${providerLabel} rồi lưu.`;
    case 'unauthorized':
      return 'API key không hợp lệ hoặc đã bị thu hồi. Kiểm tra lại key.';
    case 'forbidden':
      return `Key không có quyền dùng model này, hoặc tài khoản ${providerLabel} chưa bật model.`;
    case 'rate-limited':
      return `Đã chạm giới hạn tạm thời của ${providerLabel}. Thử lại sau ít phút.`;
    case 'no-model':
      return 'Không tìm thấy model này. Chọn model khác hoặc nhập ID thủ công.';
    case 'server':
      return `Máy chủ ${providerLabel} đang lỗi. Thử lại sau.`;
    case 'network':
      return `Không kết nối được tới ${providerLabel}. Kiểm tra mạng rồi thử lại.`;
    case 'empty':
      return `${providerLabel} trả về nội dung rỗng. Thử lại.`;
    case 'failed':
      return `Không gọi được ${providerLabel}. Thử lại.`;
  }
}
