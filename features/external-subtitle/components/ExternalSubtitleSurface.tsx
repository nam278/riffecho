/**
 * Floating "Phụ đề" button, file-loader popover and in-video subtitle overlay
 * for non-YouTube HTML5 video pages (v1.50, #282; song sub + Dịch AI #284).
 *
 * The content script owns the target `<video>` and the parsed tracks; this
 * component renders the shadow-root UI, follows the video clock for the
 * primary and secondary cues, translates the primary cue to Vietnamese through
 * the background when Dịch AI is on (placeholder/error hints, never a third
 * line), and wires selection lookup to the same `PageLookupOverlay` as the
 * YouTube page subtitle (including the #210 pause/resume rule). #287 moves all
 * external-subtitle settings (toggle, independent style, online-source keys,
 * clear saved) into a second view of this popover.
 */

import {
  Captions,
  CircleAlert,
  Download,
  FileText,
  Loader2,
  Search,
  Settings,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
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
  parseExternalSubtitleText,
  selectExternalSubtitleCueAt,
  type ExternalSubtitleCue,
  type ExternalSubtitleSlot,
  type ExternalSubtitleTrack,
  type ExternalSubtitleZipEntry,
} from '@/lib/external-subtitle';
import {
  EXTERNAL_SUBTITLE_DEFAULT_LANGUAGE_FILTER,
  EXTERNAL_SUBTITLE_FILTER_OPTIONS,
  EXTERNAL_SUBTITLE_MAX_QUERY_LENGTH,
  EXTERNAL_SUBTITLE_PROVIDER_LABELS,
  externalSubtitleLanguageLabel,
  externalSubtitleProviderErrorCopy,
  externalSubtitleProviderStatusCopy,
  formatExternalSubtitleDownloads,
  isExternalSubtitleDownloadResponse,
  isExternalSubtitleSearchResponse,
  type ExternalSubtitleProviderStatus,
  type ExternalSubtitleSearchResult,
} from '@/lib/external-subtitle-providers';
import {
  isPointInExternalSubtitleRect,
  resolveExternalSubtitleButtonVisibility,
} from '@/lib/external-subtitle-video';
import {
  EXTERNAL_SUBTITLE_AI_BATCH_MAX,
  EXTERNAL_SUBTITLE_AI_ERROR_SHORT_COPY,
  EXTERNAL_SUBTITLE_AI_PENDING_COPY,
  externalSubtitleAiErrorCopy,
  externalSubtitleAiPrefetchTargets,
  externalSubtitleAiTargetForCue,
  externalSubtitleAiWindowKeys,
  externalSubtitleCueKey,
  externalSubtitleSecondaryAction,
  isExternalSubtitleAiBatchResponse,
  isExternalSubtitleAiResponse,
  pruneExternalSubtitleAiEntries,
  type ExternalSubtitleAiTarget,
} from '@/lib/external-subtitle-ai';
import {
  isExternalSubtitleUpdateResponse,
  type ExternalSubtitleSettings,
} from '@/lib/external-subtitle-settings';
import {
  PAGE_SUBTITLE_OVERLAY_VI_OPACITY,
  resolvePageSubtitleStyle,
  type ResolvedPageSubtitleLine,
} from '@/lib/page-subtitle-style';
import { resolveTheme, type ResolvedTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

import { useExternalSubtitleStyleDraft } from '../hooks/useExternalSubtitleStyleDraft';
import { ExternalSubtitleSettingsPanel } from './ExternalSubtitleSettingsPanel';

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
  return cue === null ? null : externalSubtitleCueKey(cue);
}

type AiCueState = {
  status: 'pending' | 'ready' | 'error';
  text: string | null;
  error?: string | null;
};

type AiOverlayStatus = 'pending' | 'ready' | 'error';

export function ExternalSubtitleSurface({
  video,
  settings,
  shadowRoot,
  titlePrefill,
  track,
  secondaryTrack,
  offsetSeconds,
  saveError,
  aiMode,
  aiConfigured,
  onTrackChange,
  onOffsetChange,
  onRemoveTrack,
  onAiModeChange,
}: {
  video: HTMLVideoElement;
  settings: ExternalSubtitleSettings;
  shadowRoot: ShadowRoot | null;
  titlePrefill: string;
  track: ExternalSubtitleTrack | null;
  secondaryTrack: ExternalSubtitleTrack | null;
  offsetSeconds: number;
  saveError: string | null;
  aiMode: boolean;
  aiConfigured: boolean;
  onTrackChange: (slot: ExternalSubtitleSlot, track: ExternalSubtitleTrack) => void;
  onOffsetChange: (offsetSeconds: number) => void;
  onRemoveTrack: (slot: ExternalSubtitleSlot) => void;
  onAiModeChange: (enabled: boolean) => void;
}) {
  const [prefersDark, setPrefersDark] = useState(
    () => window.matchMedia(DARK_QUERY).matches,
  );
  const [active, setActive] = useState<ExternalSubtitleCue | null>(null);
  const [secondaryActive, setSecondaryActive] =
    useState<ExternalSubtitleCue | null>(null);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'main' | 'settings'>('main');
  const [loadingSlot, setLoadingSlot] = useState<ExternalSubtitleSlot | null>(
    null,
  );
  const { style: styleDraft, changeStyle: handleStyleChange, error: styleError } =
    useExternalSubtitleStyleDraft({
      remoteStyle: settings.style,
      saveStyle: async (next) => {
        try {
          const response = await chrome.runtime.sendMessage({
            type: 'SET_EXTERNAL_SUBTITLE_STYLE',
            style: next,
          });
          return (
            isExternalSubtitleUpdateResponse(response) && response.ok
          );
        } catch {
          return false;
        }
      },
    });
  const loading = loadingSlot !== null;
  const [error, setError] = useState<string | null>(null);
  const [zipEntries, setZipEntries] = useState<
    ExternalSubtitleZipEntry[] | null
  >(null);
  const [zipName, setZipName] = useState<string | null>(null);
  const [zipSlot, setZipSlot] = useState<ExternalSubtitleSlot>('primary');
  const [dragging, setDragging] = useState(false);
  const [loadSlot, setLoadSlot] = useState<ExternalSubtitleSlot>('primary');
  const [offsetInput, setOffsetInput] = useState(() =>
    formatOffsetInput(offsetSeconds),
  );
  const [aiStates, setAiStates] = useState<Record<string, AiCueState>>({});
  const [query, setQuery] = useState(titlePrefill);
  const [languageFilter, setLanguageFilter] = useState(
    EXTERNAL_SUBTITLE_DEFAULT_LANGUAGE_FILTER,
  );
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<
    ExternalSubtitleSearchResult[]
  >([]);
  const [providerStatuses, setProviderStatuses] = useState<
    ExternalSubtitleProviderStatus[]
  >([]);
  const [downloading, setDownloading] = useState<{
    id: string;
    slot: ExternalSubtitleSlot;
  } | null>(null);
  const [remoteEntries, setRemoteEntries] = useState<
    Array<{ name: string; text: string }> | null
  >(null);
  const [remoteZipName, setRemoteZipName] = useState<string | null>(null);
  const [pointerOverVideo, setPointerOverVideo] = useState(false);
  const [buttonHovered, setButtonHovered] = useState(false);
  const [popoverHovered, setPopoverHovered] = useState(false);
  const [focusVisibleWithin, setFocusVisibleWithin] = useState(false);

  const videoRef = useRef(video);
  videoRef.current = video;
  const offsetInputFocusedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadSlotRef = useRef<ExternalSubtitleSlot>('primary');
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const loadTokenRef = useRef(0);
  const pausedByLookupRef = useRef(false);
  const aiStatesRef = useRef<Record<string, AiCueState>>({});
  const prefetchedRef = useRef<Set<string>>(new Set());
  const aiKeepKeysRef = useRef<Set<string>>(new Set());
  const aiGenerationRef = useRef(0);
  const searchTokenRef = useRef(0);
  const queryEditedRef = useRef(false);
  const previousPrefillRef = useRef(titlePrefill);

  const activeAi =
    active === null ? undefined : aiStates[externalSubtitleCueKey(active)];
  const primaryLine = active?.text ?? null;
  let secondaryLine: string | null = null;
  let secondaryAiStatus: AiOverlayStatus | null = null;
  if (aiMode) {
    if (active !== null) {
      if (activeAi?.status === 'ready' && activeAi.text !== null) {
        secondaryLine = activeAi.text;
        secondaryAiStatus = 'ready';
      } else if (activeAi?.status === 'error') {
        secondaryLine = EXTERNAL_SUBTITLE_AI_ERROR_SHORT_COPY;
        secondaryAiStatus = 'error';
      } else {
        secondaryLine = EXTERNAL_SUBTITLE_AI_PENDING_COPY;
        secondaryAiStatus = 'pending';
      }
    }
  } else {
    secondaryLine = secondaryActive?.text ?? null;
  }
  const hasOverlay = primaryLine !== null || secondaryLine !== null;
  const showAiControl = aiConfigured && track !== null;
  const aiLineActive = aiMode && showAiControl;
  const secondaryAction = externalSubtitleSecondaryAction({
    aiActive: aiLineActive,
    hasSecondaryTrack: secondaryTrack !== null,
  });
  const aiHint =
    !aiMode
      ? 'Bật để dịch dòng phụ sang tiếng Việt.'
      : active === null
        ? 'Chưa có câu phụ đề để dịch.'
        : activeAi?.status === 'error'
          ? externalSubtitleAiErrorCopy(activeAi.error ?? null)
          : activeAi?.status === 'ready'
            ? 'Đã dịch câu đang hiện.'
            : EXTERNAL_SUBTITLE_AI_PENDING_COPY;
  const aiHintIsError = aiMode && activeAi?.status === 'error';

  const updateAiState = useCallback(
    (key: string, state: AiCueState | null): void => {
      if (state !== null && !aiKeepKeysRef.current.has(key)) {
        // A late response for a cue outside the active/upcoming window is
        // dropped instead of growing the in-memory map.
        return;
      }
      const next = { ...aiStatesRef.current };
      if (state === null) {
        delete next[key];
      } else {
        next[key] = state;
      }
      aiStatesRef.current = next;
      setAiStates(next);
    },
    [],
  );

  const resetAiState = useCallback((): void => {
    aiGenerationRef.current += 1;
    aiStatesRef.current = {};
    prefetchedRef.current = new Set();
    aiKeepKeysRef.current = new Set();
    setAiStates({});
  }, []);

  const pickLoadSlot = useCallback((slot: ExternalSubtitleSlot): void => {
    loadSlotRef.current = slot;
    setLoadSlot(slot);
  }, []);

  const openFilePicker = useCallback((): void => {
    const input = fileInputRef.current;
    if (input === null) {
      return;
    }
    input.value = '';
    input.click();
  }, []);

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

  // Page title metadata (og:title/document title) may change on an SPA
  // navigation while the same video element stays mounted. Never overwrite a
  // query the learner has edited.
  useEffect(() => {
    if (previousPrefillRef.current === titlePrefill) {
      return;
    }
    previousPrefillRef.current = titlePrefill;
    if (!queryEditedRef.current) {
      setQuery(titlePrefill);
    }
  }, [titlePrefill]);

  // Show the floating tile only while the pointer is over the video frame
  // (it sits inside the video rect, so moving onto the tile/popover does not
  // flicker). Leaving the video hides it at once; a short grace delay applies
  // only while heading into the button/popover zone. The popover being open
  // keeps the tile visible regardless. Plain focus (click on the video or the
  // button) never pins it.
  useEffect(() => {
    let hideTimer: number | null = null;
    let inside = false;
    let lastPoint: { x: number; y: number } | null = null;
    const cancelHide = () => {
      if (hideTimer !== null) {
        window.clearTimeout(hideTimer);
        hideTimer = null;
      }
    };
    const clearPointer = () => {
      cancelHide();
      inside = false;
      lastPoint = null;
      setPointerOverVideo(false);
      setButtonHovered(false);
      setPopoverHovered(false);
    };
    const nearButtonOrPopover = (point: { x: number; y: number }): boolean => {
      const rects: HTMLElement[] = [];
      if (buttonRef.current !== null) {
        rects.push(buttonRef.current);
      }
      if (popoverRef.current !== null) {
        rects.push(popoverRef.current);
      }
      return rects.some((element) => {
        const rect = element.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
          return false;
        }
        const padding = 8;
        return isPointInExternalSubtitleRect(point, {
          left: rect.left - padding,
          top: rect.top - padding,
          right: rect.right + padding,
          bottom: rect.bottom + padding,
        });
      });
    };
    const evaluate = (point: { x: number; y: number } | null) => {
      if (point === null) {
        clearPointer();
        return;
      }
      const current = videoRef.current;
      if (!(current instanceof HTMLVideoElement)) {
        return;
      }
      const rect = current.getBoundingClientRect();
      const nextInside =
        rect.width > 0 &&
        rect.height > 0 &&
        isPointInExternalSubtitleRect(point, rect);
      if (nextInside) {
        cancelHide();
        if (!inside) {
          inside = true;
          setPointerOverVideo(true);
        }
        return;
      }
      if (!inside) {
        return;
      }
      if (nearButtonOrPopover(point)) {
        // Bridge the small gap while the pointer moves from the video into
        // the button/popover; their own hover state takes over after.
        if (hideTimer === null) {
          hideTimer = window.setTimeout(() => {
            hideTimer = null;
            inside = false;
            setPointerOverVideo(false);
          }, 140);
        }
        return;
      }
      cancelHide();
      inside = false;
      setPointerOverVideo(false);
    };
    const onPointerMove = (event: PointerEvent) => {
      const point = { x: event.clientX, y: event.clientY };
      lastPoint = point;
      evaluate(point);
    };
    const onPointerGone = () => {
      clearPointer();
    };
    const onViewportChange = () => {
      if (lastPoint !== null) {
        evaluate(lastPoint);
      }
    };
    const onPointerOut = (event: PointerEvent) => {
      if (event.relatedTarget === null) {
        onPointerGone();
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        clearPointer();
      }
    };
    document.addEventListener('pointermove', onPointerMove, true);
    document.addEventListener('pointerout', onPointerOut, true);
    document.documentElement.addEventListener('pointerleave', onPointerGone, true);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('scroll', onViewportChange, true);
    window.addEventListener('resize', onViewportChange, true);
    window.addEventListener('blur', onPointerGone);
    return () => {
      cancelHide();
      document.removeEventListener('pointermove', onPointerMove, true);
      document.removeEventListener('pointerout', onPointerOut, true);
      document.documentElement.removeEventListener(
        'pointerleave',
        onPointerGone,
        true,
      );
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('scroll', onViewportChange, true);
      window.removeEventListener('resize', onViewportChange, true);
      window.removeEventListener('blur', onPointerGone);
    };
  }, [video]);

  // Follow the video clock: rAF while playing, video events while paused.
  useEffect(() => {
    let raf: number | null = null;
    // `undefined` is a sentinel so clearing the track still resets the overlay.
    let lastKey: string | null | undefined;
    let lastSecondaryKey: string | null | undefined;

    const sync = () => {
      const timeMs = video.currentTime * 1000;
      const current =
        track === null
          ? null
          : selectExternalSubtitleCueAt(track.cues, timeMs, offsetSeconds);
      const nextKey = cueKey(current);
      if (nextKey !== lastKey) {
        lastKey = nextKey;
        setActive(current);
      }
      const nextSecondary =
        secondaryTrack === null
          ? null
          : selectExternalSubtitleCueAt(
              secondaryTrack.cues,
              timeMs,
              offsetSeconds,
            );
      const nextSecondaryKey = cueKey(nextSecondary);
      if (nextSecondaryKey !== lastSecondaryKey) {
        lastSecondaryKey = nextSecondaryKey;
        setSecondaryActive(nextSecondary);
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
  }, [video, track, secondaryTrack, offsetSeconds]);

  // A new track or toggling Dịch AI drops cached translations/requests so a
  // stale response can never paint another track's line.
  useEffect(() => {
    resetAiState();
  }, [track, aiMode, resetAiState]);

  // Translate the active cue and prefetch up to three following cues in one
  // bounded batch. Nothing is sent while Dịch AI is off, AI is unconfigured or
  // there is no active cue.
  useEffect(() => {
    if (!aiMode || !aiConfigured || track === null || active === null) {
      return;
    }
    const generation = aiGenerationRef.current;
    const activeKey = externalSubtitleCueKey(active);
    const activeTarget = externalSubtitleAiTargetForCue(track.cues, active);
    // A track switch leaves the previous active cue in state for one commit;
    // never translate a cue that is not part of the current track.
    if (activeTarget === null) {
      return;
    }
    const activeIndex = track.cues.findIndex(
      (cue) => externalSubtitleCueKey(cue) === activeKey,
    );
    if (activeIndex < 0) {
      return;
    }

    // Keep the in-memory maps bounded to the active + upcoming window so long
    // sessions never grow them forever; late responses outside it are dropped.
    const keepKeys = externalSubtitleAiWindowKeys(track.cues, active);
    const keepSet = new Set(keepKeys);
    aiKeepKeysRef.current = keepSet;
    const prunedStates = pruneExternalSubtitleAiEntries(
      aiStatesRef.current,
      keepKeys,
    );
    if (
      Object.keys(prunedStates).length !== Object.keys(aiStatesRef.current).length
    ) {
      aiStatesRef.current = prunedStates;
      setAiStates(prunedStates);
    }
    if ([...prefetchedRef.current].some((key) => !keepSet.has(key))) {
      prefetchedRef.current = new Set(
        [...prefetchedRef.current].filter((key) => keepSet.has(key)),
      );
    }

    if (aiStatesRef.current[activeKey] === undefined) {
      updateAiState(activeKey, { status: 'pending', text: null });
      void chrome.runtime
        .sendMessage({
          type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE',
          text: active.text,
          context: activeTarget.context,
          contextAfter: activeTarget.contextAfter,
        })
        .then(
          (response: unknown) => {
            if (
              generation !== aiGenerationRef.current ||
              !isExternalSubtitleAiResponse(response)
            ) {
              return;
            }
            updateAiState(
              activeKey,
              response.ok
                ? { status: 'ready', text: response.translation }
                : { status: 'error', text: null, error: response.error },
            );
          },
          () => {
            if (generation === aiGenerationRef.current) {
              updateAiState(activeKey, { status: 'error', text: null, error: null });
            }
          },
        );
    }

    const nextTargets = externalSubtitleAiPrefetchTargets(
      track.cues,
      active,
      EXTERNAL_SUBTITLE_AI_BATCH_MAX,
    );
    if (nextTargets.length === 0) {
      return;
    }
    const pending: Array<{ key: string; target: ExternalSubtitleAiTarget }> =
      [];
    for (let offset = 0; offset < nextTargets.length; offset += 1) {
      const cue = track.cues[activeIndex + 1 + offset];
      if (cue === undefined) {
        break;
      }
      const key = externalSubtitleCueKey(cue);
      if (
        aiStatesRef.current[key] !== undefined ||
        prefetchedRef.current.has(key)
      ) {
        continue;
      }
      prefetchedRef.current.add(key);
      pending.push({ key, target: nextTargets[offset]! });
    }
    if (pending.length === 0) {
      return;
    }
    void chrome.runtime
      .sendMessage({
        type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE_BATCH',
        targets: pending.map((entry) => entry.target),
      })
      .then(
        (response: unknown) => {
          if (generation !== aiGenerationRef.current) {
            return;
          }
          if (
            !isExternalSubtitleAiBatchResponse(response) ||
            !response.ok ||
            response.translations.length !== pending.length
          ) {
            for (const entry of pending) {
              prefetchedRef.current.delete(entry.key);
            }
            return;
          }
          pending.forEach((entry, index) => {
            updateAiState(entry.key, {
              status: 'ready',
              text: response.translations[index]!,
            });
          });
        },
        () => {
          if (generation === aiGenerationRef.current) {
            for (const entry of pending) {
              prefetchedRef.current.delete(entry.key);
            }
          }
        },
      );
  }, [active, aiConfigured, aiMode, track, updateAiState]);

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
    setView('main');
    if (returnFocus) {
      requestAnimationFrame(() => {
        buttonRef.current?.focus({ preventScroll: true });
      });
    }
  }, []);

  useEffect(() => {
    if (!open) {
      setView('main');
    }
  }, [open]);

  // Move focus into the dialog when opened or its view switches so
  // Escape/close paths and keyboard users land inside the right view.
  useEffect(() => {
    if (!open) {
      setPopoverHovered(false);
      const active = document.activeElement;
      const insideButton =
        active instanceof Element &&
        (buttonRef.current?.contains(active) ?? false);
      setFocusVisibleWithin(
        insideButton && active.matches(':focus-visible'),
      );
      return;
    }
    const frame = requestAnimationFrame(() => {
      popoverRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, view]);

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
    async (file: File, slot: ExternalSubtitleSlot) => {
      const token = ++loadTokenRef.current;
      setError(null);
      setZipEntries(null);
      setZipName(null);
      setRemoteEntries(null);
      setRemoteZipName(null);
      setLoadingSlot(slot);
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
          onTrackChange(slot, result.track);
        } else {
          setZipEntries(result.entries);
          setZipName(file.name);
          setZipSlot(slot);
          setOpen(true);
        }
      } catch (caught) {
        if (token === loadTokenRef.current) {
          setError(externalSubtitleErrorCopy(caught));
          setOpen(true);
        }
      } finally {
        if (token === loadTokenRef.current) {
          setLoadingSlot(null);
        }
      }
    },
    [onTrackChange],
  );

  // Dropping a file onto the visible subtitle bar uses the same loader flow.
  // The bar passes pointer events through, so the document captures drops
  // that land inside its live rect and stops the page from navigating.
  useEffect(() => {
    if (primaryLine === null && secondaryLine === null) {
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
        void loadFile(file, loadSlotRef.current);
      }
    };
    document.addEventListener('dragover', onDragOver, true);
    document.addEventListener('drop', onDrop, true);
    return () => {
      document.removeEventListener('dragover', onDragOver, true);
      document.removeEventListener('drop', onDrop, true);
    };
  }, [primaryLine, secondaryLine, loadFile]);

  const chooseZipEntry = useCallback(
    (entry: ExternalSubtitleZipEntry) => {
      setError(null);
      try {
        const parsed = parseExternalSubtitle(entry.name, entry.bytes);
        setZipEntries(null);
        setZipName(null);
        onTrackChange(zipSlot, parsed);
      } catch (caught) {
        setError(externalSubtitleErrorCopy(caught));
      }
    },
    [onTrackChange, zipSlot],
  );

  const chooseRemoteEntry = useCallback(
    (entry: { name: string; text: string }) => {
      setError(null);
      try {
        const parsed: ExternalSubtitleTrack = {
          name: entry.name,
          cues: parseExternalSubtitleText(entry.text),
        };
        setRemoteEntries(null);
        setRemoteZipName(null);
        onTrackChange(zipSlot, parsed);
      } catch (caught) {
        setError(externalSubtitleErrorCopy(caught));
      }
    },
    [onTrackChange, zipSlot],
  );

  // Network happens only when the learner presses Tìm or chooses a result.
  const runSearch = useCallback(async () => {
    const trimmed = query.trim();
    if (trimmed.length === 0) {
      setSearchError('Nhập tên phim để tìm.');
      return;
    }
    const token = ++searchTokenRef.current;
    setSearching(true);
    setSearchError(null);
    setError(null);
    setSearchResults([]);
    setProviderStatuses([]);
    try {
      const response: unknown = await chrome.runtime.sendMessage({
        type: 'EXTERNAL_SUBTITLE_SEARCH',
        query: trimmed,
        languageFilter,
      });
      if (token !== searchTokenRef.current) {
        return;
      }
      if (!isExternalSubtitleSearchResponse(response)) {
        setSearchError('Không tìm được phụ đề. Thử lại.');
        return;
      }
      if (!response.ok) {
        setSearchError('Nhập tên phim để tìm.');
        return;
      }
      setSearchResults(response.results);
      setProviderStatuses(response.providers);
    } catch {
      if (token === searchTokenRef.current) {
        setSearchError('Không tìm được phụ đề. Thử lại.');
      }
    } finally {
      if (token === searchTokenRef.current) {
        setSearching(false);
      }
    }
  }, [languageFilter, query]);

  const downloadResult = useCallback(
    async (result: ExternalSubtitleSearchResult, slot: ExternalSubtitleSlot) => {
      if (downloading !== null) {
        return;
      }
      setDownloading({ id: result.id, slot });
      setLoadingSlot(slot);
      setError(null);
      setRemoteEntries(null);
      setRemoteZipName(null);
      try {
        const response: unknown = await chrome.runtime.sendMessage({
          type: 'EXTERNAL_SUBTITLE_DOWNLOAD',
          result,
        });
        if (!isExternalSubtitleDownloadResponse(response)) {
          setError('Không tải được phụ đề. Thử lại.');
          return;
        }
        if (!response.ok) {
          setError(externalSubtitleProviderErrorCopy(response.error));
          return;
        }
        if (response.kind === 'choose' && response.entries.length === 1) {
          const only = response.entries[0]!;
          setZipEntries(null);
          setZipName(null);
          setRemoteEntries(null);
          setRemoteZipName(null);
          onTrackChange(slot, {
            name: only.name,
            cues: parseExternalSubtitleText(only.text),
          });
          return;
        }
        if (response.kind === 'track') {
          setZipEntries(null);
          setZipName(null);
          setRemoteEntries(null);
          setRemoteZipName(null);
          onTrackChange(slot, response.track);
          return;
        }
        setZipEntries(null);
        setZipName(null);
        setRemoteEntries(response.entries);
        setRemoteZipName(result.name);
        setZipSlot(slot);
        setOpen(true);
      } catch {
        setError('Không tải được phụ đề. Thử lại.');
      } finally {
        setDownloading(null);
        setLoadingSlot(null);
      }
    },
    [downloading, onTrackChange],
  );

  const extensionTheme: ResolvedTheme = resolveTheme(
    settings.theme,
    prefersDark,
  );
  const resolvedStyle = useMemo(
    () =>
      resolvePageSubtitleStyle(styleDraft, 'in-video', extensionTheme),
    [styleDraft, extensionTheme],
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
  const clampedOffset = clampExternalSubtitleOffset(offsetSeconds);
  const sliderOffset = Math.min(
    OFFSET_SLIDER_LIMIT_SECONDS,
    Math.max(-OFFSET_SLIDER_LIMIT_SECONDS, clampedOffset),
  );
  const buttonVisible = resolveExternalSubtitleButtonVisibility({
    pointerOverVideo,
    buttonHovered,
    popoverHovered,
    popoverOpen: open,
    focusVisibleWithin,
  });
  const isInsideButtonOrPopover = (node: EventTarget | null): boolean =>
    node instanceof Node &&
    ((buttonRef.current?.contains(node) ?? false) ||
      (popoverRef.current?.contains(node) ?? false));
  const isKeyboardFocusVisible = (node: EventTarget | null): boolean =>
    node instanceof Element &&
    isInsideButtonOrPopover(node) &&
    node.matches(':focus-visible');

  return (
    <div
      className={cn(
        'riff-external-subtitle font-sans',
        extensionTheme === 'dark' && 'dark',
      )}
      data-theme-style={settings.themeStyle}
      onBlur={(event) => {
        setFocusVisibleWithin(isKeyboardFocusVisible(event.relatedTarget));
      }}
      onFocus={(event) => {
        setFocusVisibleWithin(isKeyboardFocusVisible(event.target));
      }}
      style={styleVariables}
    >
      {hasOverlay ? (
        <div className="riff-external-subtitle__overlay">
          <div className="riff-external-subtitle__bar" ref={barRef}>
            {primaryLine !== null ? (
              <p
                className="riff-external-subtitle__en"
                data-lookup-scope=""
                data-lookup-text=""
                lang="en"
              >
                {primaryLine}
              </p>
            ) : null}
            {secondaryLine !== null ? (
              <p
                className="riff-external-subtitle__vi"
                data-ai-status={secondaryAiStatus ?? undefined}
                lang="vi"
              >
                {secondaryLine}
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
        className={cn(
          'absolute z-[2] flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border-2 border-foreground/25 bg-card/90 px-2.5 text-card-foreground whitespace-nowrap shadow-[2px_2px_0_0_var(--foreground)] backdrop-blur-md transition-opacity duration-150 hover:border-foreground hover:bg-card active:translate-y-px active:shadow-none focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
          buttonVisible
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-0',
        )}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((previous) => {
            if (!previous) {
              setError(null);
              setZipEntries(null);
              setZipName(null);
              setRemoteEntries(null);
              setRemoteZipName(null);
              pickLoadSlot('primary');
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
            void loadFile(file, loadSlotRef.current);
          }
        }}
        onKeyDown={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
        onPointerEnter={() => setButtonHovered(true)}
        onPointerLeave={() => setButtonHovered(false)}
        ref={buttonRef}
        style={{
          top: 'calc(var(--riff-es-top, 0px) + 8px)',
          left: 'var(--riff-es-center-x, calc(var(--riff-es-left, 0px) + var(--riff-es-width, 0px) - 8px))',
          transform: 'translateX(-50%)',
        }}
        title="Phụ đề"
        type="button"
      >
        <Captions
          aria-hidden="true"
          className="size-4 shrink-0 text-primary"
        />
        <span className="text-[11px] leading-none font-black whitespace-nowrap">
          Phụ đề
        </span>
      </button>

      {open ? (
        <div
          aria-label="Phụ đề ngoài"
          className="pointer-events-auto absolute z-[3] flex flex-col gap-2 overflow-y-auto rounded-lg border-2 border-foreground bg-card p-2.5 text-card-foreground shadow-[4px_4px_0_0_var(--foreground)] outline-none"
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
            if (view !== 'main') {
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            if (event.dataTransfer !== null) {
              event.dataTransfer.dropEffect = 'copy';
            }
            setDragging(true);
          }}
          onDrop={(event: ReactDragEvent<HTMLDivElement>) => {
            if (view !== 'main') {
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            setDragging(false);
            const file = event.dataTransfer.files?.[0];
            if (file) {
              void loadFile(file, loadSlotRef.current);
            }
          }}
          onKeyDown={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
          onPointerEnter={() => setPopoverHovered(true)}
          onPointerLeave={() => setPopoverHovered(false)}
          ref={popoverRef}
          role="dialog"
          style={{
            top: 'var(--riff-es-popover-top, 8px)',
            left: 'var(--riff-es-popover-left, 8px)',
            width:
              'var(--riff-es-popover-width, min(380px, calc(100vw - 16px)))',
            maxHeight:
              'var(--riff-es-popover-max-height, min(60vh, 380px))',
          }}
        >
          {view === 'settings' ? (
            <ExternalSubtitleSettingsPanel
              enabled={settings.enabled}
              onBack={() => setView('main')}
              onClose={() => closePopover(true)}
              onStyleChange={handleStyleChange}
              providers={settings.providers}
              style={styleDraft}
              styleError={styleError}
              theme={extensionTheme}
            />
          ) : (
            <>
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
                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    aria-label="Cài đặt phụ đề ngoài"
                    onClick={() => setView('settings')}
                    size="icon-xs"
                    title="Cài đặt phụ đề ngoài"
                    type="button"
                    variant="ghost"
                  >
                    <Settings aria-hidden="true" />
                  </Button>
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
              </div>

          <div className="flex flex-col gap-1.5 rounded-md border-2 border-foreground/15 bg-muted/40 px-2 py-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="w-9 shrink-0 text-[10px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                Chính
              </span>
              <span className="flex min-w-0 flex-1 items-center gap-1">
                {loadingSlot === 'primary' ? (
                  <Loader2
                    aria-hidden="true"
                    className="size-3.5 shrink-0 animate-spin text-primary"
                  />
                ) : null}
                <span
                  className={cn(
                    'min-w-0 truncate text-[11px] font-bold',
                    track === null && loadingSlot !== 'primary'
                      ? 'text-muted-foreground'
                      : 'text-foreground',
                  )}
                  title={track?.name}
                >
                  {loadingSlot === 'primary'
                    ? 'Đang đọc file…'
                    : (track?.name ?? 'Chưa có')}
                </span>
                {track !== null && loadingSlot !== 'primary' ? (
                  <Badge
                    className="h-4 shrink-0 px-1.5 text-[10px] font-black"
                    variant="secondary"
                  >
                    File
                  </Badge>
                ) : null}
              </span>
              {track !== null ? (
                <Button
                  aria-label="Xoá phụ đề hiện tại"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => {
                    setError(null);
                    setZipEntries(null);
                    setZipName(null);
                    onRemoveTrack('primary');
                  }}
                  size="icon-xs"
                  title="Xoá phụ đề hiện tại"
                  type="button"
                  variant="ghost"
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              ) : null}
            </div>

            <div className="flex min-w-0 items-center gap-1.5">
              <span className="w-9 shrink-0 text-[10px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                Phụ
              </span>
              <span className="flex min-w-0 flex-1 items-center gap-1">
                {loadingSlot === 'secondary' ? (
                  <Loader2
                    aria-hidden="true"
                    className="size-3.5 shrink-0 animate-spin text-primary"
                  />
                ) : null}
                <span
                  className={cn(
                    'min-w-0 truncate text-[11px] font-bold',
                    aiLineActive || secondaryTrack !== null
                      ? 'text-foreground'
                      : 'text-muted-foreground',
                  )}
                  title={
                    aiLineActive ? 'Dịch AI' : (secondaryTrack?.name ?? undefined)
                  }
                >
                  {loadingSlot === 'secondary'
                    ? 'Đang đọc file…'
                    : aiLineActive
                      ? 'Dịch AI'
                      : (secondaryTrack?.name ?? 'Chưa có')}
                </span>
                {aiLineActive ? (
                  <Badge
                    className="h-4 shrink-0 px-1.5 text-[10px] font-black"
                    variant="secondary"
                  >
                    AI
                  </Badge>
                ) : secondaryTrack !== null && loadingSlot !== 'secondary' ? (
                  <Badge
                    className="h-4 shrink-0 px-1.5 text-[10px] font-black"
                    variant="secondary"
                  >
                    File
                  </Badge>
                ) : null}
              </span>
              {secondaryAction === 'disable-ai' ? (
                <Button
                  aria-label="Tắt Dịch AI"
                  className="h-6 shrink-0 gap-1 px-1.5 text-[10px] font-black"
                  onClick={() => {
                    setError(null);
                    setZipEntries(null);
                    setZipName(null);
                    onAiModeChange(false);
                  }}
                  size="sm"
                  title="Tắt Dịch AI"
                  type="button"
                  variant="ghost"
                >
                  <X aria-hidden="true" className="size-3.5" />
                  Tắt AI
                </Button>
              ) : secondaryAction === 'remove-track' ? (
                <Button
                  aria-label="Xoá dòng phụ"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => {
                    setError(null);
                    setZipEntries(null);
                    setZipName(null);
                    onRemoveTrack('secondary');
                  }}
                  size="icon-xs"
                  title="Xoá dòng phụ"
                  type="button"
                  variant="ghost"
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              ) : null}
            </div>

            {showAiControl ? (
              <>
                <div className="flex min-w-0 items-center justify-between gap-2 border-t border-foreground/10 pt-1.5">
                  <label
                    className="flex min-w-0 flex-1 cursor-pointer flex-col"
                    htmlFor="riff-external-subtitle-ai-mode"
                  >
                    <span className="text-[11px] leading-tight font-black">
                      Dịch AI
                    </span>
                    <span className="truncate text-[10px] leading-tight font-bold text-muted-foreground">
                      Dòng phụ tiếng Việt
                    </span>
                  </label>
                  <Switch
                    aria-label="Dịch AI"
                    checked={aiMode}
                    id="riff-external-subtitle-ai-mode"
                    onCheckedChange={(next) => onAiModeChange(next)}
                    size="sm"
                  />
                </div>
                <p
                  className={cn(
                    'min-h-4 truncate text-[10px] leading-tight font-bold',
                    aiHintIsError
                      ? 'text-destructive'
                      : 'text-muted-foreground',
                  )}
                  role={aiHintIsError ? 'alert' : 'status'}
                  title={aiHint}
                >
                  {aiHint}
                </p>
              </>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5 rounded-md border-2 border-foreground/15 bg-muted/40 px-2 py-1.5">
            <div className="flex min-w-0 items-center gap-1">
              <Input
                aria-label="Tên phim để tìm phụ đề"
                className="h-7 min-w-0 flex-1 border-2 border-foreground text-[11px] font-bold"
                maxLength={EXTERNAL_SUBTITLE_MAX_QUERY_LENGTH}
                onChange={(event) => {
                  queryEditedRef.current = true;
                  setQuery(event.currentTarget.value);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void runSearch();
                  }
                }}
                placeholder="Tên phim"
                value={query}
              />
              <Select
                items={EXTERNAL_SUBTITLE_FILTER_OPTIONS}
                onValueChange={(next) => {
                  if (typeof next === 'string') {
                    setLanguageFilter(next);
                  }
                }}
                value={languageFilter}
              >
                <SelectTrigger
                  aria-label="Lọc ngôn ngữ phụ đề"
                  className="h-7 w-[78px] shrink-0 border-2 border-foreground px-1.5 text-[10px] font-black"
                  size="sm"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXTERNAL_SUBTITLE_FILTER_OPTIONS.map((option) => (
                    <SelectItem
                      className="text-[11px] font-bold"
                      key={option.value}
                      value={option.value}
                    >
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                aria-label="Tìm phụ đề"
                className="h-7 shrink-0 gap-1 px-2 text-[11px] font-black"
                disabled={searching}
                onClick={() => void runSearch()}
                size="sm"
                type="button"
              >
                {searching ? (
                  <Loader2
                    aria-hidden="true"
                    className="size-3.5 animate-spin"
                  />
                ) : (
                  <Search aria-hidden="true" className="size-3.5" />
                )}
                Tìm
              </Button>
            </div>

            {!settings.providers.subdl && !settings.providers.opensubtitles ? (
              <p className="text-[10px] leading-tight font-bold text-muted-foreground">
                Chưa có key: vẫn tìm bằng MySubs và OpenSubtitles v3.
              </p>
            ) : null}

            {searching ? (
              <p
                className="text-[10px] leading-tight font-bold text-muted-foreground"
                role="status"
              >
                Đang tìm trên các nguồn…
              </p>
            ) : null}

            {searchError !== null ? (
              <p
                className="text-[10px] leading-tight font-bold text-destructive"
                role="alert"
              >
                {searchError}
              </p>
            ) : null}

            {providerStatuses.length > 0 ? (
              <ul
                aria-label="Trạng thái từng nguồn"
                className="flex flex-col gap-0.5"
              >
                {providerStatuses.map((status) => {
                  const copy = externalSubtitleProviderStatusCopy(status);
                  return (
                    <li
                      className={cn(
                        'flex min-w-0 items-baseline gap-1 text-[10px] leading-tight font-bold',
                        status.state === 'error'
                          ? 'text-destructive'
                          : 'text-muted-foreground',
                      )}
                      key={status.provider}
                    >
                      <span className="shrink-0 font-black text-foreground">
                        {EXTERNAL_SUBTITLE_PROVIDER_LABELS[status.provider]}
                      </span>
                      <span className="min-w-0 truncate" title={copy}>
                        {copy}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : null}

            {searchResults.length > 0 ? (
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                  Kết quả ({searchResults.length})
                </span>
                <ul
                  aria-label="Kết quả phụ đề"
                  className="flex max-h-44 flex-col gap-1 overflow-y-auto pr-0.5"
                >
                  {searchResults.map((result) => {
                    const downloads = formatExternalSubtitleDownloads(
                      result.downloads,
                    );
                    const busy = downloading?.id === result.id;
                    const providerLabel =
                      EXTERNAL_SUBTITLE_PROVIDER_LABELS[result.provider];
                    const languageLabel = externalSubtitleLanguageLabel(
                      result.language,
                    );
                    return (
                      <li
                        className="flex flex-col gap-0.5 rounded-md border-2 border-foreground/15 bg-card px-1.5 py-1"
                        key={`${result.provider}:${result.id}`}
                      >
                        <div className="flex min-w-0 items-center gap-1">
                          <Badge
                            className="h-4 max-w-[104px] shrink-0 truncate px-1.5 text-[10px] font-black"
                            title={providerLabel}
                            variant="secondary"
                          >
                            {providerLabel}
                          </Badge>
                          <Badge
                            className="h-4 max-w-[88px] shrink-0 truncate px-1.5 text-[10px] font-black"
                            title={languageLabel}
                            variant="outline"
                          >
                            {languageLabel}
                          </Badge>
                          {downloads !== null ? (
                            <span className="ml-auto flex shrink-0 items-center gap-0.5 text-[10px] font-bold text-muted-foreground">
                              <Download
                                aria-hidden="true"
                                className="size-3"
                              />
                              {downloads}
                            </span>
                          ) : null}
                        </div>
                        <div className="flex min-w-0 items-center gap-1">
                          <span
                            className="min-w-0 flex-1 truncate text-[11px] font-bold"
                            title={result.name}
                          >
                            {result.name}
                          </span>
                          <Button
                            aria-label={`Chọn làm phụ đề chính: ${result.name}`}
                            className="h-6 shrink-0 px-1.5 text-[10px] font-black"
                            disabled={downloading !== null}
                            onClick={() =>
                              void downloadResult(result, 'primary')
                            }
                            size="xs"
                            type="button"
                            variant="default"
                          >
                            {busy && downloading?.slot === 'primary' ? (
                              <Loader2
                                aria-hidden="true"
                                className="size-3 animate-spin"
                              />
                            ) : null}
                            Chính
                          </Button>
                          <Button
                            aria-label={`Chọn làm phụ đề phụ: ${result.name}`}
                            className="h-6 shrink-0 px-1.5 text-[10px] font-black"
                            disabled={downloading !== null}
                            onClick={() =>
                              void downloadResult(result, 'secondary')
                            }
                            size="xs"
                            type="button"
                            variant="outline"
                          >
                            {busy && downloading?.slot === 'secondary' ? (
                              <Loader2
                                aria-hidden="true"
                                className="size-3 animate-spin"
                              />
                            ) : null}
                            Phụ
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </div>

          {track !== null || secondaryTrack !== null ? (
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
              'flex flex-col gap-2 rounded-lg border-2 border-dashed p-2 transition-colors',
              dragging
                ? 'border-primary bg-primary/10'
                : 'border-foreground/25 bg-muted/30',
            )}
          >
            <div className="flex items-center gap-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md border-2 border-foreground bg-card text-primary">
                {loading ? (
                  <Loader2
                    aria-hidden="true"
                    className="size-3.5 animate-spin"
                  />
                ) : (
                  <Upload aria-hidden="true" className="size-3.5" />
                )}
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
                aria-label={
                  loadSlot === 'primary'
                    ? 'Chọn file cho dòng chính'
                    : 'Chọn file cho dòng phụ'
                }
                disabled={loading}
                onClick={() => openFilePicker()}
                size="xs"
                title={
                  loadSlot === 'primary'
                    ? 'Chọn file cho dòng chính'
                    : 'Chọn file cho dòng phụ'
                }
                type="button"
                variant="default"
              >
                Chọn file
              </Button>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold text-muted-foreground">
                Nạp vào
              </span>
              {(['primary', 'secondary'] as const).map((slot) => (
                <Button
                  aria-pressed={loadSlot === slot}
                  className="h-6 px-2 text-[10px] font-black"
                  key={slot}
                  onClick={() => pickLoadSlot(slot)}
                  size="xs"
                  type="button"
                  variant={loadSlot === slot ? 'default' : 'outline'}
                >
                  {slot === 'primary' ? 'Chính' : 'Phụ'}
                </Button>
              ))}
            </div>
            <input
              accept=".srt,.vtt,.zip"
              className="hidden"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) {
                  void loadFile(file, loadSlotRef.current);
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

          {remoteEntries !== null ? (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                  Chọn file trong ZIP cho dòng{' '}
                  {zipSlot === 'primary' ? 'chính' : 'phụ'}
                </p>
                <span className="shrink-0 text-[10px] font-bold text-muted-foreground">
                  {remoteEntries.length} file
                </span>
              </div>
              {remoteZipName !== null ? (
                <p className="truncate text-[10px] font-bold text-muted-foreground">
                  {remoteZipName}
                </p>
              ) : null}
              <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                {remoteEntries.map((entry) => (
                  <li key={entry.name}>
                    <Button
                      className="h-7 w-full justify-start gap-1.5 px-2 text-left"
                      onClick={() => chooseRemoteEntry(entry)}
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

          {zipEntries !== null ? (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                  Chọn file trong ZIP cho dòng{' '}
                  {zipSlot === 'primary' ? 'chính' : 'phụ'}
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
            </>
          )}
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
