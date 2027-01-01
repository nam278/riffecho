/**
 * Settings → Hiển thị → Phụ đề (mobile, owner requests 2026-12-15 and
 * 2027-01-01): the Xem subtitle switch, placement (above the video or
 * the row under it) and full visual style, matching the extension's
 * Hiển thị tab → Phụ đề group. Pure labels, bounds and style patches come from the shared
 * `lib/page-subtitle-settings` module; the live surfaces and this preview
 * both resolve through `resolveMobilePageSubtitleStyle` (the shared resolver
 * plus the app-token override for the automatic below row), and the auto →
 * custom colour flip seeds that row's concrete app ink.
 */
import { useEffect, useState, type CSSProperties } from 'react';

import { ChevronDown } from 'lucide-react';

import { Button } from '@riff/components/ui/button';
import { Input } from '@riff/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@riff/components/ui/select';
import { Slider } from '@riff/components/ui/slider';
import { Toggle } from '@riff/components/ui/toggle';
import { ToggleGroup, ToggleGroupItem } from '@riff/components/ui/toggle-group';
import {
  PAGE_SUBTITLE_OPACITY_MAX,
  PAGE_SUBTITLE_OPACITY_MIN,
  PAGE_SUBTITLE_OVERLAY_VI_OPACITY,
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
} from '@riff/lib/page-subtitle-style';
import {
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
  pageSubtitlePreviewBorderColor,
  patchBackground,
  patchLineStyle,
  resetLineStyle,
  resetPageSubtitleStyle,
  resolveLineEdge,
  setBackgroundMode,
  setLineEdge,
  setLineShadowMode,
  type PageSubtitleCustomMode,
  type PageSubtitleLineId,
} from '@riff/lib/page-subtitle-settings';

import { PreferenceToggle } from '@riff/components/PreferenceToggle';
import {
  MOBILE_BELOW_SUBTITLE_BASE_PX,
  MOBILE_SUBTITLE_BASE_PX,
  mobileSetLineColorMode,
  resolveMobilePageSubtitleStyle,
} from '@/state/subtitle-overlay';

const SAMPLE_EN = 'The early bird catches the worm.';
const SAMPLE_VI = 'Chim dậy sớm bắt được sâu.';

const MOBILE_AUTO_BACKGROUND_HINT =
  'Tự động: overlay trong suốt, thanh dưới theo nền app.';

const LINE_FONT_LABELS = new Map(
  PAGE_SUBTITLE_FONT_OPTIONS.map((option) => [option.value, option.label]),
);

const SURFACE_HINTS: Record<PageSubtitleSurface, string> = {
  below: 'Thanh riêng ngay dưới khung video, theo nền và theme app.',
  'in-video': 'Nằm trên khung video, vẫn hiện khi xem toàn màn hình.',
};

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
          className="min-h-11 flex-1 rounded-md px-1 text-xs font-black tracking-[0.06em] uppercase data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
          key={option.value}
          value={option.value}
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function previewLineStyle(
  resolved: ReturnType<typeof resolvePageSubtitleStyle>,
  line: PageSubtitleLineId,
  sizeScale: number,
  surface: PageSubtitleSurface,
): CSSProperties {
  const value = resolved[line];
  const base =
    surface === 'below'
      ? MOBILE_BELOW_SUBTITLE_BASE_PX[line]
      : MOBILE_SUBTITLE_BASE_PX[line];
  return {
    color: value.color,
    fontFamily: value.fontFamily,
    fontWeight: value.fontWeight,
    fontStyle: value.fontStyle,
    fontSize: `${Math.round(base * sizeScale * 100) / 100}px`,
    lineHeight:
      surface === 'below' ? (line === 'en' ? 1.45 : 1.4) : 1.4,
    textShadow: value.textShadow,
    fontSynthesis: 'weight style',
    ...(surface === 'in-video' && line === 'vi'
      ? { opacity: PAGE_SUBTITLE_OVERLAY_VI_OPACITY }
      : {}),
  };
}

function SubtitlePreview({
  style,
  theme,
  surface,
}: {
  style: PageSubtitleStyle;
  theme: PageSubtitleResolvedTheme;
  surface: PageSubtitleSurface;
}) {
  const resolved = resolveMobilePageSubtitleStyle(style, surface, theme);
  const en = (
    <p
      className="m-0"
      style={previewLineStyle(resolved, 'en', resolved.en.sizeScale, surface)}
    >
      {SAMPLE_EN}
    </p>
  );
  const vi = (
    <p
      className="m-0 mt-0.5"
      style={previewLineStyle(resolved, 'vi', resolved.vi.sizeScale, surface)}
    >
      {SAMPLE_VI}
    </p>
  );
  const mockVideo = (
    <div
      className="flex min-h-24 flex-col justify-end pt-10"
      style={{
        background:
          'linear-gradient(160deg, #334155 0%, #1e293b 45%, #0f172a 100%)',
      }}
    />
  );
  if (surface === 'in-video') {
    return (
      <div
        aria-label="Xem trước phụ đề trong video"
        className="overflow-hidden rounded-lg border-2 border-foreground"
        role="img"
      >
        <div className="flex min-h-36 flex-col justify-end">
          {mockVideo}
          <div
            className="px-3 pb-1 text-center"
            style={{ background: resolved.background.background }}
          >
            {en}
            {vi}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div
      aria-label="Xem trước thanh phụ đề dưới video"
      className="overflow-hidden rounded-lg border-2 border-foreground bg-background"
      data-skin-surface=""
      role="img"
      style={{
        backgroundImage:
          'radial-gradient(color-mix(in oklch, var(--foreground) 10%, transparent) 0.7px, transparent 0.7px)',
        backgroundSize: '8px 8px',
      }}
    >
      {mockVideo}
      <div
        className="px-3 py-2 text-center"
        style={{
          background: resolved.background.background,
          borderBottom: `1px solid ${pageSubtitlePreviewBorderColor(
            resolved.background.borderColor,
            theme,
          )}`,
        }}
      >
        {en}
        {vi}
      </div>
    </div>
  );
}

/**
 * One stacked EN/VI card. Font, weight, italic, colour, size, edge and edge
 * intensity all patch the full style; colour mode flips seed the current
 * resolved value so the live preview does not jump.
 */
function PageSubtitleLineCard({
  line,
  style,
  surface,
  theme,
  onStyleChange,
}: {
  line: PageSubtitleLineId;
  style: PageSubtitleStyle;
  surface: PageSubtitleSurface;
  theme: PageSubtitleResolvedTheme;
  onStyleChange: (style: PageSubtitleStyle) => void;
}) {
  const label = PAGE_SUBTITLE_LINE_LABELS[line];
  const value = style[line];
  const colorMode = lineColorMode(value);
  const shadowMode = lineShadowMode(value);
  const fontHint = pageSubtitleFontHint(value.fontFamily);
  const resolvedColor = resolveMobilePageSubtitleStyle(style, surface, theme)[
    line
  ].color;
  const resolvedEdge = resolveLineEdge(style, line, surface, theme);
  const fontLabel = LINE_FONT_LABELS.get(value.fontFamily) ?? value.fontFamily;
  const committedColor = value.color === 'auto' ? resolvedColor : value.color;
  const [hexDraft, setHexDraft] = useState(committedColor);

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
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3 py-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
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
              className="min-h-11 px-2 text-[11px]"
              onClick={() => onStyleChange(resetLineStyle(style, line))}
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
              items={PAGE_SUBTITLE_FONT_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label,
              }))}
              onValueChange={(next) => {
                if (isPageSubtitleFontFamily(next)) {
                  onStyleChange(patchLineStyle(style, line, { fontFamily: next }));
                }
              }}
              value={value.fontFamily}
            >
              <SelectTrigger
                aria-label={`Phông chữ ${label}`}
                className="min-h-11 w-full border-2 border-foreground text-sm font-bold"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SUBTITLE_FONT_OPTIONS.map((option) => (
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
            {fontHint === null ? null : (
              <p className="text-[10px] leading-snug font-bold text-muted-foreground">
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
              className="min-h-11 rounded-md border-2 border-foreground px-3 text-[11px] font-black tracking-[0.08em] uppercase data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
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
                  mobileSetLineColorMode(style, line, mode, surface, theme),
                )
              }
              value={colorMode}
            />
            {colorMode === 'custom' ? (
              <div className="mt-1 flex items-center gap-1.5">
                <input
                  aria-label={`Chọn màu ${label}`}
                  className="h-11 w-12 shrink-0 cursor-pointer rounded-md border-2 border-foreground bg-card p-0.5"
                  onChange={(event) => commitColor(event.target.value)}
                  type="color"
                  value={committedColor}
                />
                <Input
                  aria-label={`Mã màu hex ${label}`}
                  className="h-11 border-2 border-foreground font-mono text-sm font-bold"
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
              onValueChange={(next) => {
                if (isPageSubtitleEdgeStyle(next)) {
                  onStyleChange(setLineEdge(style, line, next));
                }
              }}
              value={value.edge}
            >
              <SelectTrigger
                aria-label={`Kiểu viền ${label}`}
                className="min-h-11 w-full border-2 border-foreground text-sm font-bold"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SUBTITLE_EDGE_OPTIONS.map((option) => (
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
            <p className="text-[10px] leading-snug font-bold text-muted-foreground">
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

function PageSubtitleBackgroundCard({
  style,
  onStyleChange,
}: {
  style: PageSubtitleStyle;
  onStyleChange: (style: PageSubtitleStyle) => void;
}) {
  const background = style.background;
  const custom = background.mode === 'custom';

  return (
    <section aria-label="Nền phụ đề">
      <details className="group rounded-lg border-2 border-foreground bg-card">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3 py-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-black">Nền</span>
            <span className="block truncate text-[10px] font-bold text-muted-foreground">
              {custom
                ? `Tuỳ chỉnh · ${background.color.toUpperCase()} · ${background.opacity}%`
                : 'Tự động theo theme'}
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
                  className="h-11 w-12 shrink-0 cursor-pointer rounded-md border-2 border-foreground bg-card p-0.5"
                  onChange={(event) =>
                    onStyleChange(
                      patchBackground(style, { color: event.target.value }),
                    )
                  }
                  type="color"
                  value={background.color}
                />
                <span className="font-mono text-sm font-bold">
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

          <p className="text-[10px] leading-snug font-bold text-muted-foreground">
            {custom
              ? PAGE_SUBTITLE_CUSTOM_BACKGROUND_HINT
              : MOBILE_AUTO_BACKGROUND_HINT}
          </p>
        </div>
      </details>
    </section>
  );
}

export function PageSubtitleSettings({
  style,
  theme,
  pageSubtitle,
  pageSubtitleInVideo,
  onPageSubtitleChange,
  onPageSubtitleInVideoChange,
  onStyleChange,
}: {
  style: PageSubtitleStyle;
  theme: PageSubtitleResolvedTheme;
  pageSubtitle: boolean;
  pageSubtitleInVideo: boolean;
  onPageSubtitleChange: (enabled: boolean) => void;
  onPageSubtitleInVideoChange: (inVideo: boolean) => void;
  onStyleChange: (style: PageSubtitleStyle) => void;
}) {
  const surface: PageSubtitleSurface = pageSubtitleInVideo
    ? 'in-video'
    : 'below';
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
          Xem trước
        </span>
        <SubtitlePreview style={style} surface={surface} theme={theme} />
        <p className="text-[10px] leading-snug font-bold text-muted-foreground">
          {SURFACE_HINTS[surface]}
        </p>
      </div>

      <PreferenceToggle
        checked={pageSubtitle}
        hint="Hiện câu đang phát (EN + VI khi bật dịch) ở chế độ Xem; tự ẩn khi quảng cáo hoặc không có câu."
        label="Phụ đề ở Xem"
        onChange={onPageSubtitleChange}
      />

      {pageSubtitle ? (
        <div className="flex flex-col gap-1.5 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2.5">
          <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
            Vị trí
          </span>
          <ToggleGroup
            aria-label="Vị trí phụ đề"
            className="w-full rounded-lg border-2 border-foreground bg-card p-0.5"
            onValueChange={(values) => {
              const next = values[0];
              if (next === 'in-video' || next === 'below') {
                onPageSubtitleInVideoChange(next === 'in-video');
              }
            }}
            value={[surface]}
          >
            <ToggleGroupItem
              className="min-h-11 flex-1 rounded-md px-1 text-xs font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
              value="in-video"
            >
              Trong video
            </ToggleGroupItem>
            <ToggleGroupItem
              className="min-h-11 flex-1 rounded-md px-1 text-xs font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
              value="below"
            >
              Dưới video
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
          Kiểu chữ và nền
        </span>
        <PageSubtitleLineCard
          line="en"
          onStyleChange={onStyleChange}
          style={style}
          surface={surface}
          theme={theme}
        />
        <PageSubtitleLineCard
          line="vi"
          onStyleChange={onStyleChange}
          style={style}
          surface={surface}
          theme={theme}
        />
        <PageSubtitleBackgroundCard
          onStyleChange={onStyleChange}
          style={style}
        />
      </div>

      <div className="flex flex-col gap-1">
        <Button
          className="min-h-11 self-end px-3 text-xs"
          onClick={() => onStyleChange(resetPageSubtitleStyle())}
          type="button"
          variant="outline"
        >
          Khôi phục tất cả
        </Button>
        <p className="text-right text-[10px] leading-snug font-bold text-muted-foreground">
          Đưa EN, VI và nền về mặc định; không đổi bật/tắt hay vị trí phụ đề.
        </p>
      </div>
    </div>
  );
}
