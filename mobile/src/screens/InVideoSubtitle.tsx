/**
 * Mobile in-video subtitle overlay (owner request 2026-12-15): renders the
 * active Xem sentence (EN + VI when translation is on) over the YouTube
 * iframe with the extension's in-video subtitle style. Pure presentation;
 * visibility, translation placeholder and resolved styles come from
 * `@/state/subtitle-overlay` (shared `lib/page-subtitle-style` resolver).
 * Pointer events stay off so YouTube's seek/volume controls keep working;
 * when lookup is enabled only the EN line accepts pointers for tap-word
 * lookup, while the VI line and the rest of the overlay pass through.
 */
import type { CSSProperties } from 'react';

import type {
  SubtitleOverlayLineStyle,
  SubtitleOverlayView,
} from '@/state/subtitle-overlay';

function lineStyle(style: SubtitleOverlayLineStyle): CSSProperties {
  return {
    color: style.color,
    fontFamily: style.fontFamily,
    fontWeight: style.fontWeight,
    fontStyle: style.fontStyle,
    fontSize: style.fontSize,
    lineHeight: style.lineHeight,
    opacity: style.opacity,
    textShadow: style.textShadow,
    textWrap: 'balance',
    overflowWrap: 'break-word',
    fontSynthesis: 'weight style',
  };
}

export function InVideoSubtitle({
  view,
  lookupEnabled,
}: {
  view: SubtitleOverlayView;
  lookupEnabled: boolean;
}) {
  return (
    <section
      aria-label="Phụ đề RiffEcho"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-10 text-center select-none"
      data-riffecho-subtitle="in-video"
    >
      <div
        className="pointer-events-none px-[7%] pb-1 text-center"
        style={{ background: view.background }}
      >
        <p
          className={`m-0${lookupEnabled ? ' pointer-events-auto' : ''}`}
          data-lookup-text={lookupEnabled ? '' : undefined}
          lang="en"
          style={lineStyle(view.enStyle)}
        >
          {view.en}
        </p>
        {view.vi !== null ? (
          <p className="m-0 mt-[3px]" lang="vi" style={lineStyle(view.viStyle)}>
            {view.vi}
          </p>
        ) : view.reserveVi ? (
          <p
            aria-hidden="true"
            className="m-0 mt-[3px]"
            lang="vi"
            style={lineStyle(view.viStyle)}
          >
            &#160;
          </p>
        ) : null}
      </div>
    </section>
  );
}
