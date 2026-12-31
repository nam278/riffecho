/**
 * Extension host for the shared TinyASR model controller.
 *
 * The single instance is shared by the side panel / popup Settings tab and
 * the drill hook so status changes (download finished, model removed) are
 * seen immediately by both while the page stays open. The optional host
 * permission for `raw.githubusercontent.com` is requested only from the
 * explicit download/toggle click.
 */

import { TINYASR_PERMISSION_ORIGIN } from '@/lib/tinyasr/core';
import {
  TinyasrModelController,
  createIndexedDbTinyasrStore,
} from '@/lib/tinyasr/model';

let controller: TinyasrModelController | null = null;

function ensureTinyasrPermission(): Promise<boolean> {
  if (
    typeof chrome === 'undefined' ||
    chrome.permissions?.request === undefined
  ) {
    // Tests / non-extension environments: the fetch itself decides.
    return Promise.resolve(true);
  }
  // Called synchronously in the learner's click task by the controller, so
  // Chrome keeps the transient activation for the permission prompt.
  try {
    return Promise.resolve(
      chrome.permissions.request({
        origins: [TINYASR_PERMISSION_ORIGIN],
      }),
    ).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

export function getTinyasrModelController(): TinyasrModelController {
  if (controller === null) {
    controller = new TinyasrModelController({
      store: createIndexedDbTinyasrStore(),
      ensurePermission: ensureTinyasrPermission,
    });
  }
  return controller;
}
