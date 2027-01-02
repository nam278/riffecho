import {
  ChevronDown,
  Eye,
  EyeOff,
  Globe2,
  Trash2,
} from 'lucide-react';
import { useId, useState } from 'react';

import { PreferenceToggle } from '@/components/PreferenceToggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  isExternalSubtitleSavedClearResponse,
  type ExternalSubtitleSavedClearRequest,
} from '@/lib/external-subtitle-saved';
import { cn } from '@/lib/utils';

import {
  useExternalSubtitleSourceKey,
  type ExternalSubtitleSourceKeyController,
} from '../hooks/useExternalSubtitleSourceKey';

type ClearStatus = 'idle' | 'clearing' | 'done' | 'error';

function SourceKeyField({
  name,
  hint,
  linkHref,
  linkLabel,
  controller,
}: {
  name: string;
  hint: string;
  linkHref: string;
  linkLabel: string;
  controller: ExternalSubtitleSourceKeyController;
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
        {controller.readFailed ? null : controller.configured ? (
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
          onChange={(event) => setDraft(event.target.value)}
          placeholder={
            controller.configured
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
              () => controller.save(draft),
              'Không lưu được key vào storage. Thử lại.',
            )
          }
          size="xs"
          type="button"
        >
          Lưu
        </Button>
        {controller.configured ? (
          <Button
            aria-label={`Xoá API key ${name}`}
            disabled={busy}
            onClick={() =>
              void attempt(
                () => controller.clear(),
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
      {controller.readFailed ? (
        <p className="text-[10px] leading-snug font-bold text-destructive">
          Không đọc được key đã lưu. Đóng rồi mở lại Cài đặt để thử lại.
        </p>
      ) : null}
      {failure ? (
        <p className="text-[10px] leading-snug font-bold text-destructive" role="alert">
          {failure}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Settings → Hiển thị → Phụ đề: extension-only switch for the floating
 * "Phụ đề" button and lookup overlay on non-YouTube HTML5 video pages, the
 * compact collapsible online-source key block (#285) and the local
 * saved-subtitle clear action (never uploads anything).
 */
export function ExternalSubtitleSettings({
  enabled,
  onChange,
}: {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}) {
  const [status, setStatus] = useState<ClearStatus>('idle');
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const sourcesId = useId();
  const subdl = useExternalSubtitleSourceKey('subdl');
  const openSubtitles = useExternalSubtitleSourceKey('opensubtitles');
  const configuredCount =
    Number(subdl.configured) + Number(openSubtitles.configured);

  const clearSaved = async () => {
    if (status === 'clearing') {
      return;
    }
    setStatus('clearing');
    let response: unknown;
    try {
      response = await chrome.runtime.sendMessage({
        type: 'CLEAR_EXTERNAL_SUBTITLE_SAVED',
      } satisfies ExternalSubtitleSavedClearRequest);
    } catch {
      setStatus('error');
      return;
    }
    setStatus(
      isExternalSubtitleSavedClearResponse(response) && response.ok
        ? 'done'
        : 'error',
    );
  };

  return (
    <div className="flex flex-col gap-2 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
      <PreferenceToggle
        checked={enabled}
        hint="Nút “Phụ đề” trên video ở trang web khác."
        label="Phụ đề ngoài"
        onChange={onChange}
      />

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
              SubDL, OpenSubtitles cần key · MySubs, OpenSubtitles v3 keyless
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
              controller={subdl}
              hint="Key miễn phí từ tài khoản SubDL."
              linkHref="https://subdl.com/panel/api"
              linkLabel="Lấy key SubDL"
              name="SubDL"
            />
            <SourceKeyField
              controller={openSubtitles}
              hint="Key API từ tài khoản OpenSubtitles."
              linkHref="https://www.opensubtitles.com/en/consumers"
              linkLabel="Lấy key OpenSubtitles"
              name="OpenSubtitles"
            />
            <p className="text-[10px] leading-snug font-bold text-muted-foreground">
              Key lưu trên máy, không đồng bộ. MySubs và OpenSubtitles v3 là
              nguồn keyless — không cần key.
            </p>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          disabled={status === 'clearing'}
          onClick={() => void clearSaved()}
          size="sm"
          type="button"
          variant="outline"
        >
          <Trash2 aria-hidden="true" />
          {status === 'clearing' ? 'Đang xoá…' : 'Xoá phụ đề đã lưu'}
        </Button>
        {status === 'done' ? (
          <p className="text-[11px] font-bold text-primary" role="status">
            Đã xoá phụ đề đã lưu.
          </p>
        ) : null}
        {status === 'error' ? (
          <p className="text-[11px] font-bold text-destructive" role="alert">
            Không xoá được. Thử lại.
          </p>
        ) : null}
      </div>
    </div>
  );
}
