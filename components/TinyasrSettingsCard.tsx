import { Download, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { PreferenceToggle } from '@/components/PreferenceToggle';
import type { TinyasrSettingsView } from '@/lib/tinyasr/view';

export type TinyasrSettingsCardProps = {
  view: TinyasrSettingsView;
  checked: boolean;
  onChange: (checked: boolean) => void;
  onDownload: () => void;
  onRemove: () => void;
};

/** The optional TinyASR card of Settings → Luyện tập in both apps. */
export function TinyasrSettingsCard({
  view,
  checked,
  onChange,
  onDownload,
  onRemove,
}: TinyasrSettingsCardProps) {
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p className="text-[11px] font-black tracking-[0.08em] uppercase">
          {view.title}
        </p>
        <Badge
          className="border-2 border-foreground bg-secondary text-[11px] font-black text-secondary-foreground"
          variant="secondary"
        >
          {view.badge}
        </Badge>
      </div>
      <PreferenceToggle
        checked={checked}
        disabled={view.toggleDisabled}
        hint={view.toggleHint}
        label={view.toggleLabel}
        onChange={onChange}
      />
      <p className="text-[11px] leading-snug font-bold text-muted-foreground">
        {view.hint}
      </p>
      {view.showProgress ? (
        <Progress
          aria-label="Tiến độ tải model TinyASR"
          className="gap-1"
          value={view.progress * 100}
        />
      ) : null}
      {view.error !== null ? (
        <p
          className="text-[11px] leading-snug font-bold text-destructive"
          role="alert"
        >
          {view.error}
        </p>
      ) : null}
      {view.showDownload ? (
        <Button
          className="h-8 w-full text-[11px] font-black tracking-[0.08em] uppercase"
          onClick={onDownload}
          type="button"
          variant="outline"
        >
          <Download aria-hidden="true" />
          {view.downloadLabel}
        </Button>
      ) : null}
      {view.showRemove ? (
        <Button
          className="h-8 w-full text-[11px] font-black tracking-[0.08em] uppercase"
          onClick={onRemove}
          type="button"
          variant="outline"
        >
          <Trash2 aria-hidden="true" />
          Xoá model TinyASR
        </Button>
      ) : null}
      <p className="text-[10px] leading-snug font-bold text-muted-foreground">
        {view.license}
      </p>
    </div>
  );
}
