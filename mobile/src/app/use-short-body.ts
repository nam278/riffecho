/**
 * Whether a sheet's middle is too short to hold its other parts and a usable
 * scroll area: large text, landscape, or the keyboard up. The sheet then lets
 * the whole middle scroll as one instead of boxing that area.
 */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';

const px = (value: string): number => Number.parseFloat(value) || 0;

/** Text-sized: less than this of a longer area is a peephole. */
const USABLE_REM = 10;

/** What `area`, a direct child of the sheet's body, can do with at least. */
function usable(area: HTMLElement, style: CSSStyleDeclaration): number {
  const rem = px(getComputedStyle(document.documentElement).fontSize) || 16;
  const most = Math.min(area.scrollHeight, USABLE_REM * rem);
  return Math.max(px(style.minHeight), most);
}

/**
 * The heights read are rounded one by one and can disagree by a pixel or two,
 * so a short middle goes back only once there is clearly room again.
 */
const SPARE_PX = 4;

function isShort(
  area: HTMLElement,
  body: HTMLElement,
  wasShort: boolean,
): boolean {
  let needed = 0;
  for (const child of Array.from(body.children) as HTMLElement[]) {
    const style = getComputedStyle(child);
    if (style.position === 'absolute') continue;
    const own = child === area ? usable(area, style) : child.offsetHeight;
    needed += own + px(style.marginTop) + px(style.marginBottom);
  }
  const padding = getComputedStyle(body);
  needed += px(padding.paddingTop) + px(padding.paddingBottom);
  return wasShort
    ? needed >= body.clientHeight - SPARE_PX
    : needed > body.clientHeight + 1;
}

export function useShortBody(areaRef: RefObject<HTMLElement | null>): boolean {
  const [short, setShort] = useState(false);
  const last = useRef(false);

  const measure = () => {
    const area = areaRef.current;
    if (!area?.parentElement) return;
    last.current = isShort(area, area.parentElement, last.current);
    setShort(last.current);
  };

  // What is in the middle changes with the chat.
  useLayoutEffect(measure);

  // Rotation, the keyboard and text size change the room without a render.
  useEffect(() => {
    const body = areaRef.current?.parentElement;
    if (!body || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(body);
    return () => observer.disconnect();
  }, []);

  return short;
}
