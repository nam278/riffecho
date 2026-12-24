/** Why a lesson request failed, and whether the lesson settings can help. */
import { aiFailureCopy } from '@/lib/ai/copy';
import type { LessonFailure } from '@/lib/lesson-runner';

export function lessonFailureCopy(
  error: LessonFailure,
  providerLabel: string,
): { message: string; settings: boolean } {
  const model = (message: string) => ({ message, settings: true });
  const again = (message: string) => ({ message, settings: false });
  switch (error) {
    case 'unreadable':
      return model(
        'AI trả lời sai định dạng nên không đọc được. Thử lại, hoặc chọn model khác.',
      );
    case 'truncated':
      return model(
        'Câu trả lời bị cắt giữa chừng. Thử lại, hoặc chọn model khác hay mức suy nghĩ thấp hơn.',
      );
    case 'no-phrases':
      return model(
        'AI không tìm được câu đáng học có thật trong phần phụ đề đã gửi. Thử lại, hoặc chọn model khác.',
      );
    case 'read-failed':
      return again('Không đọc được bài đã lưu trên máy. Thử lại.');
    case 'remove-failed':
      return again('Không xoá được bài học. Thử lại.');
    case 'not-configured':
    case 'unauthorized':
    case 'forbidden':
    case 'no-model':
      return model(aiFailureCopy(error, providerLabel));
    default:
      return again(aiFailureCopy(error, providerLabel));
  }
}
