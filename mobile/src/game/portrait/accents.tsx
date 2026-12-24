// Ported verbatim from riff/features/dictation-game for mobile P3 (#178); mobile-only changes: none (imports resolve via mobile aliases).
import type { ComponentType } from 'react';

import type {
  DictationGamePortraitAccent,
  DictationGamePortraitSpec,
} from '../art';
import { INK, InkStroke, PAPER } from './svg';

type AccentProps = { spec: DictationGamePortraitSpec };
type AccentRenderer = ComponentType<AccentProps>;
/** At least one layer: behind the cloud (`back`) or over the bust (`front`). */
type AccentLayers = { back?: AccentRenderer; front?: AccentRenderer } & (
  | { back: AccentRenderer }
  | { front: AccentRenderer }
);

/*
 * Every accent root carries `data-accent` plus `data-part`: `staff` for the
 * held weapons components/game/battle.css raises during a strike, `accent` for the
 * rest.
 */

function FanAccent({ spec }: AccentProps) {
  return (
    <g data-accent="fan" data-part="accent">
      <path
        d="M39 10A18 18 0 0 1 57 31H39Z"
        fill={spec.palette.accent}
        opacity="0.85"
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.6"
      />
      <path
        d="M41 12 49 31M46 10 54 31M39 20H57"
        fill="none"
        opacity="0.55"
        stroke={INK}
        strokeWidth="1"
      />
    </g>
  );
}

function ShellAccent({ spec }: AccentProps) {
  return (
    <g data-accent="shell" data-part="accent">
      <path
        d="M8.5 52Q9 35 32 33.5Q55 35 55.5 52Q55 56 51 58H13Q9 56 8.5 52Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <path
        d="M12.5 44 18 48.5 17 57M51.5 44 46 48.5 47 57M9 51.5h8.6M55 51.5h-8.6M20 38.5 23 43M44 38.5 41 43"
        fill="none"
        opacity="0.55"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.1"
      />
    </g>
  );
}

function BackUmbrellaAccent({ spec }: AccentProps) {
  return (
    <g data-accent="umbrella" data-part="accent">
      <path
        d="M36.6 22.6Q36.2 12.6 48 10.6Q59.8 12.6 59.4 22.6Q56.4 20.2 53.7 22.6Q50.8 20.2 48 22.6Q45.2 20.2 42.3 22.6Q39.6 20.2 36.6 22.6Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.6"
      />
      <path
        d="M48 11V22.4M42.4 13.6 41.4 22M53.6 13.6 54.6 22"
        fill="none"
        opacity="0.5"
        stroke={INK}
        strokeWidth="1"
      />
    </g>
  );
}

function WindAccent({ spec }: AccentProps) {
  return (
    <g
      data-accent="wind"
      data-part="accent"
      fill="none"
      opacity="0.8"
      stroke={spec.palette.accent}
      strokeLinecap="round"
      strokeWidth="1.8"
    >
      <path d="M8 22Q2 28 7 34Q11 38 7 43" />
      <path d="M57 20Q62 27 57 34" />
      <path d="M52 44Q46 49 52 54" />
    </g>
  );
}

function StaffAccent({ mirror, spec }: AccentProps & { mirror: boolean }) {
  return (
    <g
      data-accent={mirror ? 'mirror-staff' : 'staff'}
      data-part="staff"
    >
      <path
        d="M51.5 7V59"
        stroke={mirror ? INK : spec.palette.accent}
        strokeLinecap="round"
        strokeWidth="2.4"
      />
      <path
        d="M47.5 10h8M47.5 54h8"
        stroke={mirror ? spec.palette.accent : 'var(--primary)'}
        strokeLinecap="round"
        strokeWidth="2.6"
      />
      {mirror ? (
        <circle
          cx="51.5"
          cy="8"
          fill={spec.palette.accent}
          opacity="0.85"
          r="2.6"
          stroke={INK}
          strokeWidth="0.8"
        />
      ) : null}
    </g>
  );
}

const PlainStaffAccent: AccentRenderer = ({ spec }) => (
  <StaffAccent mirror={false} spec={spec} />
);
const MirrorStaffAccent: AccentRenderer = ({ spec }) => (
  <StaffAccent mirror spec={spec} />
);

function RakeAccent({ spec }: AccentProps) {
  return (
    <g data-accent="rake" data-part="staff">
      <path d="M52 17V58" stroke={INK} strokeLinecap="round" strokeWidth="2.2" />
      <path
        d="M46 17h12M46 11v6M50 11v6M54 11v6M58 11v6"
        fill="none"
        stroke={spec.palette.accent}
        strokeLinecap="round"
        strokeWidth="1.8"
      />
    </g>
  );
}

function SpadeAccent({ spec }: AccentProps) {
  return (
    <g data-accent="spade" data-part="staff">
      <path d="M52 15V58" stroke={INK} strokeLinecap="round" strokeWidth="2.2" />
      <path
        d="M46 14Q52 4 58 14Q52 11 46 14Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeWidth="1.2"
      />
    </g>
  );
}

function BonesAccent({ spec }: AccentProps) {
  return (
    <g data-accent="bones" data-part="accent">
      <path
        d="M44 50 57 44M44 44 57 50"
        stroke={spec.palette.accent}
        strokeLinecap="round"
        strokeWidth="2.4"
      />
      <circle cx="43" cy="50.5" fill={spec.palette.accent} r="1.6" />
      <circle cx="58" cy="43.5" fill={spec.palette.accent} r="1.6" />
      <circle cx="43" cy="43.5" fill={spec.palette.accent} r="1.6" />
      <circle cx="58" cy="50.5" fill={spec.palette.accent} r="1.6" />
    </g>
  );
}

function SackAccent({ spec }: AccentProps) {
  return (
    <g data-accent="sack" data-part="accent">
      <path
        d="M45 47Q42 38 50 37Q58 38 55 47Q53 54 50 54Q47 54 45 47Z"
        fill={spec.palette.accent}
        opacity="0.8"
        stroke={INK}
        strokeWidth="1.3"
      />
      <path d="M46 40 54 40" stroke={INK} strokeWidth="1.2" />
    </g>
  );
}

function BeadsAccent({ spec }: AccentProps) {
  return (
    <g
      data-accent="beads"
      data-part="accent"
      fill={spec.palette.accent}
      stroke={INK}
      strokeWidth="0.7"
    >
      <circle cx="24" cy="46" r="1.6" />
      <circle cx="28" cy="49" r="1.6" />
      <circle cx="32" cy="50" r="1.6" />
      <circle cx="36" cy="49" r="1.6" />
      <circle cx="40" cy="46" r="1.6" />
    </g>
  );
}

function CupAccent({ spec }: AccentProps) {
  return (
    <g data-accent="cup" data-part="accent">
      <path
        d="M44 46h11v7q0 3-3 3h-5q-3 0-3-3Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeWidth="1.3"
      />
      <path
        d="M55 48h2q2 0 2 2t-2 2h-2"
        fill="none"
        stroke={INK}
        strokeWidth="1.2"
      />
      <path
        d="M47 42Q45.5 39 47.5 37M51 42Q49.5 39 51.5 37"
        fill="none"
        opacity="0.7"
        stroke={PAPER}
        strokeLinecap="round"
        strokeWidth="1.1"
      />
    </g>
  );
}

function HourglassAccent({ spec }: AccentProps) {
  return (
    <g data-accent="hourglass" data-part="accent">
      <path
        d="M45 43h10L50 50l5 7H45l5-7Z"
        fill={spec.palette.accent}
        opacity="0.85"
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.2"
      />
      <path
        d="M44 42h12M44 58h12"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.4"
      />
    </g>
  );
}

function BellAccent({ spec }: AccentProps) {
  return (
    <g data-accent="bell" data-part="accent">
      <path
        d="M46 46q0-4 4-4t4 4l2 6H44Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.3"
      />
      <path d="M48 55h4" stroke={INK} strokeLinecap="round" strokeWidth="1.4" />
      <path d="M50 39v2" stroke={INK} strokeLinecap="round" strokeWidth="1.4" />
    </g>
  );
}

function GourdAccent({ spec }: AccentProps) {
  return (
    <g data-accent="gourd" data-part="accent">
      <path d="M52 41.6V39" stroke={INK} strokeLinecap="round" strokeWidth="1.4" />
      <path
        d="M52 41.5q-2.8 0-2.8 2.6 0 1.6 1.3 2.4-4 1.4-4 5.6 0 4.4 5.5 4.4t5.5-4.4q0-4.2-4-5.6 1.3-.8 1.3-2.4 0-2.6-2.8-2.6Z"
        fill="var(--chart-5)"
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.3"
      />
      <path
        d="M49.6 46.6h4.8"
        stroke={spec.palette.accent}
        strokeLinecap="round"
        strokeWidth="1.4"
      />
      <path
        d="M49 52.5Q49.5 50.5 51 50"
        fill="none"
        opacity="0.7"
        stroke={PAPER}
        strokeLinecap="round"
        strokeWidth="1"
      />
    </g>
  );
}

function EnvelopeAccent() {
  return (
    <g data-accent="envelope" data-part="accent" transform="rotate(12 50 50)">
      <rect
        fill="var(--destructive)"
        height="12.5"
        rx="1.2"
        stroke={INK}
        strokeWidth="1.3"
        width="10"
        x="45"
        y="44"
      />
      <path d="M45 47.5 50 50l5-2.5" fill="none" stroke={INK} strokeWidth="1" />
      <circle
        cx="50"
        cy="51.5"
        fill="var(--secondary)"
        r="1.8"
        stroke={INK}
        strokeWidth="0.7"
      />
    </g>
  );
}

function SpearAccent({ spec }: AccentProps) {
  return (
    <g data-accent="spear" data-part="staff">
      <path d="M50.5 17V58" stroke={INK} strokeLinecap="round" strokeWidth="2.2" />
      <path
        d="M50.5 6.5Q46.4 11 48.6 14.6Q49 12 50.5 11.5Q52 12 52.4 14.6Q54.6 11 50.5 6.5Z"
        fill={spec.palette.accent}
        opacity="0.9"
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="0.9"
      />
      <path
        d="M50.5 9.5 48.2 17h4.6Z"
        fill={PAPER}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.1"
      />
      <path
        d="M47.8 18h5.4"
        stroke="var(--secondary)"
        strokeLinecap="round"
        strokeWidth="2.2"
      />
    </g>
  );
}

function BangleAccent({ spec }: AccentProps) {
  return (
    <g data-accent="bangle" data-part="accent">
      <circle cx="50" cy="49.5" fill="none" r="6" stroke={INK} strokeWidth="4.4" />
      <circle
        cx="50"
        cy="49.5"
        fill="none"
        r="6"
        stroke={spec.palette.accent}
        strokeWidth="2.6"
      />
      <path
        d="M43.6 40.6l1.6 1.6M56.6 40.8l-1.4 1.4M50 38.6v2.2"
        stroke={spec.palette.accent}
        strokeLinecap="round"
        strokeWidth="1.3"
      />
    </g>
  );
}

function PhoneAccent({ spec }: AccentProps) {
  return (
    <g data-accent="phone" data-part="accent">
      <rect fill={INK} height="16" rx="2" width="10" x="45" y="41" />
      <rect fill={PAPER} height="11" rx="0.8" width="7" x="46.5" y="43" />
      <path
        d="M48.6 48.6 51.8 46.4M48.6 48.6 51.8 50.8"
        stroke={spec.palette.accent}
        strokeWidth="0.9"
      />
      <g fill={spec.palette.accent}>
        <circle cx="48.6" cy="48.6" r="1" />
        <circle cx="51.8" cy="46.4" r="1" />
        <circle cx="51.8" cy="50.8" r="1" />
      </g>
      <path
        d="M43 38.6l1.6 1.6M57 38.6l-1.6 1.6"
        stroke={spec.palette.accent}
        strokeLinecap="round"
        strokeWidth="1.3"
      />
    </g>
  );
}

function PestleAccent({ spec }: AccentProps) {
  return (
    <g data-accent="pestle" data-part="accent">
      <path
        d="M54.6 37.4 49.4 48"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="2.6"
      />
      <circle cx="55" cy="36.6" fill={PAPER} r="2" stroke={INK} strokeWidth="1.1" />
      <path
        d="M44 47.5h12l-1.6 6.5q-.4 1.8-2.2 1.8h-4.4q-1.8 0-2.2-1.8Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.3"
      />
    </g>
  );
}

function KeysAccent({ spec }: AccentProps) {
  return (
    <g data-accent="keys" data-part="accent">
      <circle
        cx="47.5"
        cy="43"
        fill="none"
        r="2.6"
        stroke={spec.palette.accent}
        strokeWidth="1.4"
      />
      <g transform="rotate(-18 51 50.5)">
        <rect fill={INK} height="10" rx="2.6" width="8" x="47" y="45.5" />
        <circle cx="51" cy="48.6" fill={spec.palette.accent} r="1.1" />
        <circle cx="51" cy="52.2" fill={PAPER} r="1.1" />
      </g>
    </g>
  );
}

function FrontUmbrellaAccent() {
  return (
    <g data-accent="umbrella" data-part="staff">
      <path
        d="M48 22.4V50Q48 54 44.6 53.6"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="2.2"
      />
      <circle cx="48" cy="9.4" fill={INK} r="1.2" />
    </g>
  );
}

function FarPhoneAccent({ spec }: AccentProps) {
  return (
    <g data-accent="far-phone" data-part="accent">
      <InkStroke
        cap="round"
        colour={spec.palette.robe}
        d="M44.6 54Q52.4 52.6 52.6 41.6"
        inner="4"
        outer="6.4"
      />
      <rect fill={INK} height="17.5" rx="2" width="10.4" x="47.4" y="21" />
      <rect fill={PAPER} height="13" rx="0.8" width="7.4" x="48.9" y="22.8" />
      <path
        d="M50.6 26.2h4.2M50.6 29.2h3.2M50.6 32.2h4.2"
        fill="none"
        stroke={spec.palette.accent}
        strokeLinecap="round"
        strokeWidth="1.5"
      />
      <circle
        cx="52.6"
        cy="40"
        fill={spec.palette.face}
        r="2.6"
        stroke={INK}
        strokeWidth="1.1"
      />
      <path
        d="M45.4 25.4Q44 29.6 45.4 33.8M42.6 23.4Q40.4 29.6 42.6 35.8"
        fill="none"
        opacity="0.55"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1"
      />
    </g>
  );
}

function BanknoteAccent({ spec }: AccentProps) {
  return (
    <g data-accent="banknote" data-part="accent" transform="rotate(-16 47 47)">
      <rect
        fill={spec.palette.accent}
        height="9"
        rx="1"
        stroke={INK}
        strokeWidth="1.3"
        width="15"
        x="39.5"
        y="42.5"
      />
      <circle cx="47" cy="47" fill={PAPER} r="2.6" stroke={INK} strokeWidth="0.9" />
      <rect fill={INK} height="1.9" width="1.9" x="46.05" y="46.05" />
      <path
        d="M41.4 44.6h2.4M50.2 49.4h2.4"
        stroke={PAPER}
        strokeLinecap="round"
        strokeWidth="1.1"
      />
    </g>
  );
}

function GiftAccent({ spec }: AccentProps) {
  return (
    <g data-accent="gift" data-part="accent">
      <rect
        fill={spec.palette.accent}
        height="8.6"
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.3"
        width="12"
        x="41.6"
        y="46.2"
      />
      <rect
        fill={spec.palette.accent}
        height="3.6"
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.3"
        width="13.6"
        x="40.8"
        y="42.8"
      />
      <path d="M47.6 42.8V54.8" stroke="var(--primary)" strokeWidth="2.2" />
      <path
        d="M47.6 42.6Q43.4 37.4 42.6 41.4Q43.4 43.4 47.6 42.6ZM47.6 42.6Q51.8 37.4 52.6 41.4Q51.8 43.4 47.6 42.6Z"
        fill="var(--primary)"
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1"
      />
    </g>
  );
}

function FlagAccent({ spec }: AccentProps) {
  return (
    <g data-accent="flag" data-part="staff">
      <path d="M48 14V52" stroke={INK} strokeLinecap="round" strokeWidth="2.2" />
      <path
        d="M48.8 14.6H56.6L54.4 18.2L56.6 21.8H48.8Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.2"
      />
      <circle
        cx="51.8"
        cy="18.2"
        fill={PAPER}
        r="1.3"
        stroke={INK}
        strokeWidth="0.6"
      />
    </g>
  );
}

function CandyAccent({ spec }: AccentProps) {
  return (
    <g data-accent="candy" data-part="accent" transform="rotate(-24 45.4 41.4)">
      <path
        d="M41.6 41.4 38 38.8V44Z"
        fill={PAPER}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1"
      />
      <path
        d="M49.2 41.4 52.8 38.8V44Z"
        fill={PAPER}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1"
      />
      <ellipse
        cx="45.4"
        cy="41.4"
        fill={spec.palette.accent}
        rx="4.2"
        ry="3"
        stroke={INK}
        strokeWidth="1.3"
      />
      <path
        d="M43.6 38.6 42.8 44M47 38.6 46.2 44.2"
        fill="none"
        opacity="0.8"
        stroke={PAPER}
        strokeLinecap="round"
        strokeWidth="1"
      />
    </g>
  );
}

function TeacupAccent({ spec }: AccentProps) {
  return (
    <g data-accent="teacup" data-part="accent">
      <ellipse
        cx="46.2"
        cy="56"
        fill={PAPER}
        rx="6"
        ry="1.6"
        stroke={INK}
        strokeWidth="1.1"
      />
      <path
        d="M40.8 48.4h10.8q0 7-5.4 7t-5.4-7Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.3"
      />
      <path
        d="M51.4 49.6h1.2q2 0 2 1.8t-2 1.8h-1.6"
        fill="none"
        stroke={INK}
        strokeWidth="1.2"
      />
      <path
        d="M43.4 45Q42 42.6 43.8 40.8M47.4 45Q46 42.6 47.8 40.8"
        fill="none"
        opacity="0.55"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.1"
      />
    </g>
  );
}

/** An accent that is not wired here fails typecheck. */
const ACCENTS: Record<
  Exclude<DictationGamePortraitAccent, 'none'>,
  AccentLayers
> = {
  staff: { front: PlainStaffAccent },
  'mirror-staff': { front: MirrorStaffAccent },
  rake: { front: RakeAccent },
  spade: { front: SpadeAccent },
  fan: { back: FanAccent },
  bones: { front: BonesAccent },
  wind: { back: WindAccent },
  sack: { front: SackAccent },
  beads: { front: BeadsAccent },
  cup: { front: CupAccent },
  hourglass: { front: HourglassAccent },
  bell: { front: BellAccent },
  gourd: { front: GourdAccent },
  envelope: { front: EnvelopeAccent },
  spear: { front: SpearAccent },
  bangle: { front: BangleAccent },
  phone: { front: PhoneAccent },
  pestle: { front: PestleAccent },
  keys: { front: KeysAccent },
  shell: { back: ShellAccent },
  'far-phone': { front: FarPhoneAccent },
  umbrella: { back: BackUmbrellaAccent, front: FrontUmbrellaAccent },
  banknote: { front: BanknoteAccent },
  gift: { front: GiftAccent },
  flag: { front: FlagAccent },
  candy: { front: CandyAccent },
  teacup: { front: TeacupAccent },
};

function renderLayer(
  accent: DictationGamePortraitAccent,
  layer: 'back' | 'front',
  spec: DictationGamePortraitSpec,
) {
  if (accent === 'none') return null;
  const Layer = ACCENTS[accent][layer];
  return Layer ? <Layer spec={spec} /> : null;
}

export function BackAccent({
  accent,
  spec,
}: {
  accent: DictationGamePortraitAccent;
  spec: DictationGamePortraitSpec;
}) {
  return renderLayer(accent, 'back', spec);
}

export function FrontAccent({
  accent,
  spec,
}: {
  accent: DictationGamePortraitAccent;
  spec: DictationGamePortraitSpec;
}) {
  return renderLayer(accent, 'front', spec);
}
