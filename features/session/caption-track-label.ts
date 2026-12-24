/**
 * Where the panel's sentences come from, in the learner's words. Shown on the
 * video header's meta line.
 */
export function captionTrackLabel(
  status: string,
  track: string | null,
): string | null {
  if (status === 'manual') {
    return 'A/B thủ công';
  }
  if (track === null) {
    return null;
  }
  return track === 'asr' ? 'Phụ đề tự động' : 'Phụ đề gốc';
}
