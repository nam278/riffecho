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
  FileText,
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

import { Button } from '@/components/ui/button';
import { PageLookupOverlay } from '@/features/lookup/components/PageLookupOverlay';
import {
  EXTERNAL_SUBTITLE_MAX_FILE_BYTES,
  ExternalSubtitleError,
  externalSubtitleErrorCopy,
  inspectExternalSubtitleFile,
  parseExternalSubtitle,
  selectExternalSubtitleCue,
  type ExternalSubtitleCue,
  type ExternalSubtitleTrack,
  type ExternalSubtitleZipEntry,
} from '@/lib/external-subtitle';
import type { ExternalSubtitleSettings } from '@/lib/external-subtitle-settings';
import {
  PAGE_SUBTITLE_OVERLAY_VI_OPACITY,
  resolvePageSubtitleStyle,
  type ResolvedPageSubtitleLine,
} from '@/lib/page-subtitle-style';
import { resolveTheme, type ResolvedTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

const DARK_QUERY = '(prefers-color-scheme: dark)';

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
  onTrackChange,
  secondaryText = null,
}: {
  video: HTMLVideoElement;
  settings: ExternalSubtitleSettings;
  shadowRoot: ShadowRoot | null;
  track: ExternalSubtitleTrack | null;
  onTrackChange: (track: ExternalSubtitleTrack | null) => void;
  /** Future song-sub/AI-translation secondary line; rendered with `vi` style. */
  secondaryText?: string | null;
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

  const videoRef = useRef(video);
  videoRef.current = video;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const loadTokenRef = useRef(0);
  const pausedByLookupRef = useRef(false);

  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    const sync = () => setPrefersDark(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  // Follow the video clock: rAF while playing, video events while paused.
  useEffect(() => {
    let raf: number | null = null;
    // `undefined` is a sentinel so clearing the track still resets the overlay.
    let lastKey: string | null | undefined;

    const sync = () => {
      const current =
        track === null
          ? null
          : selectExternalSubtitleCue(track.cues, video.currentTime * 1000);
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
  }, [video, track]);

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

  // Escape and an outside pointer-down close the popover, like the cards.
  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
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
      setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [open]);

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
        }
      } catch (caught) {
        if (token === loadTokenRef.current) {
          setError(externalSubtitleErrorCopy(caught));
        }
      } finally {
        if (token === loadTokenRef.current) {
          setLoading(false);
        }
      }
    },
    [onTrackChange],
  );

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
        '--riff-ps-vi-opacity': String(PAGE_SUBTITLE_OVERLAY_VI_OPACITY),
        ...lineVariables('en', resolvedStyle.en),
        ...lineVariables('vi', resolvedStyle.vi),
        ...(resolvedStyle.background.borderColor === null
          ? {}
          : { '--riff-ps-border': resolvedStyle.background.borderColor }),
      }) as CSSProperties,
    [resolvedStyle],
  );

  const lookupEnabled =
    settings.lookup.lookupEnabled &&
    (settings.lookup.lookupSelection || settings.lookup.lookupDoubleClick);
  const hasOverlay = active !== null || secondaryText !== null;

  return (
    <div
      className={cn(
        'riff-external-subtitle font-sans',
        extensionTheme === 'dark' && 'dark',
      )}
      data-theme-style={settings.themeStyle}
      style={styleVariables}
    >
      {hasOverlay ? (
        <div className="riff-external-subtitle__overlay">
          <div className="riff-external-subtitle__bar">
            {active !== null ? (
              <p
                className="riff-external-subtitle__en"
                data-lookup-scope=""
                data-lookup-text=""
              >
                {active.text}
              </p>
            ) : null}
            {secondaryText !== null ? (
              <p className="riff-external-subtitle__vi" lang="vi">
                {secondaryText}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      <button
        aria-controls="riff-external-subtitle-popover"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Phụ đề"
        className="pointer-events-auto absolute z-[2] flex h-8 cursor-pointer items-center gap-1.5 rounded-full border-2 border-foreground bg-card px-2.5 text-xs font-black text-card-foreground shadow-[2px_2px_0_0_var(--foreground)] transition-colors focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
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
        onKeyDown={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
        ref={buttonRef}
        style={{
          top: 'calc(var(--riff-es-top, 0px) + 8px)',
          left: 'calc(var(--riff-es-left, 0px) + var(--riff-es-width, 0px) - 8px)',
          transform: 'translateX(-100%)',
        }}
        type="button"
      >
        <Captions aria-hidden="true" className="size-3.5" />
        Phụ đề
      </button>

      {open ? (
        <div
          aria-label="Phụ đề ngoài"
          className="pointer-events-auto absolute z-[3] flex max-h-[min(70vh,420px)] w-[min(320px,calc(100vw-16px))] flex-col gap-2 overflow-y-auto rounded-lg border-2 border-foreground bg-card p-2.5 text-card-foreground shadow-[4px_4px_0_0_var(--foreground)]"
          id="riff-external-subtitle-popover"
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
            top: 'max(8px, min(calc(var(--riff-es-top, 0px) + 44px), calc(100vh - 320px)))',
            left: 'max(8px, min(calc(var(--riff-es-left, 0px) + var(--riff-es-width, 0px) - 320px), calc(100vw - 328px)))',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm leading-none font-black">Phụ đề ngoài</p>
            <Button
              aria-label="Đóng"
              onClick={() => setOpen(false)}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              <X aria-hidden="true" />
            </Button>
          </div>

          <div
            className={cn(
              'flex flex-col items-center gap-1.5 rounded-lg border-2 border-dashed px-2 py-3 text-center',
              dragging
                ? 'border-primary bg-primary/10'
                : 'border-foreground/30 bg-muted/40',
            )}
          >
            <Upload aria-hidden="true" className="size-4 text-primary" />
            <p className="text-[11px] leading-snug font-bold text-muted-foreground">
              Kéo thả file .srt, .vtt hoặc .zip vào đây.
            </p>
            <Button
              disabled={loading}
              onClick={() => fileInputRef.current?.click()}
              size="xs"
              type="button"
              variant="outline"
            >
              {loading ? 'Đang đọc…' : 'Chọn file'}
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

          {track !== null ? (
            <p className="truncate text-[11px] font-bold text-muted-foreground">
              Đang dùng: <span className="text-foreground">{track.name}</span>
            </p>
          ) : null}

          {loading ? (
            <p className="text-[11px] font-bold text-muted-foreground" role="status">
              Đang đọc file phụ đề…
            </p>
          ) : null}

          {error !== null ? (
            <p
              className="rounded-md border-2 border-foreground/30 bg-destructive/15 px-2 py-1.5 text-[11px] leading-snug font-bold text-destructive"
              role="alert"
            >
              {error}
            </p>
          ) : null}

          {zipEntries !== null ? (
            <div className="flex flex-col gap-1">
              <p className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                Chọn file trong {zipName ?? 'ZIP'}
              </p>
              <ul className="flex flex-col gap-1">
                {zipEntries.map((entry) => (
                  <li key={entry.name}>
                    <Button
                      className="h-auto min-h-8 w-full justify-start gap-1.5 px-2 py-1 text-left"
                      onClick={() => chooseZipEntry(entry)}
                      size="xs"
                      type="button"
                      variant="outline"
                    >
                      <FileText aria-hidden="true" className="size-3.5 shrink-0" />
                      <span className="min-w-0 flex-1 truncate text-[11px] font-bold">
                        {entry.name}
                      </span>
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <p className="text-[11px] leading-snug font-bold text-muted-foreground">
            Kiểu chữ, viền và nền dùng chung với Cài đặt → Hiển thị → Phụ đề.
          </p>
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
