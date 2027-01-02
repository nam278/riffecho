/**
 * Floating "Phụ đề" button, file-loader popover and in-video subtitle overlay
 * for non-YouTube HTML5 video pages (v1.50, #282).
 *
 * The content script owns the target `<video>` and the parsed track; this
 * component only renders in the shadow root, follows the video clock for the
 * active cue, and wires selection lookup to the same `PageLookupOverlay` as
 * the YouTube page subtitle (including the #210 pause/resume rule).
 */

import {
  Captions,
  CircleAlert,
  FileText,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent as ReactDragEvent,
} from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { PageLookupOverlay } from '@/features/lookup/components/PageLookupOverlay';
import {
  EXTERNAL_SUBTITLE_MAX_FILE_BYTES,
  EXTERNAL_SUBTITLE_OFFSET_MAX_SECONDS,
  EXTERNAL_SUBTITLE_OFFSET_MIN_SECONDS,
  ExternalSubtitleError,
  clampExternalSubtitleOffset,
  externalSubtitleErrorCopy,
  externalSubtitleOffsetDirection,
  formatExternalSubtitleOffset,
  inspectExternalSubtitleFile,
  parseExternalSubtitle,
  selectExternalSubtitleCueAt,
  type ExternalSubtitleCue,
  type ExternalSubtitleTrack,
  type ExternalSubtitleZipEntry,
} from '@/lib/external-subtitle';
import type { ExternalSubtitleSettings } from '@/lib/external-subtitle-settings';
import {
  resolvePageSubtitleStyle,
  type ResolvedPageSubtitleLine,
} from '@/lib/page-subtitle-style';
import { resolveTheme, type ResolvedTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

const DARK_QUERY = '(prefers-color-scheme: dark)';
const OFFSET_SLIDER_LIMIT_SECONDS = 30;
const OFFSET_STEP_SECONDS = 0.1;

const OFFSET_DIRECTION_COPY: Record<
  ReturnType<typeof externalSubtitleOffsetDirection>,
  string
> = {
  later: 'trễ hơn',
  earlier: 'sớm hơn',
  exact: 'khớp',
};

function formatOffsetInput(offsetSeconds: number): string {
  return String(clampExternalSubtitleOffset(offsetSeconds));
}

function firstSliderValue(value: number | readonly number[]): number | null {
  if (typeof value === 'number') {
    return value;
  }
  const first = value[0];
  return typeof first === 'number' ? first : null;
}

function lineVariables(
  line: 'en' | 'vi',
  resolved: ResolvedPageSubtitleLine,
): Record<string, string> {
  return {
    [`--riff-ps-${line}-color`]: resolved.color,
    [`--riff-ps-${line}-font-family`]: resolved.fontFamily,
    [`--riff-ps-${line}-font-weight`]: String(resolved.fontWeight),
    [`--riff-ps-${line}-font-style`]: resolved.fontStyle,
    [`--riff-ps-${line}-size-scale`]: String(resolved.sizeScale),
    [`--riff-ps-${line}-text-shadow`]: resolved.textShadow,
  };
}

function cueKey(cue: ExternalSubtitleCue | null): string | null {
  return cue === null
    ? null
    : `${cue.startMs}:${cue.endMs}:${cue.text}`;
}

export function ExternalSubtitleSurface({
  video,
  settings,
  shadowRoot,
  track,
  offsetSeconds,
  saveError,
  onTrackChange,
  onOffsetChange,
  onRemoveTrack,
}: {
  video: HTMLVideoElement;
  settings: ExternalSubtitleSettings;
  shadowRoot: ShadowRoot | null;
  track: ExternalSubtitleTrack | null;
  offsetSeconds: number;
  saveError: string | null;
  onTrackChange: (track: ExternalSubtitleTrack | null) => void;
  onOffsetChange: (offsetSeconds: number) => void;
  onRemoveTrack: () => void;
}) {
  const [prefersDark, setPrefersDark] = useState(
    () => window.matchMedia(DARK_QUERY).matches,
  );
  const [active, setActive] = useState<ExternalSubtitleCue | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zipEntries, setZipEntries] = useState<
    ExternalSubtitleZipEntry[] | null
  >(null);
  const [zipName, setZipName] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [offsetInput, setOffsetInput] = useState(() =>
    formatOffsetInput(offsetSeconds),
  );
  const hasOverlay = active !== null;

  const videoRef = useRef(video);
  videoRef.current = video;
  const offsetInputFocusedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const loadTokenRef = useRef(0);
  const pausedByLookupRef = useRef(false);

  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    const sync = () => setPrefersDark(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  // Keep the number input in sync with the applied offset unless the learner
  // is typing in it (avoids rewriting "1." to "1" mid-edit).
  useEffect(() => {
    if (!offsetInputFocusedRef.current) {
      setOffsetInput(formatOffsetInput(offsetSeconds));
    }
  }, [offsetSeconds]);

  // Reset the field whenever the active track changes or is removed; offset
  // changes alone keep the learner's in-progress text.
  useEffect(() => {
    offsetInputFocusedRef.current = false;
    setOffsetInput(formatOffsetInput(offsetSeconds));
  }, [track]);

  // Follow the video clock: rAF while playing, video events while paused.
  useEffect(() => {
    let raf: number | null = null;
    // `undefined` is a sentinel so clearing the track still resets the overlay.
    let lastKey: string | null | undefined;

    const sync = () => {
      const current =
        track === null
          ? null
          : selectExternalSubtitleCueAt(
              track.cues,
              video.currentTime * 1000,
              offsetSeconds,
            );
      const nextKey = cueKey(current);
      if (nextKey !== lastKey) {
        lastKey = nextKey;
        setActive(current);
      }
    };
    const stopLoop = () => {
      if (raf !== null) {
        cancelAnimationFrame(raf);
        raf = null;
      }
    };
    const frame = () => {
      raf = null;
      sync();
      if (!video.paused && !video.ended) {
        raf = requestAnimationFrame(frame);
      }
    };
    const startLoop = () => {
      if (raf === null && !video.paused && !video.ended) {
        raf = requestAnimationFrame(frame);
      }
    };
    const onPlay = () => {
      sync();
      startLoop();
    };
    const onPause = () => {
      stopLoop();
      sync();
    };
    const onTimeEvent = () => sync();

    sync();
    const timeEvents = [
      'seeked',
      'seeking',
      'timeupdate',
      'ratechange',
      'loadedmetadata',
      'durationchange',
      'ended',
    ];
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    for (const name of timeEvents) {
      video.addEventListener(name, onTimeEvent);
    }
    if (!video.paused && !video.ended) {
      startLoop();
    }
    return () => {
      stopLoop();
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      for (const name of timeEvents) {
        video.removeEventListener(name, onTimeEvent);
      }
    };
  }, [video, track, offsetSeconds]);

  // The learner playing the video again takes ownership from lookup.
  useEffect(() => {
    const clear = () => {
      pausedByLookupRef.current = false;
    };
    video.addEventListener('play', clear);
    return () => video.removeEventListener('play', clear);
  }, [video]);

  const pauseForLookup = useCallback(() => {
    if (!settings.lookup.pauseVideoOnLookup) {
      return false;
    }
    const current = videoRef.current;
    if (current.paused || current.ended) {
      return false;
    }
    pausedByLookupRef.current = true;
    current.pause();
    return true;
  }, [settings.lookup.pauseVideoOnLookup]);

  const resumeAfterLookup = useCallback(() => {
    if (!pausedByLookupRef.current) {
      return;
    }
    pausedByLookupRef.current = false;
    const current = videoRef.current;
    if (current.paused && !current.ended) {
      void current.play().catch(() => undefined);
    }
  }, []);

  const closePopover = useCallback((returnFocus = false) => {
    setOpen(false);
    if (returnFocus) {
      requestAnimationFrame(() => {
        buttonRef.current?.focus({ preventScroll: true });
      });
    }
  }, []);

  // Move focus into the dialog when opened so Escape/close paths land there.
  useEffect(() => {
    if (!open) {
      return;
    }
    const frame = requestAnimationFrame(() => {
      popoverRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  // Escape and an outside pointer-down close the popover, like the cards.
  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closePopover(true);
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const path = event.composedPath();
      if (
        (popoverRef.current !== null && path.includes(popoverRef.current)) ||
        (buttonRef.current !== null && path.includes(buttonRef.current))
      ) {
        return;
      }
      closePopover();
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [closePopover, open]);

  const loadFile = useCallback(
    async (file: File) => {
      const token = ++loadTokenRef.current;
      setError(null);
      setZipEntries(null);
      setZipName(null);
      setLoading(true);
      try {
        if (file.size > EXTERNAL_SUBTITLE_MAX_FILE_BYTES) {
          throw new ExternalSubtitleError('too-large');
        }
        if (file.size === 0) {
          throw new ExternalSubtitleError('empty-file');
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (token !== loadTokenRef.current) {
          return;
        }
        const result = inspectExternalSubtitleFile(file.name, bytes);
        if (result.kind === 'track') {
          onTrackChange(result.track);
        } else {
          setZipEntries(result.entries);
          setZipName(file.name);
          setOpen(true);
        }
      } catch (caught) {
        if (token === loadTokenRef.current) {
          setError(externalSubtitleErrorCopy(caught));
          setOpen(true);
        }
      } finally {
        if (token === loadTokenRef.current) {
          setLoading(false);
        }
      }
    },
    [onTrackChange],
  );

  // Dropping a file onto the visible subtitle bar uses the same loader flow.
  // The bar passes pointer events through, so the document captures drops
  // that land inside its live rect and stops the page from navigating.
  useEffect(() => {
    if (!hasOverlay) {
      return;
    }
    const hasFiles = (event: DragEvent): boolean =>
      Array.from(event.dataTransfer?.types ?? []).includes('Files');
    const insideBar = (event: DragEvent): boolean => {
      const bar = barRef.current;
      if (bar === null) {
        return false;
      }
      const rect = bar.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return false;
      }
      return (
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom
      );
    };
    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event) || !insideBar(event)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (event.dataTransfer !== null) {
        event.dataTransfer.dropEffect = 'copy';
      }
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event) || !insideBar(event)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const file = event.dataTransfer?.files?.[0];
      if (file) {
        void loadFile(file);
      }
    };
    document.addEventListener('dragover', onDragOver, true);
    document.addEventListener('drop', onDrop, true);
    return () => {
      document.removeEventListener('dragover', onDragOver, true);
      document.removeEventListener('drop', onDrop, true);
    };
  }, [hasOverlay, loadFile]);

  const chooseZipEntry = useCallback(
    (entry: ExternalSubtitleZipEntry) => {
      setError(null);
      try {
        const parsed = parseExternalSubtitle(entry.name, entry.bytes);
        setZipEntries(null);
        setZipName(null);
        onTrackChange(parsed);
      } catch (caught) {
        setError(externalSubtitleErrorCopy(caught));
      }
    },
    [onTrackChange],
  );

  const extensionTheme: ResolvedTheme = resolveTheme(
    settings.theme,
    prefersDark,
  );
  const resolvedStyle = useMemo(
    () =>
      resolvePageSubtitleStyle(settings.style, 'in-video', extensionTheme),
    [settings.style, extensionTheme],
  );
  const styleVariables = useMemo(
    () =>
      ({
        '--riff-ps-bg': resolvedStyle.background.background,
        ...lineVariables('en', resolvedStyle.en),
        ...(resolvedStyle.background.borderColor === null
          ? {}
          : { '--riff-ps-border': resolvedStyle.background.borderColor }),
      }) as CSSProperties,
    [resolvedStyle],
  );

  const lookupEnabled =
    settings.lookup.lookupEnabled &&
    (settings.lookup.lookupSelection || settings.lookup.lookupDoubleClick);
  const clampedOffset = clampExternalSubtitleOffset(offsetSeconds);
  const sliderOffset = Math.min(
    OFFSET_SLIDER_LIMIT_SECONDS,
    Math.max(-OFFSET_SLIDER_LIMIT_SECONDS, clampedOffset),
  );

  return (
    <div
      className={cn(
        'riff-external-subtitle font-sans',
        extensionTheme === 'dark' && 'dark',
      )}
      data-theme-style={settings.themeStyle}
      style={styleVariables}
    >
      {hasOverlay && active !== null ? (
        <div className="riff-external-subtitle__overlay">
          <div className="riff-external-subtitle__bar" ref={barRef}>
            <p
              className="riff-external-subtitle__en"
              data-lookup-scope=""
              data-lookup-text=""
              lang="en"
            >
              {active.text}
            </p>
          </div>
        </div>
      ) : null}

      <button
        aria-controls="riff-external-subtitle-popover"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Phụ đề"
        className="pointer-events-auto absolute z-[2] flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-foreground bg-card/95 p-0 text-card-foreground shadow-[2px_2px_0_0_var(--foreground)] backdrop-blur-sm transition-colors hover:bg-muted active:translate-y-px active:shadow-none focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        onClick={(event) => {
          event.stopPropagation();
          setOpen((previous) => {
            if (!previous) {
              setError(null);
              setZipEntries(null);
              setZipName(null);
            }
            return !previous;
          });
        }}
        onDragOver={(event: ReactDragEvent<HTMLButtonElement>) => {
          if (
            !Array.from(event.dataTransfer?.types ?? []).includes('Files')
          ) {
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          if (event.dataTransfer !== null) {
            event.dataTransfer.dropEffect = 'copy';
          }
        }}
        onDrop={(event: ReactDragEvent<HTMLButtonElement>) => {
          if (
            !Array.from(event.dataTransfer?.types ?? []).includes('Files')
          ) {
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          const file = event.dataTransfer?.files?.[0];
          if (file) {
            void loadFile(file);
          }
        }}
        onKeyDown={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
        ref={buttonRef}
        style={{
          top: 'calc(var(--riff-es-top, 0px) + 8px)',
          left: 'calc(var(--riff-es-left, 0px) + var(--riff-es-width, 0px) - 8px)',
          transform: 'translateX(-100%)',
        }}
        title="Phụ đề"
        type="button"
      >
        <Captions aria-hidden="true" className="size-4" />
      </button>

      {open ? (
        <div
          aria-label="Phụ đề ngoài"
          className="pointer-events-auto absolute z-[3] flex max-h-[min(60vh,380px)] w-[min(300px,calc(100vw-16px))] flex-col gap-2 overflow-y-auto rounded-lg border-2 border-foreground bg-card p-2.5 text-card-foreground shadow-[4px_4px_0_0_var(--foreground)] outline-none"
          id="riff-external-subtitle-popover"
          tabIndex={-1}
          onDragLeave={(event: ReactDragEvent<HTMLDivElement>) => {
            if (
              event.relatedTarget instanceof Node &&
              event.currentTarget.contains(event.relatedTarget)
            ) {
              return;
            }
            setDragging(false);
          }}
          onDragOver={(event: ReactDragEvent<HTMLDivElement>) => {
            event.preventDefault();
            event.stopPropagation();
            if (event.dataTransfer !== null) {
              event.dataTransfer.dropEffect = 'copy';
            }
            setDragging(true);
          }}
          onDrop={(event: ReactDragEvent<HTMLDivElement>) => {
            event.preventDefault();
            event.stopPropagation();
            setDragging(false);
            const file = event.dataTransfer.files?.[0];
            if (file) {
              void loadFile(file);
            }
          }}
          onKeyDown={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
          ref={popoverRef}
          role="dialog"
          style={{
            top: 'max(8px, min(calc(var(--riff-es-top, 0px) + 44px), calc(100vh - 300px)))',
            left: 'max(8px, min(calc(var(--riff-es-left, 0px) + var(--riff-es-width, 0px) - 300px), calc(100vw - 308px)))',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <Captions
                aria-hidden="true"
                className="size-3.5 shrink-0 text-primary"
              />
              <p className="truncate text-sm leading-none font-black">
                Phụ đề
              </p>
            </div>
            <Button
              aria-label="Đóng"
              onClick={() => closePopover(true)}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              <X aria-hidden="true" />
            </Button>
          </div>

          <div
            className="flex min-w-0 items-center gap-1.5 rounded-md border-2 border-foreground/15 bg-muted/40 px-2 py-1.5"
            role={loading ? 'status' : undefined}
          >
            {loading ? (
              <Loader2
                aria-hidden="true"
                className="size-3.5 shrink-0 animate-spin text-primary"
              />
            ) : (
              <FileText
                aria-hidden="true"
                className="size-3.5 shrink-0 text-muted-foreground"
              />
            )}
            <span
              className={cn(
                'min-w-0 flex-1 truncate text-[11px] font-bold',
                track === null && !loading
                  ? 'text-muted-foreground'
                  : 'text-foreground',
              )}
            >
              {loading
                ? 'Đang đọc file…'
                : track === null
                  ? 'Chưa nạp phụ đề'
                  : track.name}
            </span>
            {!loading && track !== null ? (
              <>
                <Badge
                  className="h-4 shrink-0 px-1.5 text-[10px] font-black"
                  variant="secondary"
                >
                  Đang dùng
                </Badge>
                <Button
                  aria-label="Xoá phụ đề hiện tại"
                  className="h-7 shrink-0 gap-1 px-1.5 text-[11px] font-black text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => {
                    setError(null);
                    setZipEntries(null);
                    setZipName(null);
                    onRemoveTrack();
                  }}
                  size="sm"
                  title="Xoá phụ đề hiện tại"
                  type="button"
                  variant="ghost"
                >
                  <Trash2 aria-hidden="true" className="size-3.5" />
                  Xoá
                </Button>
              </>
            ) : null}
          </div>

          {track !== null ? (
            <div className="flex flex-col gap-1.5 rounded-md border-2 border-foreground/15 bg-muted/40 px-2 py-1.5">
              <div className="flex min-w-0 items-center justify-between gap-2">
                <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                  Lệch thời gian
                </span>
                <span className="flex shrink-0 items-baseline gap-1">
                  <span className="font-mono text-xs font-bold text-foreground">
                    {formatExternalSubtitleOffset(clampedOffset)}
                  </span>
                  <span className="text-[10px] font-bold text-muted-foreground">
                    {OFFSET_DIRECTION_COPY[
                      externalSubtitleOffsetDirection(clampedOffset)
                    ]}
                  </span>
                </span>
              </div>
              <Slider
                aria-label="Tinh chỉnh lệch thời gian"
                max={OFFSET_SLIDER_LIMIT_SECONDS}
                min={-OFFSET_SLIDER_LIMIT_SECONDS}
                onValueChange={(next) => {
                  const parsed = firstSliderValue(next);
                  if (parsed !== null) {
                    onOffsetChange(parsed);
                  }
                }}
                step={OFFSET_STEP_SECONDS}
                value={[sliderOffset]}
              />
              <div className="flex items-center gap-1.5">
                <Input
                  aria-label="Lệch thời gian (giây)"
                  className="h-7 w-20 font-mono text-[11px] font-bold"
                  inputMode="decimal"
                  max={EXTERNAL_SUBTITLE_OFFSET_MAX_SECONDS}
                  min={EXTERNAL_SUBTITLE_OFFSET_MIN_SECONDS}
                  onBlur={() => {
                    offsetInputFocusedRef.current = false;
                    setOffsetInput(formatOffsetInput(clampedOffset));
                  }}
                  onChange={(event) => {
                    const raw = event.currentTarget.value;
                    setOffsetInput(raw);
                    if (raw.trim() === '') {
                      return;
                    }
                    const parsed = Number(raw);
                    if (Number.isFinite(parsed)) {
                      onOffsetChange(parsed);
                    }
                  }}
                  onFocus={() => {
                    offsetInputFocusedRef.current = true;
                  }}
                  step={OFFSET_STEP_SECONDS}
                  type="number"
                  value={offsetInput}
                />
                <span className="text-[10px] font-bold text-muted-foreground">
                  giây
                </span>
                <Button
                  className="ml-auto h-7 px-2 text-[11px] font-black"
                  disabled={clampedOffset === 0}
                  onClick={() => {
                    setOffsetInput('0');
                    onOffsetChange(0);
                  }}
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  Đặt lại 0
                </Button>
              </div>
            </div>
          ) : null}

          <div
            className={cn(
              'flex items-center gap-2 rounded-lg border-2 border-dashed p-2 transition-colors',
              dragging
                ? 'border-primary bg-primary/10'
                : 'border-foreground/25 bg-muted/30',
            )}
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md border-2 border-foreground bg-card text-primary">
              <Upload aria-hidden="true" className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs leading-tight font-black">
                Kéo thả file vào đây
              </p>
              <p className="mt-0.5 text-[10px] leading-tight font-bold text-muted-foreground">
                SRT · VTT · ZIP
              </p>
            </div>
            <Button
              disabled={loading}
              onClick={() => fileInputRef.current?.click()}
              size="xs"
              type="button"
              variant="default"
            >
              Chọn file
            </Button>
            <input
              accept=".srt,.vtt,.zip"
              className="hidden"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) {
                  void loadFile(file);
                }
              }}
              ref={fileInputRef}
              type="file"
            />
          </div>

          {error !== null ? (
            <p
              className="flex items-start gap-1.5 rounded-md border-2 border-destructive/40 bg-destructive/10 px-2 py-1.5 text-[11px] leading-snug font-bold text-destructive"
              role="alert"
            >
              <CircleAlert
                aria-hidden="true"
                className="mt-0.5 size-3.5 shrink-0"
              />
              <span className="min-w-0 flex-1">{error}</span>
            </p>
          ) : null}

          {saveError !== null ? (
            <p
              className="flex items-start gap-1.5 rounded-md border-2 border-destructive/40 bg-destructive/10 px-2 py-1.5 text-[11px] leading-snug font-bold text-destructive"
              role="alert"
            >
              <CircleAlert
                aria-hidden="true"
                className="mt-0.5 size-3.5 shrink-0"
              />
              <span className="min-w-0 flex-1">{saveError}</span>
            </p>
          ) : null}

          {zipEntries !== null ? (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                  Chọn file trong ZIP
                </p>
                <span className="shrink-0 text-[10px] font-bold text-muted-foreground">
                  {zipEntries.length} file
                </span>
              </div>
              {zipName !== null ? (
                <p className="truncate text-[10px] font-bold text-muted-foreground">
                  {zipName}
                </p>
              ) : null}
              <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                {zipEntries.map((entry) => (
                  <li key={entry.name}>
                    <Button
                      className="h-7 w-full justify-start gap-1.5 px-2 text-left"
                      onClick={() => chooseZipEntry(entry)}
                      size="xs"
                      type="button"
                      variant="outline"
                    >
                      <FileText
                        aria-hidden="true"
                        className="size-3.5 shrink-0"
                      />
                      <span className="min-w-0 flex-1 truncate text-[11px] font-bold">
                        {entry.name}
                      </span>
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      <PageLookupOverlay
        enabled={lookupEnabled}
        onVideoPauseForLookup={pauseForLookup}
        onVideoResumeAfterLookup={resumeAfterLookup}
        selectionRoot={shadowRoot}
        settings={settings.lookup}
        shadowRoot={shadowRoot}
        topLayer
      />
    </div>
  );
}
