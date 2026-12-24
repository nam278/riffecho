/**
 * Câu trước / Câu sau / Bỏ qua on the practice cards (mobile spec §6.4/§6.5):
 * the shared quiet row, at touch size.
 */
import { QUIET_NAV_ROW_CLASS } from '@riff/components/SentenceNavRow';

export { FILLED_NEXT } from '@riff/components/SentenceNavRow';

export const QUIET_NAV_ROW = `${QUIET_NAV_ROW_CLASS} [&>button]:min-h-11 [&>button]:text-[13px] [&>button:active]:bg-muted!`;
