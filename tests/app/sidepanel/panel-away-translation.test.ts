// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }
/**
 * With AI translation on, nothing is sent to the provider while the learner is
 * away, and the rows already translated are still there on return.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  YOUTUBE_TAB,
  startExtension,
  storedIndex,
  type Extension,
} from './support/panel-harness';

const ELSEWHERE = { id: 7, url: 'https://docs.example.com/' };

let ext: Extension;

afterEach(async () => {
  await ext.dispose();
});

/** The sentences sent to the provider, one entry per request. */
async function xemOnTheThirdSentence() {
  ext = await startExtension({
    stored: {
      'ai:key:gemini': 'k',
      index: storedIndex({
        translationEnabled: true,
        translationSource: 'ai',
      }),
    },
  });
  const sent: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method !== 'POST') return new Response('[]', { status: 404 });
      sent.push(String(init.body));
      return Response.json({
        choices: [{ message: { content: `câu dịch ${sent.length}` } }],
      });
    }),
  );
  await ext.run(() => {
    ext.clock.base = 9.2;
  });
  await ext.wait(3000);
  return sent;
}

describe('AI translation while away', () => {
  it('asks the provider for nothing, and keeps the rows', async () => {
    const sent = await xemOnTheThirdSentence();
    expect(sent.length).toBeGreaterThan(0);
    const asked = sent.length;
    const rows = [...ext.panel().segmentTranslations.translations];
    const shown = ext.panel().translation.translation;
    expect(shown).not.toBeNull();

    await ext.showTab(ELSEWHERE);
    // Whatever the list reports while it is off screen.
    await ext.run(() =>
      ext.panel().handleVisibleChange(['seg_1000', 'seg_5000']),
    );
    await ext.wait(5000);
    expect(sent.length).toBe(asked);

    await ext.run(() => ext.panel().handleVisibleChange([]));
    await ext.showTab(YOUTUBE_TAB);
    await ext.wait(3000);

    expect(ext.panel().translation.translation).toBe(shown);
    expect([...ext.panel().segmentTranslations.translations]).toEqual(rows);
  });
});
