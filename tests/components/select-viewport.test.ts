// @vitest-environment happy-dom
/** Safe-area collision padding shared by every select popup. */
import { afterEach, describe, expect, it } from 'vitest';

import { viewportCollisionPadding } from '@/components/ui/select';

afterEach(() => {
  document.body.style.paddingTop = '';
  document.body.style.paddingBottom = '';
  document.body.style.paddingLeft = '';
  document.body.style.paddingRight = '';
});

describe('viewportCollisionPadding', () => {
  it('keeps the default 8px margin when the body has no safe-area padding', () => {
    expect(viewportCollisionPadding()).toEqual({
      top: 8,
      right: 8,
      bottom: 8,
      left: 8,
    });
  });

  it('adds the mobile body safe-area padding on every edge', () => {
    document.body.style.paddingTop = '44px';
    document.body.style.paddingRight = '0px';
    document.body.style.paddingBottom = '34px';
    document.body.style.paddingLeft = '12px';

    expect(viewportCollisionPadding()).toEqual({
      top: 52,
      right: 8,
      bottom: 42,
      left: 20,
    });
  });
});
