// @vitest-environment happy-dom
/**
 * Select popups can be portaled into a caller's container (#288): the
 * external-subtitle surface lives in a shadow root, so its menus must render
 * inside that tree (tokens/skin/theme) instead of `document.body`.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(async () => {
  if (root !== null) {
    await act(async () => root?.unmount());
    root = null;
  }
  host?.remove();
  host = null;
  document.body.replaceChildren();
});

async function renderSelect(
  portalContainer: HTMLElement | null | undefined,
): Promise<HTMLElement> {
  host = document.createElement('div');
  const container = document.createElement('div');
  container.id = 'portal-target';
  host.append(container);
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(
      createElement(
        Select,
        { defaultOpen: true },
        createElement(
          SelectTrigger,
          { 'aria-label': 'Pick one' },
          createElement(SelectValue, null),
        ),
        createElement(
          SelectContent,
          {
            portalContainer:
              portalContainer === undefined
                ? undefined
                : portalContainer ?? null,
          },
          createElement(SelectItem, { value: 'a' }, 'Alpha'),
        ),
      ),
    );
  });
  return container;
}

describe('SelectContent portalContainer', () => {
  it('portals into the supplied container when present', async () => {
    // Render a placeholder first to obtain the target element, then render
    // the select with that element as container.
    host = document.createElement('div');
    const target = document.createElement('div');
    host.append(target);
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(
        createElement(
          Select,
          { defaultOpen: true },
          createElement(
            SelectTrigger,
            { 'aria-label': 'Pick one' },
            createElement(SelectValue, null),
          ),
          createElement(
            SelectContent,
            { portalContainer: target },
            createElement(SelectItem, { value: 'a' }, 'Alpha'),
          ),
        ),
      );
    });

    expect(target.querySelector('[data-slot="select-content"]')).not.toBeNull();
    expect(
      document.body.querySelector(':scope > [data-slot="select-content"]'),
    ).toBeNull();
  });

  it('keeps the default document.body portal when none is supplied', async () => {
    await renderSelect(undefined);
    expect(document.querySelector('[data-slot="select-content"]')).not.toBeNull();
  });
});
