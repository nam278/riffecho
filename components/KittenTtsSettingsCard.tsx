import { Download, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { KITTEN_TTS_VOICES, resolveKittenTtsVoice } from '@/lib/kitten-tts/core';
import type { KittenTtsSettingsView } from '@/lib/kitten-tts/view';
import { cn } from '@/lib/utils';

const VOICE_ITEMS = KITTEN_TTS_VOICES.map((voice) => ({
  value: voice,
  label: voice,
}));

export type KittenTtsSettingsCardProps = {
  view: KittenTtsSettingsView;
  /** Stored Kitten voice; unknown values resolve to Eleanor. */
  voice: string;
  onVoiceChange: (voice: string) => void;
  /** Mobile's 44pt minimum selects (shared card, opt-in). */
  largeTarget?: boolean;
  onDownload: () => void;
  onRemove: () => void;
};

/**
 * Optional on-device Kitten TTS model card in Settings → Luyện tập, shared
 * by the extension and mobile. The model is not bundled; downloading starts
 * only from this button and the model is removable.
 */
export function KittenTtsSettingsCard({
  view,
  voice,
  onVoiceChange,
  largeTarget = false,
  onDownload,
  onRemove,
}: KittenTtsSettingsCardProps) {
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
      <p className="text-[11px] leading-snug font-bold text-muted-foreground">
        {view.hint}
      </p>
      <div className="flex flex-col gap-1">
        <Label
          className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase"
          htmlFor="kitten-tts-voice"
        >
          Giọng đọc Kitten
        </Label>
        <Select
          items={VOICE_ITEMS}
          onValueChange={(value) => {
            if (typeof value === 'string') {
              onVoiceChange(resolveKittenTtsVoice(value));
            }
          }}
          value={resolveKittenTtsVoice(voice)}
        >
          <SelectTrigger
            aria-label="Giọng đọc Kitten"
            className={cn(
              'w-full border-2 border-foreground font-bold',
              largeTarget && 'min-h-11',
            )}
            id="kitten-tts-voice"
            size={largeTarget ? undefined : 'sm'}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {KITTEN_TTS_VOICES.map((item) => (
              <SelectItem
                className={largeTarget ? 'min-h-11' : undefined}
                key={item}
                value={item}
              >
                {item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {view.showProgress ? (
        <Progress
          aria-label="Tiến độ tải model Kitten"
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
          Xoá model Kitten
        </Button>
      ) : null}
      <p className="text-[10px] leading-snug font-bold text-muted-foreground">
        {view.license}
      </p>
    </div>
  );
}
