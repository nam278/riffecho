import { useEffect, useState } from 'react';

import { ChevronDown } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  type SelectPortalContainer,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Toggle } from '@/components/ui/toggle';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  PAGE_SUBTITLE_OPACITY_MAX,
  PAGE_SUBTITLE_OPACITY_MIN,
  PAGE_SUBTITLE_SHADOW_MAX,
  PAGE_SUBTITLE_SHADOW_MIN,
  PAGE_SUBTITLE_SIZE_MAX,
  PAGE_SUBTITLE_SIZE_MIN,
  PAGE_SUBTITLE_WEIGHT_MAX,
  PAGE_SUBTITLE_WEIGHT_MIN,
  isPageSubtitleEdgeStyle,
  isPageSubtitleFontFamily,
  resolvePageSubtitleStyle,
  type PageSubtitleResolvedTheme,
  type PageSubtitleStyle,
  type PageSubtitleSurface,
} from '@/lib/page-subtitle-style';

import {
  PAGE_SUBTITLE_AUTO_BACKGROUND_HINT,
  PAGE_SUBTITLE_CUSTOM_BACKGROUND_HINT,
  PAGE_SUBTITLE_CUSTOM_MODE_OPTIONS,
  PAGE_SUBTITLE_EDGE_HINT,
  PAGE_SUBTITLE_EDGE_OPTIONS,
  PAGE_SUBTITLE_FONT_OPTIONS,
  PAGE_SUBTITLE_LINE_LABELS,
  PAGE_SUBTITLE_OPACITY_STEP,
  PAGE_SUBTITLE_SHADOW_STEP,
  PAGE_SUBTITLE_SIZE_STEP,
  PAGE_SUBTITLE_WEIGHT_STEP,
  lineColorMode,
  lineShadowMode,
  normalizePageSubtitleHexDraft,
  pageSubtitleFontHint,
  patchBackground,
  patchLineStyle,
  resolveLineEdge,
  resetLineStyle,
  setBackgroundMode,
  setLineColorMode,
  setLineEdge,
  setLineShadowMode,
  type PageSubtitleCustomMode,
  type PageSubtitleLineId,
} from '@/lib/page-subtitle-settings';

const LINE_FONT_LABELS = new Map(
  PAGE_SUBTITLE_FONT_OPTIONS.map((option) => [option.value, option.label]),
);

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

function ModeGroup({
  ariaLabel,
  value,
  onChange,
}: {
  ariaLabel: string;
  value: PageSubtitleCustomMode;
  onChange: (mode: PageSubtitleCustomMode) => void;
}) {
  return (
    <ToggleGroup
      aria-label={ariaLabel}
      className="w-full rounded-lg border-2 border-foreground bg-muted/50 p-0.5"
      onValueChange={(values) => {
        const next = values[0];
        if (next === 'auto' || next === 'custom') {
          onChange(next);
        }
      }}
      value={[value]}
    >
      {PAGE_SUBTITLE_CUSTOM_MODE_OPTIONS.map((option) => (
        <ToggleGroupItem
          className="h-6 flex-1 rounded-md px-1 text-[11px] font-black tracking-[0.06em] uppercase data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
          key={option.value}
          value={option.value}
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/**
 * One stacked EN/VI card. Font, weight, italic, colour, size, edge and edge
 * intensity all patch the full style; colour mode flips seed the current
 * resolved value so the live preview does not jump. Shared by the YouTube
 * page-subtitle style and the independent external-subtitle style; `label`
 * lets the external settings call the same two line styles primary/secondary.
 */
export function PageSubtitleLineCard({
  line,
  style,
  surface,
  theme,
  onStyleChange,
  label = PAGE_SUBTITLE_LINE_LABELS[line],
  resetDefaults,
  portalContainer,
  onSelectOpenChange,
}: {
  line: PageSubtitleLineId;
  style: PageSubtitleStyle;
  surface: PageSubtitleSurface;
  theme: PageSubtitleResolvedTheme;
  onStyleChange: (style: PageSubtitleStyle) => void;
  label?: string;
  /** Per-line reset target; page defaults 100%, external defaults 125%. */
  resetDefaults?: () => PageSubtitleStyle;
  /** Shadow-root hosts pass their own portal target so menus stay styled. */
  portalContainer?: SelectPortalContainer;
  onSelectOpenChange?: (open: boolean) => void;
}) {
  const value = style[line];
  const colorMode = lineColorMode(value);
  const shadowMode = lineShadowMode(value);
  const fontHint = pageSubtitleFontHint(value.fontFamily);
  const fontLabel = LINE_FONT_LABELS.get(value.fontFamily) ?? value.fontFamily;
  const resolvedColor = resolvePageSubtitleStyle(style, surface, theme)[line]
    .color;
  const resolvedEdge = resolveLineEdge(style, line, surface, theme);
  const committedColor = value.color === 'auto' ? resolvedColor : value.color;
  const [hexDraft, setHexDraft] = useState(committedColor);

  // Respect commits from the mode group or native picker. A valid in-progress
  // draft stays as typed; an invalid draft is replaced once the committed
  // colour changes elsewhere.
  useEffect(() => {
    setHexDraft((current) => {
      const normalized = normalizePageSubtitleHexDraft(current);
      return normalized === committedColor ? current : committedColor;
    });
  }, [committedColor]);

  const commitColor = (raw: string) => {
    setHexDraft(raw);
    const normalized = normalizePageSubtitleHexDraft(raw);
    if (normalized !== null && normalized !== value.color) {
      onStyleChange(patchLineStyle(style, line, { color: normalized }));
    }
  };

  return (
    <section aria-label={`Kiểu chữ ${label}`}>
      <details className="group rounded-lg border-2 border-foreground bg-card">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-black">{label}</span>
            <span className="block truncate text-[10px] font-bold text-muted-foreground">
              {fontLabel} · {value.fontWeight} ·{' '}
              {value.italic ? 'Nghiêng' : 'Thường'} · {value.sizePercent}%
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
              aria-label={`Khôi phục mặc định ${label}`}
              className="h-6 px-1.5 text-[11px]"
              onClick={() =>
                onStyleChange(resetLineStyle(style, line, resetDefaults))
              }
              size="xs"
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
              items={PAGE_SUBTITLE_FONT_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label,
              }))}
              onOpenChange={(open) => onSelectOpenChange?.(open)}
              onValueChange={(next) => {
                if (isPageSubtitleFontFamily(next)) {
                  onStyleChange(patchLineStyle(style, line, { fontFamily: next }));
                }
              }}
              value={value.fontFamily}
            >
              <SelectTrigger
                aria-label={`Phông chữ ${label}`}
                className="w-full border-2 border-foreground font-bold"
                size="sm"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent
                className="pointer-events-auto"
                portalContainer={portalContainer}
              >
                {PAGE_SUBTITLE_FONT_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {fontHint === null ? null : (
              <p className="text-[11px] leading-snug font-bold text-muted-foreground">
                {fontHint}
              </p>
            )}
          </div>

          <SliderField
            ariaLabel={`Độ đậm ${label}`}
            display={String(value.fontWeight)}
            label="Độ đậm"
            max={PAGE_SUBTITLE_WEIGHT_MAX}
            min={PAGE_SUBTITLE_WEIGHT_MIN}
            onChange={(fontWeight) =>
              onStyleChange(patchLineStyle(style, line, { fontWeight }))
            }
            step={PAGE_SUBTITLE_WEIGHT_STEP}
            value={value.fontWeight}
          />

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
              Nghiêng
            </span>
            <Toggle
              aria-label={`Chữ nghiêng ${label}`}
              className="h-6 rounded-md border-2 border-foreground px-2 text-[11px] font-black tracking-[0.08em] uppercase data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
              onPressedChange={(italic) =>
                onStyleChange(patchLineStyle(style, line, { italic }))
              }
              pressed={value.italic}
              size="sm"
              type="button"
            >
              Nghiêng
            </Toggle>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
              Màu chữ
            </span>
            <ModeGroup
              ariaLabel={`Màu chữ ${label}: tự động hoặc tuỳ chỉnh`}
              onChange={(mode) =>
                onStyleChange(
                  setLineColorMode(style, line, mode, surface, theme),
                )
              }
              value={colorMode}
            />
            {colorMode === 'custom' ? (
              <div className="mt-1 flex items-center gap-1.5">
                <input
                  aria-label={`Chọn màu ${label}`}
                  className="h-7 w-9 shrink-0 cursor-pointer rounded-md border-2 border-foreground bg-card p-0.5"
                  onChange={(event) => commitColor(event.target.value)}
                  type="color"
                  value={committedColor}
                />
                <Input
                  aria-label={`Mã màu hex ${label}`}
                  className="h-7 border-2 border-foreground font-mono text-xs font-bold"
                  maxLength={7}
                  onBlur={() => setHexDraft(committedColor)}
                  onChange={(event) => commitColor(event.target.value)}
                  spellCheck={false}
                  value={hexDraft}
                />
              </div>
            ) : null}
          </div>

          <SliderField
            ariaLabel={`Cỡ chữ ${label}`}
            display={`${value.sizePercent}%`}
            label="Cỡ chữ"
            max={PAGE_SUBTITLE_SIZE_MAX}
            min={PAGE_SUBTITLE_SIZE_MIN}
            onChange={(sizePercent) =>
              onStyleChange(patchLineStyle(style, line, { sizePercent }))
            }
            step={PAGE_SUBTITLE_SIZE_STEP}
            value={value.sizePercent}
          />

          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
              Kiểu viền
            </span>
            <Select
              items={PAGE_SUBTITLE_EDGE_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label,
              }))}
              onOpenChange={(open) => onSelectOpenChange?.(open)}
              onValueChange={(next) => {
                if (isPageSubtitleEdgeStyle(next)) {
                  onStyleChange(setLineEdge(style, line, next));
                }
              }}
              value={value.edge}
            >
              <SelectTrigger
                aria-label={`Kiểu viền ${label}`}
                className="w-full border-2 border-foreground font-bold"
                size="sm"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent
                className="pointer-events-auto"
                portalContainer={portalContainer}
              >
                {PAGE_SUBTITLE_EDGE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] leading-snug font-bold text-muted-foreground">
              {PAGE_SUBTITLE_EDGE_HINT}
            </p>
          </div>

          {resolvedEdge === 'none' ? null : (
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                Độ đậm viền
              </span>
              <ModeGroup
                ariaLabel={`Độ đậm viền ${label}: tự động hoặc tuỳ chỉnh`}
                onChange={(mode) =>
                  onStyleChange(setLineShadowMode(style, line, mode, surface))
                }
                value={shadowMode}
              />
              {shadowMode === 'custom' && typeof value.shadow === 'number' ? (
                <div className="mt-1">
                  <SliderField
                    ariaLabel={`Độ đậm viền ${label}`}
                    display={String(value.shadow)}
                    label="Độ đậm viền"
                    max={PAGE_SUBTITLE_SHADOW_MAX}
                    min={PAGE_SUBTITLE_SHADOW_MIN}
                    onChange={(shadow) =>
                      onStyleChange(patchLineStyle(style, line, { shadow }))
                    }
                    step={PAGE_SUBTITLE_SHADOW_STEP}
                    value={value.shadow}
                  />
                </div>
              ) : null}
            </div>
          )}
        </div>
      </details>
    </section>
  );
}

/**
 * Shared background for both surfaces. Auto keeps the v1.16 look; custom
 * stores a colour/opacity pair that survives a trip through auto. The
 * resolver turns it into rgba and hides the row border.
 */
export function PageSubtitleBackgroundCard({
  style,
  onStyleChange,
}: {
  style: PageSubtitleStyle;
  onStyleChange: (style: PageSubtitleStyle) => void;
}) {
  const background = style.background;
  const custom = background.mode === 'custom';

  const summary = custom
    ? `Tuỳ chỉnh · ${background.color.toUpperCase()} · ${background.opacity}%`
    : 'Tự động theo theme';

  return (
    <section aria-label="Nền phụ đề">
      <details className="group rounded-lg border-2 border-foreground bg-card">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-black">Nền</span>
            <span className="block truncate text-[10px] font-bold text-muted-foreground">
              {summary}
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="flex flex-col gap-2.5 border-t-2 border-foreground/10 px-3 pt-3 pb-3">
          <ModeGroup
            ariaLabel="Nền: tự động hoặc tuỳ chỉnh"
            onChange={(mode) => onStyleChange(setBackgroundMode(style, mode))}
            value={background.mode}
          />

          {custom ? (
            <>
              <div className="flex items-center gap-1.5">
                <input
                  aria-label="Chọn màu nền"
                  className="h-7 w-9 shrink-0 cursor-pointer rounded-md border-2 border-foreground bg-card p-0.5"
                  onChange={(event) =>
                    onStyleChange(
                      patchBackground(style, { color: event.target.value }),
                    )
                  }
                  type="color"
                  value={background.color}
                />
                <span className="font-mono text-xs font-bold">
                  {background.color.toUpperCase()}
                </span>
              </div>

              <SliderField
                ariaLabel="Độ mờ nền"
                display={`${background.opacity}%`}
                label="Độ mờ"
                max={PAGE_SUBTITLE_OPACITY_MAX}
                min={PAGE_SUBTITLE_OPACITY_MIN}
                onChange={(opacity) =>
                  onStyleChange(patchBackground(style, { opacity }))
                }
                step={PAGE_SUBTITLE_OPACITY_STEP}
                value={background.opacity}
              />
            </>
          ) : null}

          <p className="text-[11px] leading-snug font-bold text-muted-foreground">
            {custom
              ? PAGE_SUBTITLE_CUSTOM_BACKGROUND_HINT
              : PAGE_SUBTITLE_AUTO_BACKGROUND_HINT}
          </p>
        </div>
      </details>
    </section>
  );
}
