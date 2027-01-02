/**
 * Background-side sentence explanation (#236).
 *
 * A page or page-subtitle content script cannot read the AI key and
 * YouTube's CSP can block the provider, so this request is background
 * owned like AI translation and the AI gloss. It reuses the panel
 * transport (`requestSentenceExplanation`) for the one-shot payload
 * discipline: shared prompt + exactly the selected sentence, 15s
 * cutoff, answers reused from the bounded AI answer cache. The key
 * never leaves the background.
 */

import { requestSentenceExplanation } from '@/features/lookup/sentence-explain';
import { aiTranslationFailureCopy } from '@/features/translation/ai-translation';
import { resolveAiProvider } from '@/lib/ai';
import type { SentenceExplanationOutcome } from '@/features/lookup/sentence-explain';
import { getRiffStorage } from '@/lib/storage';

import {
  backgroundAiSessionId,
  resolveBackgroundAiConfig,
} from './ai-request-config';

export async function explainSentenceWithAi(
  text: string,
  again = false,
): Promise<SentenceExplanationOutcome> {
  let providerLabel = 'AI';
  try {
    const index = await getRiffStorage().getIndex();
    providerLabel = resolveAiProvider(index.settings).label;
  } catch {
    // The failure copy falls back to a generic provider label.
  }

  try {
    return await requestSentenceExplanation({
      ai: {
        getRequestConfig: resolveBackgroundAiConfig,
        providerLabel,
        sessionId: backgroundAiSessionId,
      },
      text,
      ...(again ? { again: true } : {}),
    });
  } catch {
    return {
      status: 'failed',
      reason: aiTranslationFailureCopy('failed', providerLabel),
    };
  }
}
