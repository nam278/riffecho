/**
 * The one mobile bottom sheet (mobile spec §6.8, owner request
 * 2026-12-24): grab bar, title and Đóng stay put over a scrolling body,
 * an optional footer below it. Dragged down, or closed by the backdrop,
 * Đóng, Escape or Android Back, it runs `onClose` once. With the keyboard
 * up it keeps to the part of the screen still visible. Mounted only
 * while open; it draws inline, so the screen swipe sees a dialog.
 */
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { X } from 'lucide-react';

import { cn } from '@/lib/utils';

import { useBackDismiss } from '@/app/use-back';
import { prefersReducedMotion } from '@/app/reduced-motion';
import {
  releaseSheetStyles,
  SHEET_SLIDE_MS,
  slideSheetAway,
  useSheetDrag,
} from '@/app/use-sheet-drag';
import { useVisibleViewport } from '@/app/use-visible-viewport';

/** Exit keyframes run 150ms; the slack keeps the end state on screen. */
const SHEET_EXIT_MS = 160;

const SAFE_BOTTOM =
  'pb-[max(1rem,env(safe-area-inset-bottom),var(--safe-area-inset-bottom,0px))]';

type DataAttributes = Record<`data-${string}`, string>;

type FocusTarget = () => HTMLElement | null | undefined;

export type BottomSheetProps = {
  onClose: () => void;
  /** Names the dialog. */
  title: ReactNode;
  titleClassName?: string;
  /** Above the title. */
  eyebrow?: ReactNode;
  /** Before the title: a back button. */
  leading?: ReactNode;
  /** After the title, left of Đóng. */
  action?: ReactNode;
  /** Under the title, never scrolled away. */
  fixed?: ReactNode;
  footer?: ReactNode;
  /** The scrolling part; a function is handed the close path. */
  children: ReactNode | ((close: () => void) => ReactNode);
  /** A new value starts the body at its top and takes the focus again. */
  scrollKey?: string;
  /** Takes the focus instead of Đóng. */
  initialFocus?: FocusTarget;
  /** Takes the focus once the sheet is gone. */
  returnFocus?: FocusTarget;
  panelClassName?: string;
  bodyClassName?: string;
  footerClassName?: string;
  backdropProps?: DataAttributes;
  closeProps?: DataAttributes;
};

export function BottomSheet({
  onClose,
  title,
  titleClassName = 'text-base leading-snug font-black',
  eyebrow,
  leading,
  action,
  fixed,
  footer,
  children,
  scrollKey,
  initialFocus,
  returnFocus,
  panelClassName,
  bodyClassName,
  footerClassName,
  backdropProps,
  closeProps,
}: BottomSheetProps) {
  const titleId = useId();
  const layerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const closingRef = useRef(false);
  const timerRef = useRef<number | undefined>(undefined);
  const [closing, setClosing] = useState(false);

  /** The one way out; `dragged` leaves from where the finger let go. */
  const close = (dragged = false) => {
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    if (closingRef.current || panel === null || backdrop === null) return;
    closingRef.current = true;
    if (prefersReducedMotion()) {
      latest.current.onClose();
      return;
    }
    if (dragged) {
      slideSheetAway(panel, backdrop);
    } else {
      releaseSheetStyles(panel, backdrop);
      setClosing(true);
    }
    timerRef.current = window.setTimeout(
      () => latest.current.onClose(),
      dragged ? SHEET_SLIDE_MS : SHEET_EXIT_MS,
    );
  };

  const latest = useRef({ close, onClose, initialFocus, returnFocus });
  // Synced after commit, not during render.
  useEffect(() => {
    latest.current = { close, onClose, initialFocus, returnFocus };
  });

  useBackDismiss(true, () => close());
  useVisibleViewport(layerRef, () => closingRef.current);
  useSheetDrag(panelRef, backdropRef, {
    isClosing: () => closingRef.current,
    dismiss: () => close(true),
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') latest.current.close();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(timerRef.current);
      latest.current.returnFocus?.()?.focus();
    };
  }, []);

  useEffect(() => {
    (latest.current.initialFocus?.() ?? closeRef.current)?.focus();
  }, [scrollKey]);

  return (
    <div
      aria-labelledby={titleId}
      aria-modal="true"
      // A size container: the panel's height limits follow what can be seen.
      className="fixed inset-0 z-50 flex items-end justify-center [container-type:size]"
      ref={layerRef}
      role="dialog"
    >
      <button
        {...backdropProps}
        aria-hidden="true"
        className={cn(
          'absolute inset-0 bg-foreground/40',
          closing ? 'lookup-backdrop-out' : 'lookup-backdrop-in',
        )}
        onClick={() => close()}
        ref={backdropRef}
        tabIndex={-1}
        type="button"
      />
      <div
        className={cn(
          'relative flex max-h-[85%] w-full max-w-[560px] flex-col overflow-hidden rounded-t-2xl border-2 border-b-0 border-foreground bg-card',
          panelClassName,
          closing
            ? 'lookup-sheet-out pointer-events-none'
            : 'lookup-sheet-in',
        )}
        ref={panelRef}
      >
        <div className="shrink-0 touch-none px-4 pt-4 pb-2" data-sheet-header="">
          <div
            aria-hidden="true"
            className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-foreground/30"
          />
          <button
            {...closeProps}
            aria-label="Đóng"
            className="absolute top-2 right-2 grid min-h-11 min-w-11 place-items-center rounded-md"
            onClick={() => close()}
            ref={closeRef}
            type="button"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
          <div className="flex items-center gap-3 pr-12 select-none">
            {leading}
            <div className="min-w-0 flex-1">
              {eyebrow}
              <h2 className={titleClassName} id={titleId}>
                {title}
              </h2>
            </div>
            {action}
          </div>
          {fixed}
        </div>
        <div
          className={cn(
            // `relative`: nothing absolute in the content escapes the scroll.
            'relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4',
            footer === undefined ? SAFE_BOTTOM : 'pb-3',
            bodyClassName,
          )}
          data-sheet-body=""
          key={scrollKey}
        >
          {typeof children === 'function' ? children(() => close()) : children}
        </div>
        {footer === undefined ? null : (
          <div
            className={cn('shrink-0 px-4', SAFE_BOTTOM, footerClassName)}
            data-sheet-footer=""
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
