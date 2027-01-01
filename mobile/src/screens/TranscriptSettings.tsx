/**
 * Settings → Hiển thị → Transcript (mobile, owner request 2027-01-02):
 * font family, weight, italic and size for the English sentence and its
 * Vietnamese translation, using the same pure model as the extension.
 * Colours stay token-driven so the active/inactive contrast rules remain
 * shared; values patch the full `Settings.transcriptStyle` immediately.
 */
import { ChevronDown } from 'lucide-react';

import { Button } from '@riff/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@riff/components/ui/select';
import { Slider } from '@riff/components/ui/slider';
import { Toggle } from '@riff/components/ui/toggle';
import {
  TRANSCRIPT_FONT_HINT,
  TRANSCRIPT_FONT_OPTIONS,
  TRANSCRIPT_LINE_LABELS,
  TRANSCRIPT_RESET_ALL_HINT,
  TRANSCRIPT_SIZE_STEP,
  TRANSCRIPT_WEIGHT_STEP,
  patchTranscriptLine,
  resetTranscriptLine,
  resetTranscriptStyle,
  transcriptLineSummary,
  type TranscriptLineId,
} from '@riff/lib/transcript-settings';
import {
  TRANSCRIPT_SIZE_MAX,
  TRANSCRIPT_SIZE_MIN,
  TRANSCRIPT_WEIGHT_MAX,
  TRANSCRIPT_WEIGHT_MIN,
  transcriptLineCss,
  type TranscriptLineStyle,
  type TranscriptStyle,
} from '@riff/lib/transcript-style';

const SAMPLE_EN = 'The early bird catches the worm.';
const SAMPLE_VI = 'Chim dậy sớm bắt được sâu.';

function firstSliderValue(value: number | readonly number[]): number | null {
  if (typeof value === 'number') {
    return value;
  }
  const first = value[0];
  return typeof first === 'number' ? first : null;
}

function SliderField({
  label,
  ariaLabel,
  display,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  ariaLabel: string;
  display: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
          {label}
        </span>
        <span className="rounded-md border-2 border-foreground bg-card px-1.5 py-0.5 font-mono text-[11px] font-bold">
          {display}
        </span>
      </div>
      <Slider
        aria-label={ariaLabel}
        className="py-2 [&_[data-slot=slider-thumb]]:size-6 [&_[data-slot=slider-thumb]]:after:-inset-2.5"
        max={max}
        min={min}
        onValueChange={(next) => {
          const parsed = firstSliderValue(next);
          if (parsed !== null) {
            onChange(parsed);
          }
        }}
        step={step}
        value={[value]}
      />
    </div>
  );
}

function TranscriptPreview({ style }: { style: TranscriptStyle }) {
  return (
    <div
      aria-label="Xem trước kiểu chữ transcript"
      className="rounded-lg border-2 border-foreground bg-card p-2.5"
      role="img"
    >
      <div className="flex w-full items-start gap-2.5 rounded-lg border-2 border-foreground bg-secondary/70 px-2.5 py-2 text-left dark:bg-secondary/20">
        <span className="min-w-0 flex-1">
          <span
            className="block leading-snug text-foreground"
            data-transcript-preview="en"
            style={transcriptLineCss(style.en, 16)}
          >
            {SAMPLE_EN}
          </span>
          <span
            className="mt-0.5 block leading-snug text-foreground/75 dark:text-foreground/85"
            data-transcript-preview="vi"
            lang="vi"
            style={transcriptLineCss(style.vi, 14)}
          >
            {SAMPLE_VI}
          </span>
        </span>
      </div>
    </div>
  );
}

function TranscriptLineCard({
  line,
  style,
  onStyleChange,
}: {
  line: TranscriptLineId;
  style: TranscriptStyle;
  onStyleChange: (style: TranscriptStyle) => void;
}) {
  const label = TRANSCRIPT_LINE_LABELS[line];
  const value: TranscriptLineStyle = style[line];
  const fontHint = TRANSCRIPT_FONT_HINT(value.fontFamily);

  return (
    <section aria-label={`Kiểu chữ transcript ${label}`}>
      <details className="group rounded-lg border-2 border-foreground bg-card">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3 py-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-black">{label}</span>
            <span className="block truncate text-[10px] font-bold text-muted-foreground">
              {transcriptLineSummary(value)}
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="flex flex-col gap-2.5 border-t-2 border-foreground/10 px-3 pt-3 pb-3">
          <div className="flex justify-end">
            <Button
              aria-label={`Khôi phục mặc định transcript ${label}`}
              className="min-h-11 px-2 text-[11px]"
              onClick={() => onStyleChange(resetTranscriptLine(style, line))}
              size="sm"
              type="button"
              variant="outline"
            >
              Khôi phục mặc định
            </Button>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
              Phông chữ
            </span>
            <Select
              items={TRANSCRIPT_FONT_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label,
              }))}
              onValueChange={(next) => {
                const option = TRANSCRIPT_FONT_OPTIONS.find(
                  (entry) => entry.value === next,
                );
                if (option !== undefined) {
                  onStyleChange(
                    patchTranscriptLine(style, line, {
                      fontFamily: option.value,
                    }),
                  );
                }
              }}
              value={value.fontFamily}
            >
              <SelectTrigger
                aria-label={`Phông chữ transcript ${label}`}
                className="min-h-11 w-full border-2 border-foreground text-sm font-bold"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TRANSCRIPT_FONT_OPTIONS.map((option) => (
                  <SelectItem
                    className="min-h-11 items-center"
                    key={option.value}
                    value={option.value}
                  >
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {/* Bangers only has one real face; show the shared hint. */}
            {fontHint === null ? null : (
              <p className="text-[10px] leading-snug font-bold text-muted-foreground">
                {fontHint}
              </p>
            )}
          </div>

          <SliderField
            ariaLabel={`Độ đậm transcript ${label}`}
            display={String(value.fontWeight)}
            label="Độ đậm"
            max={TRANSCRIPT_WEIGHT_MAX}
            min={TRANSCRIPT_WEIGHT_MIN}
            onChange={(fontWeight) =>
              onStyleChange(patchTranscriptLine(style, line, { fontWeight }))
            }
            step={TRANSCRIPT_WEIGHT_STEP}
            value={value.fontWeight}
          />

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
              Nghiêng
            </span>
            <Toggle
              aria-label={`Chữ nghiêng transcript ${label}`}
              className="min-h-11 rounded-md border-2 border-foreground px-3 text-[11px] font-black tracking-[0.08em] uppercase data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
              onPressedChange={(italic) =>
                onStyleChange(patchTranscriptLine(style, line, { italic }))
              }
              pressed={value.italic}
              size="sm"
              type="button"
            >
              Nghiêng
            </Toggle>
          </div>

          <SliderField
            ariaLabel={`Cỡ chữ transcript ${label}`}
            display={`${value.sizePercent}%`}
            label="Cỡ chữ"
            max={TRANSCRIPT_SIZE_MAX}
            min={TRANSCRIPT_SIZE_MIN}
            onChange={(sizePercent) =>
              onStyleChange(
                patchTranscriptLine(style, line, { sizePercent }),
              )
            }
            step={TRANSCRIPT_SIZE_STEP}
            value={value.sizePercent}
          />
        </div>
      </details>
    </section>
  );
}

export function TranscriptSettings({
  style,
  onStyleChange,
}: {
  style: TranscriptStyle;
  onStyleChange: (style: TranscriptStyle) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
          Xem trước
        </span>
        <TranscriptPreview style={style} />
        <p className="text-[10px] leading-snug font-bold text-muted-foreground">
          Áp cho câu tiếng Anh và bản dịch tiếng Việt trong danh sách câu. Màu
          chữ tự động theo theme và trạng thái đang phát.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
          Kiểu chữ
        </span>
        <TranscriptLineCard
          line="en"
          onStyleChange={onStyleChange}
          style={style}
        />
        <TranscriptLineCard
          line="vi"
          onStyleChange={onStyleChange}
          style={style}
        />
      </div>

      <div className="flex flex-col gap-1">
        <Button
          className="min-h-11 self-end px-3 text-xs"
          onClick={() => onStyleChange(resetTranscriptStyle())}
          type="button"
          variant="outline"
        >
          Khôi phục tất cả
        </Button>
        <p className="text-right text-[10px] leading-snug font-bold text-muted-foreground">
          {TRANSCRIPT_RESET_ALL_HINT}
        </p>
      </div>
    </div>
  );
}
