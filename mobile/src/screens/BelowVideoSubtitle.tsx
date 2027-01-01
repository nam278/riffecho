/**
 * Mobile below-video subtitle row (owner request 2027-01-01): renders the
 * active Xem sentence directly under the video frame, using the shared
 * `lib/page-subtitle-style` resolver (`below` surface) wrapped by the mobile
 * resolver so the automatic row follows the app's semantic tokens instead of
 * YouTube's white/black row. Pure presentation; visibility, translation
 * placeholder and resolved colors come from `@/state/subtitle-overlay`.
 * Only shown in Xem; the fullscreen stage covers it.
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

export function BelowVideoSubtitle({
  view,
  lookupEnabled,
}: {
  view: SubtitleOverlayView;
  lookupEnabled: boolean;
}) {
  return (
    <section
      aria-label="Phụ đề RiffEcho"
      className={`shrink-0 text-center select-none ${
        view.borderColor === null ? '' : 'border-b'
      }`}
      data-riffecho-subtitle="below"
      style={{
        background: view.background,
        ...(view.borderColor === null
          ? {}
          : { borderBottomColor: view.borderColor }),
      }}
    >
      <div className="px-4 pt-2 pb-2.5">
        <p
          className="m-0"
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
