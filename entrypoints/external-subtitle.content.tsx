/**
 * External subtitles on every non-YouTube HTML5 video page (v1.50, #282).
 *
 * Each frame (including cross-origin iframes) finds the best visible `<video>`
 * in its own document, mounts one fixed Shadow DOM surface over the frame
 * viewport and follows the video's rect/fullscreen state. The surface renders
 * the floating "Phụ đề" button, the local-file loader popover and the
 * in-video subtitle overlay; the parsed track stays in frame memory until the
 * page URL changes. Settings arrive as a background slice (content scripts
 * cannot read storage) and updates are broadcast live.
 */

import { createRoot, type Root } from 'react-dom/client';
import {
  createShadowRootUi,
  type ShadowRootContentScriptUi,
} from 'wxt/utils/content-script-ui/shadow-root';

import { ExternalSubtitleSurface } from '@/features/external-subtitle/components/ExternalSubtitleSurface';
import {
  EXTERNAL_SUBTITLE_SETTINGS_REQUEST,
  isExternalSubtitleSettingsMessage,
  isExternalSubtitleSettingsResponse,
  pickExternalSubtitleSettings,
  type ExternalSubtitleSettings,
} from '@/lib/external-subtitle-settings';
import {
  externalSubtitlePageKey,
  type ExternalSubtitleTrack,
} from '@/lib/external-subtitle';
import {
  pickExternalSubtitleVideo,
  type ExternalSubtitleVideoCandidate,
} from '@/lib/external-subtitle-video';
import { PAGE_SUBTITLE_HOST_MOVED_EVENT } from '@/lib/page-subtitle';
import { DEFAULT_SETTINGS } from '@/lib/storage';

import '@/styles/external-subtitle.css';

const TICK_MS = 300;
const SETTINGS_ATTEMPTS = 3;
const SETTINGS_RETRY_MS = 300;

type PromotedFullscreen = {
  wrapper: HTMLDivElement;
  video: HTMLVideoElement;
  originalParent: HTMLElement;
  nextSibling: Node | null;
  videoStyle: string | null;
};

export default defineContentScript({
  matches: ['<all_urls>'],
  excludeMatches: [
    '*://youtube.com/*',
    '*://*.youtube.com/*',
    '*://youtube-nocookie.com/*',
    '*://*.youtube-nocookie.com/*',
  ],
  allFrames: true,
  cssInjectionMode: 'ui',
  runAt: 'document_idle',
  async main(ctx) {
    let settings: ExternalSubtitleSettings | null = null;
    let settingsLoaded = false;
    let settingsReceived = false;

    let loadedTrack: ExternalSubtitleTrack | null = null;
    let lastPageKey: string | null = null;
    let targetVideo: HTMLVideoElement | null = null;

    let ui: ShadowRootContentScriptUi<Root> | null = null;
    let uiPromise: Promise<ShadowRootContentScriptUi<Root>> | null = null;
    let uiEpoch = 0;
    let root: Root | null = null;
    let shadowRoot: ShadowRoot | null = null;
    let active = false;
    let rectFrame: number | null = null;
    let promoted: PromotedFullscreen | null = null;
    let promoting = false;

    const defaultHome = (): HTMLElement =>
      document.body ?? document.documentElement;

    const render = (): void => {
      if (
        root === null ||
        settings === null ||
        targetVideo === null ||
        !active
      ) {
        return;
      }
      root.render(
        <ExternalSubtitleSurface
          onTrackChange={(next) => {
            loadedTrack = next;
            render();
          }}
          settings={settings}
          shadowRoot={shadowRoot}
          track={loadedTrack}
          video={targetVideo}
        />,
      );
    };

    const setHostRect = (): void => {
      const host = ui?.shadowHost;
      const video = targetVideo;
      if (!host || !video) {
        return;
      }
      const rect = video.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      host.style.setProperty('--riff-es-left', `${rect.left}px`);
      host.style.setProperty('--riff-es-top', `${rect.top}px`);
      host.style.setProperty('--riff-es-width', `${rect.width}px`);
      host.style.setProperty('--riff-es-height', `${rect.height}px`);
    };

    const updateRectNow = (): void => {
      rectFrame = null;
      setHostRect();
    };

    const scheduleRectUpdate = (): void => {
      if (rectFrame !== null) {
        return;
      }
      rectFrame = requestAnimationFrame(updateRectNow);
    };

    const moveHostTo = (parent: HTMLElement): void => {
      const host = ui?.shadowHost;
      if (!host || host.parentElement === parent) {
        return;
      }
      parent.append(host);
      window.dispatchEvent(new CustomEvent(PAGE_SUBTITLE_HOST_MOVED_EVENT));
    };

    const restorePromoted = (): void => {
      const current = promoted;
      if (current === null) {
        return;
      }
      promoted = null;
      const { wrapper, video, originalParent, nextSibling, videoStyle } =
        current;
      if (video.parentElement === wrapper) {
        if (videoStyle === null) {
          video.removeAttribute('style');
        } else {
          video.setAttribute('style', videoStyle);
        }
        const reference =
          nextSibling !== null && nextSibling.parentNode === originalParent
            ? nextSibling
            : null;
        originalParent.insertBefore(video, reference);
      }
      wrapper.remove();
      moveHostTo(defaultHome());
    };

    /**
     * Best effort for sites that fullscreen the `<video>` element itself:
     * wrap video + host in a container and ask the browser to fullscreen the
     * wrapper instead, restoring the page if the browser refuses.
     */
    const promoteVideoFullscreen = async (
      video: HTMLVideoElement,
    ): Promise<void> => {
      if (promoted !== null || promoting) {
        return;
      }
      const originalParent = video.parentElement;
      if (originalParent === null) {
        return;
      }
      promoting = true;
      const wrapper = document.createElement('div');
      wrapper.setAttribute('data-riff-external-subtitle-fullscreen', '');
      wrapper.style.cssText =
        'position:fixed;inset:0;width:100vw;height:100vh;background:#000;display:flex;align-items:center;justify-content:center;';
      const videoStyle = video.getAttribute('style');
      const nextSibling = video.nextSibling;
      originalParent.insertBefore(wrapper, video);
      wrapper.appendChild(video);
      video.style.width = '100%';
      video.style.height = '100%';
      video.style.objectFit = 'contain';
      const host = ui?.shadowHost;
      if (host) {
        wrapper.appendChild(host);
      }
      promoted = {
        wrapper,
        video,
        originalParent,
        nextSibling,
        videoStyle,
      };
      try {
        await wrapper.requestFullscreen();
      } catch {
        if (promoted?.wrapper === wrapper) {
          restorePromoted();
        }
      } finally {
        promoting = false;
      }
    };

    const syncHostParent = (): void => {
      const host = ui?.shadowHost;
      if (!host) {
        return;
      }
      const fullscreen = document.fullscreenElement;
      if (promoted !== null) {
        if (promoting || fullscreen === promoted.wrapper) {
          return;
        }
        restorePromoted();
      }
      const video = targetVideo;
      if (video === null) {
        moveHostTo(defaultHome());
        return;
      }
      if (fullscreen instanceof HTMLElement) {
        if (fullscreen === video) {
          void promoteVideoFullscreen(video);
          return;
        }
        if (
          fullscreen !== document.documentElement &&
          fullscreen !== document.body &&
          fullscreen.contains(video)
        ) {
          moveHostTo(fullscreen);
          return;
        }
      }
      moveHostTo(defaultHome());
    };

    const ensureUi = async (): Promise<ShadowRootContentScriptUi<Root>> => {
      if (ui !== null) {
        return ui;
      }
      const epoch = uiEpoch;
      if (uiPromise === null) {
        uiPromise = createShadowRootUi<Root>(ctx, {
          name: 'riff-external-subtitle',
          position: 'inline',
          anchor: () => document.body ?? document.documentElement,
          append: (anchor, host) => {
            anchor.append(host);
          },
          onMount(container, shadow, shadowHost) {
            shadowHost.setAttribute('data-riff-external-subtitle', '');
            const mountedRoot = createRoot(container);
            if (epoch === uiEpoch) {
              shadowRoot = shadow;
              root = mountedRoot;
              render();
            }
            return mountedRoot;
          },
          onRemove(mountedRoot) {
            mountedRoot?.unmount();
            if (root === mountedRoot) {
              root = null;
              shadowRoot = null;
            }
          },
        });
      }

      try {
        const mounted = await uiPromise;
        if (epoch !== uiEpoch) {
          mounted.remove();
          throw new Error('stale-external-subtitle-ui');
        }
        ui = mounted;
        return mounted;
      } catch (error) {
        if (epoch === uiEpoch) {
          uiPromise = null;
        }
        throw error;
      }
    };

    const start = async (video: HTMLVideoElement): Promise<void> => {
      if (active) {
        return;
      }
      active = true;
      try {
        const mounted = await ensureUi();
        if (!active || settings === null || targetVideo === null) {
          return;
        }
        if (mounted.mounted === undefined) {
          mounted.mount();
        }
        syncHostParent();
        setHostRect();
        render();
      } catch {
        active = false;
      }
    };

    const stop = (): void => {
      if (!active && ui === null) {
        targetVideo = null;
        return;
      }
      active = false;
      uiEpoch += 1;
      if (rectFrame !== null) {
        cancelAnimationFrame(rectFrame);
        rectFrame = null;
      }
      restorePromoted();
      ui?.remove();
      ui = null;
      uiPromise = null;
      root = null;
      shadowRoot = null;
      targetVideo = null;
    };

    const findTargetVideo = (): HTMLVideoElement | null => {
      const candidates: ExternalSubtitleVideoCandidate<HTMLVideoElement>[] =
        [];
      for (const video of document.querySelectorAll('video')) {
        if (!(video instanceof HTMLVideoElement)) {
          continue;
        }
        const rect = video.getBoundingClientRect();
        const style = window.getComputedStyle(video);
        const opacity = Number.parseFloat(style.opacity);
        candidates.push({
          video,
          width: rect.width,
          height: rect.height,
          display: style.display,
          visibility: style.visibility,
          opacity: Number.isFinite(opacity) ? opacity : 1,
          intersectsViewport:
            rect.right > 0 &&
            rect.bottom > 0 &&
            rect.left < window.innerWidth &&
            rect.top < window.innerHeight,
          playing: !video.paused && !video.ended,
        });
      }
      return pickExternalSubtitleVideo(candidates);
    };

    const tick = (): void => {
      if (!settingsLoaded || settings === null) {
        return;
      }
      const pageKey = externalSubtitlePageKey(location.href);
      if (pageKey !== lastPageKey) {
        lastPageKey = pageKey;
        loadedTrack = null;
        if (active) {
          render();
        }
      }
      if (!settings.enabled) {
        if (active || ui !== null) {
          stop();
        }
        return;
      }
      const video = findTargetVideo();
      if (video === null) {
        if (active || ui !== null) {
          stop();
        }
        return;
      }
      if (video !== targetVideo) {
        targetVideo = video;
        if (active) {
          syncHostParent();
          scheduleRectUpdate();
          render();
        }
      }
      if (!active) {
        void start(video);
        return;
      }
      syncHostParent();
      scheduleRectUpdate();
    };

    const applySettings = (next: ExternalSubtitleSettings): void => {
      settings = next;
      if (!next.enabled) {
        if (active || ui !== null) {
          stop();
        }
        return;
      }
      if (active) {
        syncHostParent();
        scheduleRectUpdate();
        render();
      } else {
        tick();
      }
    };

    const requestSettings = async (): Promise<ExternalSubtitleSettings | null> => {
      for (let attempt = 0; attempt < SETTINGS_ATTEMPTS; attempt += 1) {
        try {
          const response: unknown = await chrome.runtime.sendMessage(
            EXTERNAL_SUBTITLE_SETTINGS_REQUEST,
          );
          if (isExternalSubtitleSettingsResponse(response) && response.ok) {
            return response.settings;
          }
        } catch {
          // The worker may still be starting; retry briefly.
        }
        if (attempt < SETTINGS_ATTEMPTS - 1) {
          await delay(SETTINGS_RETRY_MS);
        }
      }
      return null;
    };

    const handleRuntimeMessage = (message: unknown): void => {
      if (isExternalSubtitleSettingsMessage(message)) {
        settingsReceived = true;
        applySettings(message.settings);
      }
    };

    const handleViewportChange = (): void => {
      scheduleRectUpdate();
    };

    const handleFullscreenChange = (): void => {
      syncHostParent();
      scheduleRectUpdate();
    };

    const handleMediaActivity = (): void => {
      tick();
      scheduleRectUpdate();
    };

    const handlePageShow = (): void => {
      tick();
    };

    chrome.runtime.onMessage.addListener(handleRuntimeMessage);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('scroll', handleViewportChange, true);
    document.addEventListener('play', handleMediaActivity, true);
    document.addEventListener('pause', handleMediaActivity, true);
    document.addEventListener('loadedmetadata', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange, true);
    window.addEventListener('pageshow', handlePageShow);
    window.visualViewport?.addEventListener('resize', handleViewportChange);
    window.visualViewport?.addEventListener('scroll', handleViewportChange);
    const tickId = window.setInterval(tick, TICK_MS);

    const initial = await requestSettings();
    settingsLoaded = true;
    if (!settingsReceived) {
      applySettings(
        initial ?? pickExternalSubtitleSettings(DEFAULT_SETTINGS),
      );
    }
    tick();

    ctx.onInvalidated(() => {
      window.clearInterval(tickId);
      chrome.runtime.onMessage.removeListener(handleRuntimeMessage);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('scroll', handleViewportChange, true);
      document.removeEventListener('play', handleMediaActivity, true);
      document.removeEventListener('pause', handleMediaActivity, true);
      document.removeEventListener(
        'loadedmetadata',
        handleViewportChange,
        true,
      );
      window.removeEventListener('resize', handleViewportChange, true);
      window.removeEventListener('pageshow', handlePageShow);
      window.visualViewport?.removeEventListener('resize', handleViewportChange);
      window.visualViewport?.removeEventListener('scroll', handleViewportChange);
      stop();
    });
  },
});

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
