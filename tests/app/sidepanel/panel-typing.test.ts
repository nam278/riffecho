// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }
/** A keystroke in Nghe chép concerns the card, not the queue above it. */
import { afterEach, describe, expect, it } from 'vitest';

import { startExtension, type Extension } from './support/panel-harness';

let ext: Extension;

afterEach(async () => {
  await ext.dispose();
});

/** What `panel-content.tsx` hands the memoised list in Nghe chép. */
function listProps() {
  const { dictation, view, handleSegmentSelect } = ext.panel();
  return [
    handleSegmentSelect,
    view.segments,
    view.progress,
    dictation.session?.currentSegmentId,
    dictation.checkedIds,
    dictation.revealedIds,
    dictation.skippedIds,
  ];
}

describe('typing in Nghe chép', () => {
  it('leaves everything the list draws from as it was', async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('dictation'));
    await ext.wait(1500);
    const before = listProps();

    await ext.run(() => ext.panel().dictation.updateDraft('climate'));

    expect(ext.panel().dictation.draft).toBe('climate');
    listProps().forEach((value, index) => {
      expect(value, `prop ${index}`).toBe(before[index]);
    });
  });

  it('still opens the row picked after typing, keeping both drafts', async () => {
    ext = await startExtension();
    await ext.run(() => ext.panel().handleModeChange('dictation'));
    await ext.wait(1500);
    await ext.run(() => ext.panel().dictation.updateDraft('climate'));

    await ext.run(() => ext.panel().handleSegmentSelect('seg_5000'));
    await ext.wait(500);
    await ext.run(() => ext.panel().dictation.updateDraft('hello'));
    await ext.run(() => ext.panel().handleSegmentSelect('seg_1000'));
    await ext.wait(500);

    expect(ext.panel().dictation.draft).toBe('climate');
  });
});
