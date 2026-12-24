/**
 * Side-panel → background transport (design spec §4, §5).
 *
 * The side panel never calls `chrome.tabs.sendMessage`; the background router
 * resolves the active YouTube tab and answers with a `RouteResponse`. A missing
 * runtime or a rejected send resolves to `null`, which callers render as a
 * connection error instead of throwing into React.
 */

import type { Msg, RouteResponse } from '../../lib/messages';
import { isRouteResponse } from './guards';

type RuntimeLike = {
  sendMessage?: (message: unknown) => Promise<unknown>;
};

type WindowsLike = {
  getCurrent?: () => Promise<{ id?: number } | undefined>;
};

/** The window this document is in; a panel never moves to another one. */
let ownWindowId: number | undefined;

/** The id of the panel's own window, once Chrome can name it. */
export async function getOwnWindowId(): Promise<number | undefined> {
  if (ownWindowId === undefined) {
    const windows = (globalThis as { chrome?: { windows?: WindowsLike } })
      .chrome?.windows;
    try {
      ownWindowId = (await windows?.getCurrent?.())?.id;
    } catch {
      // No window to name.
    }
  }
  return ownWindowId;
}

/**
 * A command that names no tab is for the active tab of the sender's own
 * window, not of whichever window has the focus.
 */
async function fromOwnWindow(message: Msg): Promise<Msg> {
  if (message.tabId !== undefined) {
    return message;
  }
  const windowId = await getOwnWindowId();
  // With no window to name, the router falls back to the focused one.
  return windowId === undefined ? message : { ...message, windowId };
}

function runtime(): RuntimeLike | null {
  const chromeApi = (
    globalThis as { chrome?: { runtime?: RuntimeLike } }
  ).chrome;
  return chromeApi?.runtime?.sendMessage ? chromeApi.runtime : null;
}

export async function sendRouteMessage(message: Msg): Promise<RouteResponse | null> {
  const api = runtime();
  if (!api?.sendMessage) {
    return null;
  }

  try {
    const response = await api.sendMessage(await fromOwnWindow(message));
    return isRouteResponse(response) ? response : null;
  } catch {
    return null;
  }
}
