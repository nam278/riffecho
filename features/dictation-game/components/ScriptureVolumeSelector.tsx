/**
 * Quyển selector of Tàng Kinh Các (v1.34, issue #145).
 *
 * A single-choice toggle group shown at the top of both library tabs. Base UI
 * supplies the group role, roving arrow-key focus and `aria-pressed`; a locked
 * quyển stays selectable so the learner can read its "Thỉnh Kinh để mở" hint,
 * and says so in its accessible name. Items share the row evenly with
 * `min-w-0`, so two or more quyển never push a 320px panel sideways.
 */

import { Lock } from 'lucide-react';

import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

import type { DictationGameLibraryVolumeView } from '@/lib/dictation-game/library';
import { DICTATION_GAME_LIBRARY_VOLUME_SELECTOR_LABEL } from '@/lib/dictation-game/library';

type ScriptureVolumeSelectorProps = {
  volumes: readonly DictationGameLibraryVolumeView[];
  selected: number;
  onSelect: (volumeNumber: number) => void;
};

export function ScriptureVolumeSelector({
  volumes,
  selected,
  onSelect,
}: ScriptureVolumeSelectorProps) {
  return (
    <ToggleGroup
      aria-label={DICTATION_GAME_LIBRARY_VOLUME_SELECTOR_LABEL}
      className="comic-shadow-sm w-full min-w-0 rounded-lg border-2 border-foreground bg-card p-0.5"
      onValueChange={(values) => {
        // Pressing the chosen quyển again would clear the group; keep it.
        const next = Number(values[0]);
        if (Number.isInteger(next)) {
          onSelect(next);
        }
      }}
      value={[String(selected)]}
    >
      {volumes.map((volume) => (
        <ToggleGroupItem
          aria-label={
            volume.unlocked ? volume.label : `${volume.label}, chưa mở`
          }
          className="h-7 min-w-0 flex-1 gap-1 px-2 text-[11px] font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
          key={volume.number}
          value={String(volume.number)}
        >
          {volume.unlocked ? null : (
            <Lock aria-hidden="true" className="size-3 shrink-0" />
          )}
          <span className="truncate">{volume.label}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** What a locked quyển shows in either tab: its lock hint and nothing else. */
export function ScriptureVolumeLocked({ label }: { label: string }) {
  return (
    <div
      className="flex flex-col items-center gap-2 rounded-md border-2 border-dashed border-foreground/40 bg-card/60 px-3 py-6 text-center"
      role="status"
    >
      <Lock aria-hidden="true" className="size-6 text-muted-foreground" />
      <p className="text-xs leading-snug font-black">{label}</p>
    </div>
  );
}
