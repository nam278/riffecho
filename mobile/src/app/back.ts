/**
 * Android system back (button and edge gesture), following the VMS mobile
 * reference (owner-directed 2026-12-22): open dialogs/sheets, fullscreen
 * video and the article WebView history are layers that take the press
 * first, last registered first. With no layer the AppShell fallback pops a
 * pushed route or returns to the previously visited tab; when nothing is
 * left `window.__riffBack` answers false so Android leaves the app.
 */
export type BackHandler = () => void;

type Layer = { handle: BackHandler };

const layers: Layer[] = [];

/** Registers an open layer; returns its release. LIFO: the latest layer handles back first. */
export function pushBackLayer(handle: BackHandler): () => void {
  const layer: Layer = { handle };
  layers.push(layer);
  return () => {
    const index = layers.lastIndexOf(layer);
    if (index >= 0) {
      layers.splice(index, 1);
    }
  };
}

/** Runs the top layer's handler; false when no layer is open. */
export function runBackLayer(): boolean {
  const layer = layers.at(-1);
  if (layer === undefined) return false;
  layer.handle();
  return true;
}

/** Installs the hook Android MainActivity asks (`!!window.__riffBack && window.__riffBack()`). */
export function installAppBack(fallback: () => boolean): () => void {
  const handler = () => (runBackLayer() ? true : fallback());
  window.__riffBack = handler;
  return () => {
    if (window.__riffBack === handler) {
      delete window.__riffBack;
    }
  };
}

declare global {
  interface Window {
    __riffBack?: () => boolean;
  }
}
