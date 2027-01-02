/**
 * In-popover external-subtitle settings view (#287).
 *
 * The owner asked for all external-subtitle controls to live in the popover
 * instead of the main Settings page: the floating "Phụ đề" switch, the full
 * independent style controls (same shared cards as the YouTube page subtitle
 * style), the SubDL/OpenSubtitles key fields and the saved-subtitle clear
 * action. Content scripts cannot write storage, so every mutation goes
 * through the background and the configured flags follow its broadcast slice.
 */

import {
  ArrowLeft,
  ChevronDown,
  Eye,
  EyeOff,
  Globe2,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { PreferenceToggle } from '@/components/PreferenceToggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import {
  PageSubtitleBackgroundCard,
  PageSubtitleLineCard,
} from '@/features/page-subtitle/components/PageSubtitleStyleCards';
import { PageSubtitlePreview } from '@/features/page-subtitle/components/PageSubtitlePreview';
import {
  isExternalSubtitleSavedClearResponse,
  type ExternalSubtitleSavedClearRequest,
} from '@/lib/external-subtitle-saved';
import {
  EXTERNAL_SUBTITLE_KEY_MAX_LENGTH,
  isExternalSubtitleUpdateResponse,
  type ExternalSubtitleAiSettings,
  type ExternalSubtitleProviderKeys,
} from '@/lib/external-subtitle-settings';
import type { ExternalSubtitleKeyProvider } from '@/lib/external-subtitle-providers';
import {
  EXTERNAL_SUBTITLE_BOTTOM_PERCENT_MAX,
  EXTERNAL_SUBTITLE_BOTTOM_PERCENT_MIN,
  EXTERNAL_SUBTITLE_BOTTOM_PERCENT_STEP,
} from '@/lib/external-subtitle-position';
import {
  createDefaultExternalSubtitleStyle,
  type PageSubtitleResolvedTheme,
  type PageSubtitleStyle,
} from '@/lib/page-subtitle-style';
import { cn } from '@/lib/utils';
import type { SelectPortalContainer } from '@/components/ui/select';
import { ExternalSubtitleAiSettingsGroup } from './ExternalSubtitleAiSettingsGroup';

type ClearStatus = 'idle' | 'clearing' | 'done' | 'error';

function SourceKeyField({
  name,
  hint,
  linkHref,
  linkLabel,
  configured,
  onSave,
  onClear,
}: {
  name: string;
  hint: string;
  linkHref: string;
  linkLabel: string;
  configured: boolean;
  onSave: (key: string) => Promise<void>;
  onClear: () => Promise<void>;
}) {
  const id = useId();
  const [draft, setDraft] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const attempt = async (action: () => Promise<void>, message: string) => {
    setBusy(true);
    setFailure(null);
    try {
      await action();
      setDraft('');
      setVisible(false);
    } catch {
      setFailure(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <Label
          className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase"
          htmlFor={id}
        >
          {name}
        </Label>
        {configured ? (
          <Badge
            className="h-4 shrink-0 px-1.5 text-[10px] font-black"
            variant="secondary"
          >
            Đã lưu
          </Badge>
        ) : (
          <span className="shrink-0 text-[10px] font-bold text-muted-foreground">
            Chưa có key
          </span>
        )}
      </div>
      <div className="flex items-center gap-1">
        <Input
          aria-label={`API key ${name}`}
          autoComplete="off"
          className="h-7 min-w-0 flex-1 border-2 border-foreground text-sm font-bold"
          id={id}
          maxLength={EXTERNAL_SUBTITLE_KEY_MAX_LENGTH}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={
            configured
              ? 'Dán key mới để thay key đã lưu'
              : `Dán API key ${name}`
          }
          spellCheck={false}
          type={visible ? 'text' : 'password'}
          value={draft}
        />
        <Button
          aria-label={
            visible ? `Ẩn API key ${name}` : `Hiện API key ${name}`
          }
          onClick={() => setVisible((current) => !current)}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          {visible ? (
            <EyeOff aria-hidden="true" />
          ) : (
            <Eye aria-hidden="true" />
          )}
        </Button>
        <Button
          aria-label={`Lưu API key ${name}`}
          disabled={draft.trim().length === 0 || busy}
          onClick={() =>
            void attempt(
              () => onSave(draft),
              'Không lưu được key. Thử lại.',
            )
          }
          size="xs"
          type="button"
        >
          Lưu
        </Button>
        {configured ? (
          <Button
            aria-label={`Xoá API key ${name}`}
            disabled={busy}
            onClick={() =>
              void attempt(
                () => onClear(),
                'Không xoá được key. Thử lại.',
              )
            }
            size="icon-sm"
            type="button"
            variant="destructive"
          >
            <Trash2 aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      <p className="text-[10px] leading-snug font-bold text-muted-foreground">
        {hint}{' '}
        <a
          className="font-black text-primary underline underline-offset-2 hover:text-primary/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          href={linkHref}
          rel="noreferrer"
          target="_blank"
        >
          {linkLabel}
        </a>
        .
      </p>
      {failure ? (
        <p
          className="text-[10px] leading-snug font-bold text-destructive"
          role="alert"
        >
          {failure}
        </p>
      ) : null}
    </div>
  );
}

function firstSliderValue(value: number | readonly number[]): number | null {
  if (typeof value === 'number') {
    return value;
  }
  const first = value[0];
  return typeof first === 'number' ? first : null;
}

async function sendUpdate(message: unknown): Promise<void> {
  let response: unknown;
  try {
    response = await chrome.runtime.sendMessage(message);
  } catch {
    throw new Error('update-failed');
  }
  if (!(isExternalSubtitleUpdateResponse(response) && response.ok)) {
    throw new Error('update-failed');
  }
}

export function ExternalSubtitleSettingsPanel({
  enabled,
  style,
  theme,
  providers,
  ai,
  styleError,
  onBack,
  onClose,
  onStyleChange,
  bottomPercent = 0,
  bottomError = null,
  onBottomPercentChange,
  portalContainer,
  onSelectOpenChange,
}: {
  enabled: boolean;
  style: PageSubtitleStyle;
  theme: PageSubtitleResolvedTheme;
  providers: ExternalSubtitleProviderKeys;
  ai: ExternalSubtitleAiSettings;
  styleError: string | null;
  onBack: () => void;
  onClose: () => void;
  onStyleChange: (style: PageSubtitleStyle) => void;
  /** 0–50% lift of the overlay bar above the video bottom. */
  bottomPercent?: number;
  bottomError?: string | null;
  onBottomPercentChange?: (bottomPercent: number) => void;
  /** Shadow-root portal target for the selects in this view. */
  portalContainer?: SelectPortalContainer;
  onSelectOpenChange?: (open: boolean) => void;
}) {
  const [enabledBusy, setEnabledBusy] = useState(false);
  const [enabledError, setEnabledError] = useState<string | null>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [clearStatus, setClearStatus] = useState<ClearStatus>('idle');
  const sourcesId = useId();
  const mountedRef = useRef(true);
  const configuredCount =
    Number(providers.subdl) + Number(providers.opensubtitles);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleEnabledChange = async (next: boolean) => {
    if (enabledBusy) {
      return;
    }
    setEnabledBusy(true);
    setEnabledError(null);
    try {
      await sendUpdate({ type: 'SET_EXTERNAL_SUBTITLE_ENABLED', enabled: next });
    } catch {
      if (mountedRef.current) {
        setEnabledError('Không lưu được cài đặt. Thử lại.');
      }
    } finally {
      if (mountedRef.current) {
        setEnabledBusy(false);
      }
    }
  };

  const saveKey = (provider: ExternalSubtitleKeyProvider, key: string) =>
    sendUpdate({ type: 'SET_EXTERNAL_SUBTITLE_KEY', provider, key });

  const clearKey = (provider: ExternalSubtitleKeyProvider) =>
    sendUpdate({ type: 'CLEAR_EXTERNAL_SUBTITLE_KEY', provider });

  const clearSaved = async () => {
    if (clearStatus === 'clearing') {
      return;
    }
    setClearStatus('clearing');
    let response: unknown;
    try {
      response = await chrome.runtime.sendMessage({
        type: 'CLEAR_EXTERNAL_SUBTITLE_SAVED',
      } satisfies ExternalSubtitleSavedClearRequest);
    } catch {
      if (mountedRef.current) {
        setClearStatus('error');
      }
      return;
    }
    if (mountedRef.current) {
      setClearStatus(
        isExternalSubtitleSavedClearResponse(response) && response.ok
          ? 'done'
          : 'error',
      );
    }
  };

  const sourcesHint = 'MySubs, OpenSubtitles v3 keyless';

  return (
    <div
      aria-label="Cài đặt phụ đề ngoài"
      className="flex w-full shrink-0 flex-col gap-2"
      role="region"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Button
            aria-label="Quay lại"
            onClick={onBack}
            size="icon-xs"
            type="button"
            variant="ghost"
          >
            <ArrowLeft aria-hidden="true" />
          </Button>
          <p className="truncate text-sm leading-none font-black">
            Cài đặt phụ đề ngoài
          </p>
        </div>
        <Button
          aria-label="Đóng"
          onClick={onClose}
          size="icon-xs"
          type="button"
          variant="ghost"
        >
          <X aria-hidden="true" />
        </Button>
      </div>

      <div className="rounded-md border-2 border-foreground/15 bg-muted/40 px-2 py-1">
        <PreferenceToggle
          checked={enabled}
          disabled={enabledBusy}
          hint="Hiện nút “Phụ đề” và phụ đề trên trang web khác YouTube."
          label="Nút “Phụ đề” trên video"
          onChange={(next) => void handleEnabledChange(next)}
        />
        {enabledError !== null ? (
          <p
            className="pb-1 text-[10px] leading-snug font-bold text-destructive"
            role="alert"
          >
            {enabledError}
          </p>
        ) : null}
      </div>

      <ExternalSubtitleAiSettingsGroup
        ai={ai}
        onSelectOpenChange={onSelectOpenChange}
        portalContainer={portalContainer}
      />

      <section
        aria-label="Style phụ đề ngoài"
        className="flex flex-col gap-2 rounded-md border-2 border-foreground/15 bg-muted/40 px-2 py-2"
      >
        <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
          Kiểu chữ và nền
        </span>
        <PageSubtitlePreview
          ariaLabel="Xem trước phụ đề ngoài"
          bottomPercent={bottomPercent}
          style={style}
          surface="in-video"
          theme={theme}
        />
        <p className="text-[10px] leading-snug font-bold text-muted-foreground">
          Luôn nằm trong video; dòng chính ở trên, dòng phụ ở dưới. Riêng cho
          phụ đề ngoài, không đổi phụ đề YouTube.
        </p>
        <div className="flex flex-col gap-1 rounded-md border-2 border-foreground/15 bg-card/60 px-2 py-1.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
              Cách đáy video
            </span>
            <Slider
              aria-label="Cách đáy video (%)"
              className="min-w-0 flex-1"
              max={EXTERNAL_SUBTITLE_BOTTOM_PERCENT_MAX}
              min={EXTERNAL_SUBTITLE_BOTTOM_PERCENT_MIN}
              onValueChange={(next) => {
                const parsed = firstSliderValue(next);
                if (parsed !== null) {
                  onBottomPercentChange?.(parsed);
                }
              }}
              step={EXTERNAL_SUBTITLE_BOTTOM_PERCENT_STEP}
              value={[bottomPercent]}
            />
            <span
              aria-live="polite"
              className="w-9 shrink-0 text-right font-mono text-[11px] font-bold"
            >
              {bottomPercent}%
            </span>
            <Button
              aria-label="Đặt lại cách đáy video về 0%"
              className="h-6 shrink-0 px-1.5 text-[10px] font-black"
              disabled={bottomPercent === 0}
              onClick={() => onBottomPercentChange?.(0)}
              size="xs"
              type="button"
              variant="outline"
            >
              0%
            </Button>
          </div>
          {bottomError !== null ? (
            <p
              className="text-[10px] leading-snug font-bold text-destructive"
              role="alert"
            >
              {bottomError}
            </p>
          ) : null}
        </div>
        <PageSubtitleLineCard
          label="Dòng chính"
          line="en"
          onSelectOpenChange={onSelectOpenChange}
          onStyleChange={onStyleChange}
          portalContainer={portalContainer}
          resetDefaults={createDefaultExternalSubtitleStyle}
          style={style}
          surface="in-video"
          theme={theme}
        />
        <PageSubtitleLineCard
          label="Dòng phụ"
          line="vi"
          onSelectOpenChange={onSelectOpenChange}
          onStyleChange={onStyleChange}
          portalContainer={portalContainer}
          resetDefaults={createDefaultExternalSubtitleStyle}
          style={style}
          surface="in-video"
          theme={theme}
        />
        <PageSubtitleBackgroundCard
          onStyleChange={onStyleChange}
          style={style}
        />
        <div className="flex flex-col gap-1">
          <Button
            className="self-end"
            onClick={() =>
              onStyleChange(createDefaultExternalSubtitleStyle())
            }
            size="xs"
            type="button"
            variant="outline"
          >
            Khôi phục tất cả
          </Button>
          <p className="text-right text-[10px] leading-snug font-bold text-muted-foreground">
            Chỉ đổi style phụ đề ngoài; không đụng phụ đề YouTube hay bật/tắt.
          </p>
        </div>
        {styleError !== null ? (
          <p
            className="text-[10px] leading-snug font-bold text-destructive"
            role="alert"
          >
            {styleError}
          </p>
        ) : null}
      </section>

      <div className="flex flex-col gap-1.5 rounded-md border-2 border-foreground/15 bg-card/60 p-1.5">
        <button
          aria-controls={sourcesId}
          aria-expanded={sourcesOpen}
          aria-label="Nguồn phụ đề online"
          className="flex w-full cursor-pointer items-center gap-2 rounded-md text-left focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          onClick={() => setSourcesOpen((current) => !current)}
          type="button"
        >
          <Globe2
            aria-hidden="true"
            className="size-3.5 shrink-0 text-primary"
          />
          <span className="min-w-0 flex-1">
            <span className="block text-xs leading-tight font-black">
              Nguồn phụ đề online
            </span>
            <span className="block text-[10px] leading-tight font-bold text-muted-foreground">
              SubDL, OpenSubtitles cần key · {sourcesHint}
            </span>
          </span>
          {configuredCount > 0 ? (
            <Badge
              className="h-4 shrink-0 px-1.5 text-[10px] font-black"
              variant="secondary"
            >
              {configuredCount} key
            </Badge>
          ) : null}
          <ChevronDown
            aria-hidden="true"
            className={cn(
              'size-3.5 shrink-0 transition-transform',
              sourcesOpen && 'rotate-180',
            )}
          />
        </button>

        {sourcesOpen ? (
          <div
            className="flex flex-col gap-2 border-t border-foreground/10 pt-1.5"
            id={sourcesId}
          >
            <SourceKeyField
              configured={providers.subdl}
              hint="Key miễn phí từ tài khoản SubDL."
              linkHref="https://subdl.com/panel/api"
              linkLabel="Lấy key SubDL"
              name="SubDL"
              onClear={() => clearKey('subdl')}
              onSave={(key) => saveKey('subdl', key)}
            />
            <SourceKeyField
              configured={providers.opensubtitles}
              hint="Key API từ tài khoản OpenSubtitles."
              linkHref="https://www.opensubtitles.com/en/consumers"
              linkLabel="Lấy key OpenSubtitles"
              name="OpenSubtitles"
              onClear={() => clearKey('opensubtitles')}
              onSave={(key) => saveKey('opensubtitles', key)}
            />
            <p className="text-[10px] leading-snug font-bold text-muted-foreground">
              Key lưu trên máy, không đồng bộ. MySubs và OpenSubtitles v3 là
              nguồn keyless — không cần key.
            </p>
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
          <div className="min-w-0">
            <p className="text-[11px] font-black tracking-[0.08em] uppercase">
              Phụ đề đã lưu
            </p>
            <p className="text-[11px] leading-snug font-bold text-muted-foreground">
              Xoá phụ đề và lệch thời gian đã lưu trên máy này.
            </p>
          </div>
          <Button
            aria-label="Xoá phụ đề đã lưu"
            className="shrink-0 text-foreground [&_svg]:text-destructive"
            disabled={clearStatus === 'clearing'}
            onClick={() => void clearSaved()}
            size="xs"
            type="button"
            variant="destructive"
          >
            <Trash2 aria-hidden="true" />
            {clearStatus === 'clearing' ? 'Đang xoá…' : 'Xoá phụ đề'}
          </Button>
        </div>
        {clearStatus === 'done' ? (
          <p className="text-[11px] font-bold text-primary" role="status">
            Đã xoá phụ đề đã lưu.
          </p>
        ) : null}
        {clearStatus === 'error' ? (
          <p className="text-[11px] font-bold text-destructive" role="alert">
            Không xoá được. Thử lại.
          </p>
        ) : null}
      </div>
    </div>
  );
}
