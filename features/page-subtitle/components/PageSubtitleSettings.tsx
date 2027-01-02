import { PreferenceToggle } from '@/components/PreferenceToggle';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  resetPageSubtitleStyle,
  type PageSubtitleLineId,
} from '@/lib/page-subtitle-settings';
import type {
  PageSubtitleResolvedTheme,
  PageSubtitleStyle,
  PageSubtitleSurface,
} from '@/lib/page-subtitle-style';

import {
  PageSubtitleBackgroundCard,
  PageSubtitleLineCard,
} from './PageSubtitleStyleCards';
import { PageSubtitlePreview } from './PageSubtitlePreview';

const SURFACE_HINTS: Record<PageSubtitleSurface, string> = {
  below: 'Thanh riêng ngay dưới khung video, theo theme Sáng/Tối.',
  'in-video': 'Nằm trên khung video, vẫn hiện khi xem toàn màn hình.',
};

type PageSubtitleSettingsProps = {
  style: PageSubtitleStyle;
  theme: PageSubtitleResolvedTheme;
  pageSubtitle: boolean;
  onPageSubtitleChange: (enabled: boolean) => void;
  pageSubtitleInVideo: boolean;
  onPageSubtitleInVideoChange: (inVideo: boolean) => void;
  onStyleChange: (style: PageSubtitleStyle) => void;
};

/**
 * Settings → Hiển thị → Phụ đề (YouTube). Presentational: the panel owns the
 * debounced style preference, this group only renders the preview and
 * patches full styles. Line/background cards are shared with the external
 * subtitle style controls.
 */
export function PageSubtitleSettings({
  style,
  theme,
  pageSubtitle,
  onPageSubtitleChange,
  pageSubtitleInVideo,
  onPageSubtitleInVideoChange,
  onStyleChange,
}: PageSubtitleSettingsProps) {
  const surface: PageSubtitleSurface = pageSubtitleInVideo
    ? 'in-video'
    : 'below';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
          Xem trước
        </span>
        <PageSubtitlePreview style={style} surface={surface} theme={theme} />
        <p className="text-[11px] leading-snug font-bold text-muted-foreground">
          {SURFACE_HINTS[surface]}
        </p>
      </div>

      <PreferenceToggle
        checked={pageSubtitle}
        hint="Hiện câu đang phát (EN + VI nếu bật dịch) trên trang YouTube, cả khi panel đóng. Chọn chữ trên thanh để tra."
        label="Phụ đề trên trang"
        onChange={onPageSubtitleChange}
      />

      {pageSubtitle ? (
        <div className="flex flex-col gap-1.5 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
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
              className="h-7 flex-1 rounded-md px-1 text-[11px] font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
              value="in-video"
            >
              Trong video
            </ToggleGroupItem>
            <ToggleGroupItem
              className="h-7 flex-1 rounded-md px-1 text-[11px] font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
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
        {(['en', 'vi'] as PageSubtitleLineId[]).map((line) => (
          <PageSubtitleLineCard
            key={line}
            line={line}
            onStyleChange={onStyleChange}
            style={style}
            surface={surface}
            theme={theme}
          />
        ))}

        <PageSubtitleBackgroundCard
          onStyleChange={onStyleChange}
          style={style}
        />
      </div>

      <div className="flex flex-col gap-1">
        <Button
          className="self-end"
          onClick={() => onStyleChange(resetPageSubtitleStyle())}
          size="xs"
          type="button"
          variant="outline"
        >
          Khôi phục tất cả
        </Button>
        <p className="text-right text-[11px] leading-snug font-bold text-muted-foreground">
          Đưa EN, VI và nền về mặc định; không đổi bật/tắt hay vị trí phụ đề.
        </p>
      </div>
    </div>
  );
}
