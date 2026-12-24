/**
 * Downloads a Tàng Kinh Các share image from the side panel (v1.32, issue
 * #125): `toBlob` → object URL → temporary `<a download>` → revoke. The
 * drawing is shared with the mobile app (`components/game/share-canvas.ts`).
 */

import { renderDictationGameShareBlob } from '@/components/game/share-canvas';

import type { DictationGameShareCardModel } from './share';

/**
 * Export and download the card locally. A module-level guard makes a second
 * call return false while one export is in flight, across both entry points.
 */
export async function exportDictationGameShareCard(
  model: DictationGameShareCardModel,
): Promise<boolean> {
  if (shareExportInFlight) {
    return false;
  }
  shareExportInFlight = true;
  try {
    const blob = await renderDictationGameShareBlob(model);
    downloadBlob(blob, model.filename);
    return true;
  } finally {
    shareExportInFlight = false;
  }
}

let shareExportInFlight = false;

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    // Revoke on a later task so Chrome has started the download.
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
}
