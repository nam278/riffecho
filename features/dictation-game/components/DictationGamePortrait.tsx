/**
 * Original vector portrait system for the Tây Du Ký game layer (v1.32, issue
 * #121; Quyển 2 bosses v1.34, issue #143; Quyển 3 bosses v1.35, issue #150).
 *
 * One shared ink frame, cloud and bust carries every character; the head
 * family, palette and accent come from `art.ts`. Shapes are drawn from
 * public-domain traits only (monkey fur, golden staff, pig snout, bull horns,
 * iron fan, white horse, skeleton, small imps; gold/silver horned twins with
 * a gourd, scorpion tail, a kid with a fire-tipped spear, spider legs, a lion
 * mane, a jade rabbit with its pestle, a yellow robe, a white turtle shell)
 * and use skin tokens, so the five app skins restyle the whole cast. The
 * Quyển 2 bosses stay light: office twins in ties, an auntie with a phone, a
 * bratty kid, a sleepy old turtle. The Quyển 3 bosses stay on the same tone
 * (life at 50+): a weasel with reading glasses and a far-held phone, a
 * many-eyed dad, a tiger elder with an umbrella, a leopard with coin spots, a
 * white deer in an official hat, a rhino tour leader, a many-headed groom
 * bird, a white elephant with a candy and a pine-tree elder with a teacup.
 * Group bosses are drawn as one lead figure. No external asset, no traced
 * design.
 */

import { cn } from '@/lib/utils';

import {
  DICTATION_GAME_PORTRAITS,
  type DictationGamePortraitAccent,
  type DictationGamePortraitDetail,
  type DictationGamePortraitFamily,
  type DictationGamePortraitKey,
  type DictationGamePortraitSpec,
} from '../art';

const INK = 'var(--foreground)';
const PAPER = 'var(--background)';

type DictationGamePortraitProps = {
  portraitKey: DictationGamePortraitKey;
  className?: string;
};

export function DictationGamePortrait({
  portraitKey,
  className,
}: DictationGamePortraitProps) {
  const spec = DICTATION_GAME_PORTRAITS[portraitKey];

  return (
    <svg
      aria-hidden="true"
      className={cn('block h-full w-full', className)}
      data-portrait={portraitKey}
      focusable="false"
      viewBox="0 0 64 64"
    >
      <PortraitFrame spec={spec} />
      <BackAccent accent={spec.accent} spec={spec} />
      <Cloud spec={spec} />
      <Shoulders spec={spec} />
      <PortraitHead spec={spec} />
      <FrontAccent accent={spec.accent} spec={spec} />
      <InkTexture />
    </svg>
  );
}

function PortraitFrame({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      <circle
        cx="32"
        cy="32"
        fill={spec.palette.backdrop}
        r="30.5"
        stroke={INK}
        strokeWidth="2.5"
      />
      <circle cx="32" cy="32" fill={spec.palette.face} opacity="0.14" r="27" />
      <path
        d="M5.5 41c4-3 8.5-3 12.5 0s8.5 3 12.5 0 8.5-3 12.5 0 8.5 3 12.5 0"
        fill="none"
        opacity="0.2"
        stroke={INK}
        strokeWidth="0.9"
      />
      <circle
        cx="32"
        cy="32"
        fill="none"
        opacity="0.28"
        r="26.5"
        stroke={INK}
        strokeDasharray="1.4 3.2"
        strokeWidth="0.8"
      />
    </g>
  );
}

function Cloud({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <path
      className="riff-battle__cloud"
      d="M8 57c2-4 7-4.5 9.5-1.5 1.5-4 7-5 9.5-1.5 2-2.5 6.5-1.5 7.5 1.5H8Z"
      fill={spec.palette.backdrop}
      opacity="0.9"
      stroke={INK}
      strokeWidth="1.2"
    />
  );
}

function Shoulders({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      <path
        d="M13 61c1.5-8.5 9.5-12.5 19-12.5s17.5 4 19 12.5Z"
        fill={spec.palette.robe}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="2"
      />
      <path
        d="M25.5 51.5 32 57l6.5-5.5"
        fill="none"
        opacity="0.8"
        stroke={INK}
        strokeWidth="1.4"
      />
    </g>
  );
}

function PortraitHead({ spec }: { spec: DictationGamePortraitSpec }) {
  switch (spec.family) {
    case 'monkey':
      return <MonkeyHead spec={spec} />;
    case 'demon':
      return <DemonHead spec={spec} />;
    case 'pig':
      return <PigHead spec={spec} />;
    case 'monk':
      return <MonkHead spec={spec} />;
    case 'bull':
      return <BullHead spec={spec} />;
    case 'princess':
      return <PrincessHead spec={spec} />;
    case 'skeleton':
      return <SkeletonHead spec={spec} />;
    case 'horse':
      return <HorseHead spec={spec} />;
    case 'imp':
      return <ImpHead spec={spec} />;
    case 'twins':
      return <TwinsHead spec={spec} />;
    case 'scorpion':
      return <ScorpionHead spec={spec} />;
    case 'child':
      return <ChildHead spec={spec} />;
    case 'spider':
      return <SpiderHead spec={spec} />;
    case 'lion':
      return <LionHead spec={spec} />;
    case 'rabbit':
      return <RabbitHead spec={spec} />;
    case 'turtle':
      return <TurtleHead spec={spec} />;
    case 'weasel':
      return <WeaselHead spec={spec} />;
    case 'centipede':
      return <CentipedeHead spec={spec} />;
    case 'cat':
      return <CatHead spec={spec} />;
    case 'deer':
      return <DeerHead spec={spec} />;
    case 'rhino':
      return <RhinoHead spec={spec} />;
    case 'bird':
      return <BirdHead spec={spec} />;
    case 'elephant':
      return <ElephantHead spec={spec} />;
    case 'pine':
      return <PineHead spec={spec} />;
    default:
      return assertNeverFamily(spec.family);
  }
}

/** Compile-time guard: a new family must get its own head. */
function assertNeverFamily(family: never): null {
  void family;
  return null;
}

function MonkeyHead({ spec }: { spec: DictationGamePortraitSpec }) {
  const mirror = spec.detail === 'mirror';
  return (
    <g>
      <circle
        cx="17.5"
        cy="30"
        fill={spec.palette.face}
        r="5.2"
        stroke={INK}
        strokeWidth="1.8"
      />
      <circle cx="17.5" cy="30" fill={spec.palette.accent} opacity="0.45" r="2.3" />
      <circle
        cx="46.5"
        cy="30"
        fill={spec.palette.face}
        r="5.2"
        stroke={INK}
        strokeWidth="1.8"
      />
      <circle cx="46.5" cy="30" fill={spec.palette.accent} opacity="0.45" r="2.3" />
      <ellipse
        cx="32"
        cy="30"
        fill={spec.palette.face}
        rx="12.5"
        ry="13"
        stroke={INK}
        strokeWidth="2"
      />
      <ellipse cx="32" cy="33.5" fill={PAPER} opacity="0.9" rx="9" ry="8" />
      <ellipse
        cx="32"
        cy="38"
        fill={spec.palette.face}
        rx="5.2"
        ry="3.4"
        stroke={INK}
        strokeWidth="1.2"
      />
      <circle cx="30.5" cy="37.5" fill={INK} r="0.8" />
      <circle cx="33.5" cy="37.5" fill={INK} r="0.8" />
      <path
        d="M29.5 40.5Q32 42 34.5 40.5"
        fill="none"
        stroke={INK}
        strokeWidth="1.2"
      />
      <circle cx="27" cy="31" fill={INK} r="1.7" />
      <circle cx="37" cy="31" fill={INK} r="1.7" />
      <circle cx="27.5" cy="30.5" fill={PAPER} opacity="0.9" r="0.5" />
      <circle cx="37.5" cy="30.5" fill={PAPER} opacity="0.9" r="0.5" />
      <path
        d="M24.5 27.5Q27 26 29 27.5M39.5 27.5Q37 26 35 27.5"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.4"
      />
      <path
        d="M20 24.5Q32 19.5 44 24.5"
        fill="none"
        stroke={mirror ? INK : spec.palette.accent}
        strokeLinecap="round"
        strokeWidth="3"
      />
      <circle
        cx="32"
        cy="22.5"
        fill={mirror ? spec.palette.accent : 'var(--destructive)'}
        r="2.2"
        stroke={INK}
        strokeWidth="0.9"
      />
      {mirror ? (
        <path
          d="M30.5 21 33.5 24"
          stroke={PAPER}
          strokeLinecap="round"
          strokeWidth="0.8"
        />
      ) : null}
      <path
        d="M32 17.2Q30.5 13.5 32.5 11.5Q34 15 36 13.8Q35.5 16.5 33.5 17.6Z"
        fill={spec.palette.hair}
        stroke={INK}
        strokeWidth="1.2"
      />
      <path
        d="M22 44.5Q32 49 42 44.5"
        fill="none"
        stroke={mirror ? spec.palette.accent : 'var(--primary)'}
        strokeLinecap="round"
        strokeWidth="3"
      />
      <path
        d="M20.5 45.5Q32 50 43.5 45.5L42.5 49.5Q32 53 21.5 49.5Z"
        fill={mirror ? spec.palette.accent : 'var(--destructive)'}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.2"
      />
      <path
        className="riff-battle__tail"
        d="M45 54c6.5-1 9.5-5 8-8.5-1.2-2.8-5-2-5 .8 0 2 2.6 2.6 4.2 1.2"
        fill="none"
        stroke={spec.palette.hair}
        strokeLinecap="round"
        strokeWidth="2.8"
      />
    </g>
  );
}

function DemonHead({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      <path
        d="M19 25Q15 14 24 16Q25 9 32 13Q39 7 41 16Q50 14 45 26Z"
        fill={spec.palette.hair}
        stroke={INK}
        strokeWidth="1.6"
      />
      <path
        d="M22 21Q17 13 11 12Q14 20 20 25Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeWidth="1.5"
      />
      <path
        d="M42 21Q47 13 53 12Q50 20 44 25Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeWidth="1.5"
      />
      <ellipse
        cx="32"
        cy="31"
        fill={spec.palette.face}
        rx="12.5"
        ry="12.5"
        stroke={INK}
        strokeWidth="2"
      />
      <path
        d="M23.5 27Q27 25.5 30 27.5M40.5 27Q37 25.5 34 27.5"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.8"
      />
      <circle cx="27" cy="31.5" fill={INK} r="1.9" />
      <circle cx="37" cy="31.5" fill={INK} r="1.9" />
      <circle cx="27.5" cy="31" fill={spec.palette.accent} opacity="0.9" r="0.6" />
      <circle cx="37.5" cy="31" fill={spec.palette.accent} opacity="0.9" r="0.6" />
      <ellipse cx="32" cy="37.5" fill={spec.palette.accent} opacity="0.35" rx="4.5" ry="2.5" />
      <path
        d="M27 40Q32 43.5 37 40"
        fill="none"
        stroke={INK}
        strokeWidth="1.3"
      />
      <path d="M28 40.5 29.4 43.5 30.8 40.5Z" fill={PAPER} stroke={INK} strokeWidth="0.8" />
      <path d="M33.2 40.5 34.6 43.5 36 40.5Z" fill={PAPER} stroke={INK} strokeWidth="0.8" />
      {spec.detail === 'crown' ? (
        <path
          d="M21 19 24 10 27.5 17 32 8 36.5 17 40 10 43 19Z"
          fill={spec.palette.accent}
          stroke={INK}
          strokeLinejoin="round"
          strokeWidth="1.4"
        />
      ) : null}
      {spec.detail === 'shades' ? (
        <g>
          <path d="M21.5 30h21" stroke={INK} strokeLinecap="round" strokeWidth="1.3" />
          <rect fill={INK} height="5.4" rx="2.2" width="8.6" x="22.6" y="28.9" />
          <rect fill={INK} height="5.4" rx="2.2" width="8.6" x="32.8" y="28.9" />
          <path
            d="M24.4 30.4h2.6M34.6 30.4h2.6"
            opacity="0.7"
            stroke={PAPER}
            strokeLinecap="round"
            strokeWidth="0.9"
          />
        </g>
      ) : null}
      {spec.detail === 'yellow-brow' ? (
        <path
          d="M21 28Q16 25 13.5 29M43 28Q48 25 50.5 29"
          fill="none"
          stroke={spec.palette.accent}
          strokeLinecap="round"
          strokeWidth="2"
        />
      ) : null}
    </g>
  );
}

function PigHead({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      <ellipse
        cx="17.5"
        cy="23"
        fill={spec.palette.face}
        rx="5.5"
        ry="8"
        stroke={INK}
        strokeWidth="1.8"
        transform="rotate(-24 17.5 23)"
      />
      <ellipse cx="17.5" cy="23" fill={spec.palette.accent} opacity="0.45" rx="2.5" ry="4" transform="rotate(-24 17.5 23)" />
      <ellipse
        cx="46.5"
        cy="23"
        fill={spec.palette.face}
        rx="5.5"
        ry="8"
        stroke={INK}
        strokeWidth="1.8"
        transform="rotate(24 46.5 23)"
      />
      <ellipse cx="46.5" cy="23" fill={spec.palette.accent} opacity="0.45" rx="2.5" ry="4" transform="rotate(24 46.5 23)" />
      <ellipse
        cx="32"
        cy="31"
        fill={spec.palette.face}
        rx="13.5"
        ry="12.5"
        stroke={INK}
        strokeWidth="2"
      />
      <path
        d="M20 19Q32 12 44 19"
        fill={spec.palette.robe}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <path
        d="M23.5 28Q26 26.5 28.5 28M40.5 28Q38 26.5 35.5 28"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.3"
      />
      <circle cx="26.5" cy="30" fill={INK} r="1.5" />
      <circle cx="37.5" cy="30" fill={INK} r="1.5" />
      <ellipse
        cx="32"
        cy="37"
        fill={spec.palette.accent}
        opacity="0.45"
        rx="7.5"
        ry="5.2"
        stroke={INK}
        strokeWidth="1.6"
      />
      <circle cx="29.5" cy="37" fill={INK} r="0.9" />
      <circle cx="34.5" cy="37" fill={INK} r="0.9" />
      <path
        d="M28 43Q32 45 36 43"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.3"
      />
    </g>
  );
}

function MonkHead({ spec }: { spec: DictationGamePortraitSpec }) {
  const crown = spec.detail === 'crown-monk';
  const beard = spec.detail === 'beard';
  return (
    <g>
      <ellipse cx="20.5" cy="31" fill={spec.palette.face} rx="3" ry="5" stroke={INK} strokeWidth="1.4" />
      <ellipse cx="43.5" cy="31" fill={spec.palette.face} rx="3" ry="5" stroke={INK} strokeWidth="1.4" />
      <ellipse
        cx="32"
        cy="30"
        fill={spec.palette.face}
        rx="11.5"
        ry="13"
        stroke={INK}
        strokeWidth="2"
      />
      <circle cx="32" cy="25" fill={spec.palette.accent} r="1.2" />
      <path
        d="M24.5 28.5Q27 27 29.5 28.5M39.5 28.5Q37 27 34.5 28.5"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.4"
      />
      <circle cx="27" cy="31" fill={INK} r="1.4" />
      <circle cx="37" cy="31" fill={INK} r="1.4" />
      <path
        d="M29 37Q32 38.5 35 37"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.2"
      />
      {crown ? (
        <g>
          <path
            d="M21.5 21 23.5 13 28 18 32 10.5 36 18 40.5 13 42.5 21Z"
            fill={spec.palette.accent}
            stroke={INK}
            strokeLinejoin="round"
            strokeWidth="1.4"
          />
          <circle cx="32" cy="17" fill={spec.palette.robe} stroke={INK} strokeWidth="0.8" r="1.7" />
        </g>
      ) : null}
      {beard ? (
        <g>
          <path
            d="M22 36Q23.5 45 32 46Q40.5 45 42 36Q38 40 32 40Q26 40 22 36Z"
            fill={spec.palette.hair}
            stroke={INK}
            strokeLinejoin="round"
            strokeWidth="1.2"
          />
          <path
            d="M27 38Q32 40.5 37 38"
            fill="none"
            stroke={PAPER}
            opacity="0.55"
            strokeWidth="1"
          />
        </g>
      ) : null}
    </g>
  );
}

function BullHead({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      <path
        d="M20 21Q12 17 8 8Q18 10 25 19Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeWidth="1.6"
      />
      <path
        d="M44 21Q52 17 56 8Q46 10 39 19Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeWidth="1.6"
      />
      <ellipse cx="17" cy="29" fill={spec.palette.face} rx="4" ry="5.5" stroke={INK} strokeWidth="1.4" />
      <ellipse cx="47" cy="29" fill={spec.palette.face} rx="4" ry="5.5" stroke={INK} strokeWidth="1.4" />
      <ellipse
        cx="32"
        cy="31"
        fill={spec.palette.face}
        rx="13"
        ry="12"
        stroke={INK}
        strokeWidth="2"
      />
      <path
        d="M19.5 25Q32 19.5 44.5 25"
        fill="none"
        stroke={spec.palette.accent}
        strokeLinecap="round"
        strokeWidth="3"
      />
      <circle cx="26" cy="30" fill={INK} r="1.8" />
      <circle cx="38" cy="30" fill={INK} r="1.8" />
      <ellipse
        cx="32"
        cy="38"
        fill={spec.palette.accent}
        opacity="0.3"
        rx="8"
        ry="5.5"
        stroke={INK}
        strokeWidth="1.5"
      />
      <circle cx="29" cy="38" fill={INK} r="1" />
      <circle cx="35" cy="38" fill={INK} r="1" />
      <circle
        cx="32"
        cy="44"
        fill="none"
        r="3.5"
        stroke={spec.palette.accent}
        strokeWidth="1.5"
      />
      <path
        d="M23 35Q20 31 20 28M41 35Q44 31 44 28"
        fill="none"
        opacity="0.5"
        stroke={INK}
        strokeWidth="1"
      />
    </g>
  );
}

function PrincessHead({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      <path
        d="M18 34Q13 16 25 17Q27 9 36 12Q48 11 46 30Q44 39 32 41Q20 39 18 34Z"
        fill={spec.palette.hair}
        stroke={INK}
        strokeWidth="1.6"
      />
      <ellipse
        cx="32"
        cy="31"
        fill={spec.palette.face}
        rx="11"
        ry="12.5"
        stroke={INK}
        strokeWidth="2"
      />
      <path
        d="M20 21Q32 8 44 21L38 20Q32 13 26 20Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.4"
      />
      <circle cx="25" cy="19" fill={spec.palette.robe} r="1" />
      <circle cx="32" cy="16" fill={spec.palette.robe} r="1.2" />
      <circle cx="39" cy="19" fill={spec.palette.robe} r="1" />
      <path
        d="M23.5 28Q26 26.5 29 28M40.5 28Q38 26.5 35 28"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.5"
      />
      <path
        d="M24 31 29 31.8M40 31 35 31.8"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.6"
      />
      <circle cx="27" cy="31.5" fill={INK} r="1.5" />
      <circle cx="37" cy="31.5" fill={INK} r="1.5" />
      <path
        d="M29 38Q32 40 35 38"
        fill="none"
        stroke={spec.palette.robe}
        strokeLinecap="round"
        strokeWidth="1.6"
      />
      <path
        d="M22 35l3 1M42 35l-3 1"
        fill="none"
        opacity="0.55"
        stroke={spec.palette.accent}
        strokeWidth="1.2"
      />
    </g>
  );
}

function SkeletonHead({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      <path
        d="M19 27Q13 40 20 50L24 46Q19 36 24 24Z"
        fill={spec.palette.hair}
        opacity="0.9"
        stroke={INK}
        strokeWidth="1.2"
      />
      <path
        d="M45 27Q51 40 44 50L40 46Q45 36 40 24Z"
        fill={spec.palette.hair}
        opacity="0.9"
        stroke={INK}
        strokeWidth="1.2"
      />
      <ellipse
        cx="32"
        cy="30"
        fill={spec.palette.face}
        rx="11.5"
        ry="12"
        stroke={INK}
        strokeWidth="2"
      />
      <ellipse cx="27" cy="29" fill={INK} rx="3.4" ry="4" />
      <ellipse cx="37" cy="29" fill={INK} rx="3.4" ry="4" />
      <circle cx="27.5" cy="28.5" fill={spec.palette.accent} opacity="0.8" r="0.8" />
      <circle cx="37.5" cy="28.5" fill={spec.palette.accent} opacity="0.8" r="0.8" />
      <path d="M32 32 30 36H34Z" fill={INK} />
      <path
        d="M26.5 40H37.5M29 40v3M32 40v3M35 40v3"
        fill="none"
        stroke={INK}
        strokeWidth="1.2"
      />
      <path
        d="M26 43Q32 46 38 43"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.2"
      />
      <path
        d="M20 21 17 16M44 21 47 16"
        fill="none"
        stroke={spec.palette.accent}
        strokeLinecap="round"
        strokeWidth="2"
      />
      <circle cx="17" cy="15.5" fill={spec.palette.accent} r="1.4" />
      <circle cx="47" cy="15.5" fill={spec.palette.accent} r="1.4" />
    </g>
  );
}

function HorseHead({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      <path
        d="M23 21 21 13 26 18Z"
        fill={spec.palette.face}
        stroke={INK}
        strokeWidth="1.4"
      />
      <path
        d="M41 21 43 13 38 18Z"
        fill={spec.palette.face}
        stroke={INK}
        strokeWidth="1.4"
      />
      <path
        d="M20 24Q14 33 18 45Q16 31 25 21Z"
        fill={spec.palette.hair}
        stroke={INK}
        strokeWidth="1.2"
      />
      <path
        d="M44 24Q50 33 46 45Q48 31 39 21Z"
        fill={spec.palette.hair}
        stroke={INK}
        strokeWidth="1.2"
      />
      <ellipse
        cx="32"
        cy="32"
        fill={spec.palette.face}
        rx="10"
        ry="14"
        stroke={INK}
        strokeWidth="2"
      />
      <ellipse
        cx="32"
        cy="42"
        fill={spec.palette.face}
        rx="6"
        ry="4.5"
        stroke={INK}
        strokeWidth="1.4"
      />
      <circle cx="27.5" cy="29.5" fill={INK} r="1.6" />
      <circle cx="36.5" cy="29.5" fill={INK} r="1.6" />
      <circle cx="30" cy="42" fill={INK} r="0.9" />
      <circle cx="34" cy="42" fill={INK} r="0.9" />
      <path
        d="M21 27Q32 23 43 27M21 35Q32 31 43 35M32 28v4"
        fill="none"
        stroke={spec.palette.accent}
        strokeWidth="1.5"
      />
      <circle cx="32" cy="32" fill={spec.palette.accent} r="1.1" />
      <path
        d="M26 18Q32 13 38 18"
        fill="none"
        stroke={spec.palette.hair}
        strokeLinecap="round"
        strokeWidth="2"
      />
    </g>
  );
}

function ImpHead({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      <path
        d="M22 25Q20 16 15 14Q17 22 21 29Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeWidth="1.4"
      />
      <path
        d="M42 25Q44 16 49 14Q47 22 43 29Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeWidth="1.4"
      />
      <path
        d="M21 32 16 35l5 3M43 32l5 3-5 3"
        fill={spec.palette.face}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.3"
      />
      <ellipse
        cx="32"
        cy="32"
        fill={spec.palette.face}
        rx="11"
        ry="10.5"
        stroke={INK}
        strokeWidth="2"
      />
      <circle cx="27" cy="31" fill={PAPER} r="2.4" stroke={INK} strokeWidth="1" />
      <circle cx="37" cy="31" fill={PAPER} r="2.4" stroke={INK} strokeWidth="1" />
      <circle cx="27" cy="31.5" fill={INK} r="1.1" />
      <circle cx="37" cy="31.5" fill={INK} r="1.1" />
      <path
        d="M25.5 27.5Q27.5 26.5 29.5 27.5M38.5 27.5Q36.5 26.5 34.5 27.5"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.2"
      />
      <path
        d="M26 39 28 41 30 39 32 41 34 39 36 41 38 39"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.3"
      />
      {spec.detail === 'coffee' ? (
        <path
          d="M25 18Q23 14 26 12M31 17Q29 13 32 10M37 18Q35 14 38 12"
          fill="none"
          opacity="0.7"
          stroke={PAPER}
          strokeLinecap="round"
          strokeWidth="1.3"
        />
      ) : null}
      {spec.detail === 'clock' ? (
        <g>
          <circle cx="32" cy="21" fill={PAPER} r="4" stroke={INK} strokeWidth="1" />
          <path d="M32 18.5V21l2 1.5" fill="none" stroke={INK} strokeLinecap="round" strokeWidth="1.1" />
        </g>
      ) : null}
      {spec.detail === 'bell' ? (
        <path
          d="M30 18Q32 15 34 18"
          fill="none"
          stroke={spec.palette.accent}
          strokeLinecap="round"
          strokeWidth="1.4"
        />
      ) : null}
    </g>
  );
}

/** One of the gourd twins: Kim Giác (gold horn) or Ngân Giác (silver horn). */
function TwinFace({
  cx,
  cy,
  r,
  face,
  horn,
  showHorn,
  younger,
}: {
  cx: number;
  cy: number;
  r: number;
  face: string;
  horn: string;
  showHorn: boolean;
  younger: boolean;
}) {
  const top = cy - r;
  return (
    <g>
      {showHorn ? (
        <path
          d={`M${cx - 3} ${top + 2}Q${cx - 2} ${top - 5} ${cx + 1.5} ${top - 7.5}Q${cx + 1} ${top - 2} ${cx + 3} ${top + 2}Z`}
          fill={horn}
          stroke={INK}
          strokeLinejoin="round"
          strokeWidth="1.3"
        />
      ) : null}
      <circle cx={cx} cy={cy} fill={face} r={r} stroke={INK} strokeWidth="1.8" />
      <path
        d={
          younger
            ? `M${cx - 5} ${cy - 3}Q${cx - 3.2} ${cy - 4.6} ${cx - 1.4} ${cy - 3.2}M${cx + 5} ${cy - 3}Q${cx + 3.2} ${cy - 4.6} ${cx + 1.4} ${cy - 3.2}`
            : `M${cx - 5.2} ${cy - 4}L${cx - 1.2} ${cy - 2.6}M${cx + 5.2} ${cy - 4}L${cx + 1.2} ${cy - 2.6}`
        }
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.4"
      />
      <circle cx={cx - 3.2} cy={cy} fill={INK} r="1.3" />
      <circle cx={cx + 3.2} cy={cy} fill={INK} r="1.3" />
      {younger ? (
        <path
          d={`M${cx - 3} ${cy + 3.2}Q${cx} ${cy + 7.5} ${cx + 3} ${cy + 3.2}Z`}
          fill={INK}
        />
      ) : (
        <path
          d={`M${cx - 2.8} ${cy + 4.6}Q${cx + 0.4} ${cy + 6} ${cx + 3} ${cy + 3.6}`}
          fill="none"
          stroke={INK}
          strokeLinecap="round"
          strokeWidth="1.2"
        />
      )}
      <path
        d={`M${cx - 1.6} 48.5h3.2l-.9 2.2 1.7 6-2.4 2.4-2.4-2.4 1.7-6Z`}
        fill={horn}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="0.9"
      />
    </g>
  );
}

function TwinsHead({ spec }: { spec: DictationGamePortraitSpec }) {
  const showHorn = spec.detail === 'horns';
  return (
    <g>
      <TwinFace
        cx={41.5}
        cy={32}
        face={spec.palette.face}
        horn="var(--muted-foreground)"
        r={8.4}
        showHorn={showHorn}
        younger
      />
      <TwinFace
        cx={22.5}
        cy={30.5}
        face={spec.palette.face}
        horn={spec.palette.accent}
        r={9.4}
        showHorn={showHorn}
        younger={false}
      />
    </g>
  );
}

function ScorpionHead({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      <g fill={spec.palette.accent} stroke={INK} strokeWidth="1.3">
        <circle cx="45" cy="33" r="3.4" />
        <circle cx="50" cy="27" r="3.2" />
        <circle cx="52" cy="20" r="3" />
        <circle cx="49.5" cy="13.6" r="2.8" />
        <circle cx="44" cy="10.2" r="2.6" />
        <path d="M41.6 9.4 36.4 11.8 40.8 13.8Z" strokeLinejoin="round" />
      </g>
      <path
        d="M19.5 35Q16 19 27 17.5Q32 15.5 37 17.5Q48 19 44.5 35Q42 41 32 41.5Q22 41 19.5 35Z"
        fill={spec.palette.hair}
        stroke={INK}
        strokeWidth="1.6"
      />
      <circle cx="32" cy="15" fill={spec.palette.hair} r="4.4" stroke={INK} strokeWidth="1.4" />
      <ellipse
        cx="32"
        cy="31"
        fill={spec.palette.face}
        rx="10.5"
        ry="11.5"
        stroke={INK}
        strokeWidth="2"
      />
      <path
        d="M21.5 28Q22 20 32 20Q42 20 42.5 28Q37 23 32 23.5Q27 23 21.5 28Z"
        fill={spec.palette.hair}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.2"
      />
      {spec.detail === 'pincers' ? (
        <path
          d="M27.6 14.6Q23 12 22.6 16.6L24.6 15.6Q25.6 17.6 27.6 16.6ZM36.4 14.6Q41 12 41.4 16.6L39.4 15.6Q38.4 17.6 36.4 16.6Z"
          fill={spec.palette.accent}
          stroke={INK}
          strokeLinejoin="round"
          strokeWidth="1"
        />
      ) : null}
      <path
        d="M24.2 27.6Q26.6 26 29 27.2M35 26.4Q37.6 24.4 40 25.8"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.4"
      />
      <circle cx="27" cy="31.6" fill={INK} r="1.4" />
      <circle cx="37" cy="31.6" fill={INK} r="1.4" />
      <path
        d="M24.5 30.6h5M34.5 30.6h5"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.6"
      />
      <path
        d="M29.5 37.4Q32 39.2 34.8 36.8"
        fill="none"
        stroke="var(--primary)"
        strokeLinecap="round"
        strokeWidth="1.6"
      />
    </g>
  );
}

function ChildHead({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      <circle cx="21.5" cy="20" fill={spec.palette.hair} r="4" stroke={INK} strokeWidth="1.4" />
      <circle cx="42.5" cy="20" fill={spec.palette.hair} r="4" stroke={INK} strokeWidth="1.4" />
      <circle cx="20.4" cy="32.5" fill={spec.palette.face} r="2.8" stroke={INK} strokeWidth="1.3" />
      <circle cx="43.6" cy="32.5" fill={spec.palette.face} r="2.8" stroke={INK} strokeWidth="1.3" />
      <circle cx="32" cy="31.5" fill={spec.palette.face} r="12" stroke={INK} strokeWidth="2" />
      <path
        d="M30 20Q30.5 15.8 34.6 16.6Q32.6 17.6 33.6 19.8"
        fill={spec.palette.hair}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1"
      />
      <path
        d="M23.6 26.8 28.6 28.2M40.4 25.6 35.6 27.6"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.5"
      />
      <path
        d="M24.8 31.6Q26.8 30 28.8 31.6"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.4"
      />
      <circle cx="37" cy="31.2" fill={INK} r="1.7" />
      <circle cx="37.5" cy="30.7" fill={PAPER} r="0.5" />
      <circle cx="23.8" cy="35.8" fill={spec.palette.accent} opacity="0.35" r="2.2" />
      <circle cx="40.2" cy="35.8" fill={spec.palette.accent} opacity="0.35" r="2.2" />
      <path d="M28.2 37.4Q32 41.6 35.8 37.4Z" fill={INK} />
      <path
        d="M31.2 39.4Q32.6 43.8 34.6 39.2"
        fill={spec.palette.accent}
        stroke={INK}
        strokeWidth="0.8"
      />
      <path
        d="M25 48.6 32 46.4 39 48.6 32 57.5Z"
        fill="var(--destructive)"
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.2"
      />
      {spec.detail === 'question' ? (
        <g fill="none" stroke={spec.palette.accent} strokeLinecap="round" strokeWidth="1.8">
          <path d="M11.5 16Q11.5 12.4 15 12.4T18.5 16Q18.5 18 15.6 19V21" />
          <circle cx="15.6" cy="24.2" fill={spec.palette.accent} r="0.9" stroke="none" />
        </g>
      ) : null}
    </g>
  );
}

function SpiderHead({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      {spec.detail === 'web' ? (
        <path
          d="M32 28 10 15M32 28 21 7M32 28 43 7M32 28 54 15M32 28 6.5 30M32 28 57.5 30M11 30Q11.4 22.6 14.4 17.4Q18 12.4 21.8 9.8Q32 6.4 42.2 9.8Q46 12.4 49.6 17.4Q52.6 22.6 53 30M15.6 30Q16 24.6 18.4 20.6Q21.6 15.4 25.4 14Q32 11.6 38.6 14Q42.4 15.4 45.6 20.6Q48 24.6 48.4 30"
          fill="none"
          opacity="0.35"
          stroke={INK}
          strokeWidth="0.8"
        />
      ) : null}
      <path
        d="M22 27 15 22 12 26M21.5 31 13.5 30 11 34M22 35 15 37.5 13.5 42M23.5 39 18.5 43.5 18 47.5M42 27 49 22 52 26M42.5 31 50.5 30 53 34M42 35 49 37.5 50.5 42M40.5 39 45.5 43.5 46 47.5"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
      <g fill={spec.palette.hair} stroke={INK} strokeWidth="1.3">
        <circle cx="22.4" cy="24.6" r="4" />
        <circle cx="25" cy="19" r="4" />
        <circle cx="30.2" cy="16" r="4.2" />
        <circle cx="35.8" cy="16.2" r="4.2" />
        <circle cx="40.6" cy="19.4" r="4" />
        <circle cx="42.4" cy="25" r="3.8" />
      </g>
      <ellipse
        cx="32"
        cy="31"
        fill={spec.palette.face}
        rx="11"
        ry="11.5"
        stroke={INK}
        strokeWidth="2"
      />
      <g fill={INK}>
        <circle cx="28.6" cy="25.4" r="0.7" />
        <circle cx="30.8" cy="24.2" r="0.6" />
        <circle cx="33.2" cy="24.2" r="0.6" />
        <circle cx="35.4" cy="25.4" r="0.7" />
        <circle cx="27" cy="30.6" r="1.7" />
        <circle cx="37" cy="30.6" r="1.7" />
      </g>
      <circle cx="27.5" cy="30.1" fill={PAPER} r="0.55" />
      <circle cx="37.5" cy="30.1" fill={PAPER} r="0.55" />
      <circle cx="23.8" cy="35" fill={spec.palette.accent} opacity="0.3" r="2.2" />
      <circle cx="40.2" cy="35" fill={spec.palette.accent} opacity="0.3" r="2.2" />
      <path d="M27.6 36Q32 41.4 36.4 36Z" fill={INK} />
    </g>
  );
}

/** Mane tufts around the lion's face, precomputed on a 12-step ring. */
const LION_MANE: readonly (readonly [number, number])[] = [
  [45, 30.5],
  [43.3, 36.8],
  [38.5, 41.3],
  [32, 43],
  [25.5, 41.3],
  [20.7, 36.8],
  [19, 30.5],
  [20.7, 24.3],
  [25.5, 19.7],
  [32, 18],
  [38.5, 19.7],
  [43.3, 24.3],
];

function LionHead({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      <g fill={spec.palette.hair} stroke={INK} strokeWidth="1.4">
        {LION_MANE.map(([cx, cy]) => (
          <circle cx={cx} cy={cy} key={`${cx}-${cy}`} r="4.6" />
        ))}
      </g>
      <circle cx="32" cy="30.5" fill={spec.palette.hair} r="13" />
      <circle cx="23.4" cy="21.6" fill={spec.palette.face} r="2.8" stroke={INK} strokeWidth="1.3" />
      <circle cx="40.6" cy="21.6" fill={spec.palette.face} r="2.8" stroke={INK} strokeWidth="1.3" />
      <ellipse
        cx="32"
        cy="31.5"
        fill={spec.palette.face}
        rx="10"
        ry="10.5"
        stroke={INK}
        strokeWidth="2"
      />
      <circle cx="29.6" cy="37" fill={PAPER} opacity="0.85" r="3.2" />
      <circle cx="34.4" cy="37" fill={PAPER} opacity="0.85" r="3.2" />
      <path
        d="M25.4 28.6h4.2M34.4 28.6h4.2"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.4"
      />
      <circle cx="27.5" cy="29.8" fill={INK} r="1.5" />
      <circle cx="36.5" cy="29.8" fill={INK} r="1.5" />
      <path d="M29.6 33.4h4.8L32 36.2Z" fill={INK} strokeLinejoin="round" />
      <path
        d="M32 36.2v1.8M29.4 39.6Q32 41.4 34.6 39.6"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.2"
      />
      <g fill={INK}>
        <circle cx="28.4" cy="37.4" r="0.45" />
        <circle cx="29.4" cy="38.8" r="0.45" />
        <circle cx="35.6" cy="37.4" r="0.45" />
        <circle cx="34.6" cy="38.8" r="0.45" />
      </g>
      {spec.detail === 'crown' ? (
        <path
          d="M26 18.5 25 12.5 28.8 15.5 32 10.5 35.2 15.5 39 12.5 38 18.5Z"
          fill={spec.palette.accent}
          stroke={INK}
          strokeLinejoin="round"
          strokeWidth="1.4"
          transform="rotate(-9 32 15)"
        />
      ) : null}
    </g>
  );
}

function RabbitHead({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      {spec.detail === 'moon' ? (
        <path
          d="M14.5 17a6 6 0 1 0 3 11.2a4.8 4.8 0 1 1-3-11.2Z"
          fill="var(--secondary)"
          stroke={INK}
          strokeWidth="1"
        />
      ) : null}
      <g stroke={INK}>
        <ellipse
          cx="26.5"
          cy="14"
          fill={spec.palette.face}
          rx="3.8"
          ry="9.5"
          strokeWidth="1.6"
          transform="rotate(-10 26.5 14)"
        />
        <ellipse
          cx="26.5"
          cy="14.5"
          fill={spec.palette.accent}
          opacity="0.5"
          rx="1.6"
          ry="6.5"
          stroke="none"
          transform="rotate(-10 26.5 14)"
        />
        <ellipse
          cx="40"
          cy="15.5"
          fill={spec.palette.face}
          rx="3.8"
          ry="9.5"
          strokeWidth="1.6"
          transform="rotate(30 40 15.5)"
        />
        <ellipse
          cx="40"
          cy="16"
          fill={spec.palette.accent}
          opacity="0.5"
          rx="1.6"
          ry="6.5"
          stroke="none"
          transform="rotate(30 40 15.5)"
        />
      </g>
      <ellipse
        cx="32"
        cy="32"
        fill={spec.palette.face}
        rx="11.5"
        ry="11"
        stroke={INK}
        strokeWidth="2"
      />
      <path
        d="M25 31Q27 29 29 31M35 31Q37 29 39 31"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.5"
      />
      <circle cx="23.6" cy="35" fill={spec.palette.accent} opacity="0.35" r="2.2" />
      <circle cx="40.4" cy="35" fill={spec.palette.accent} opacity="0.35" r="2.2" />
      <path
        d="M30.8 34.4h2.4L32 36Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="0.8"
      />
      <path
        d="M32 36v1.2M29.8 37.8Q31 39 32 37.2Q33 39 34.2 37.8"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.1"
      />
      <path
        d="M30.6 38.4h2.8v2.2q0 .6-.6.6h-1.6q-.6 0-.6-.6ZM32 38.4v2.8"
        fill={PAPER}
        stroke={INK}
        strokeWidth="0.8"
      />
      <path
        d="M21.6 35.4 17.8 34.4M21.6 37.4 17.8 38.2M42.4 35.4 46.2 34.4M42.4 37.4 46.2 38.2"
        fill="none"
        opacity="0.6"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="0.9"
      />
    </g>
  );
}

function TurtleHead({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      <path
        d="M25.5 49Q25 42 26.5 38h11q1.5 4 1 11Z"
        fill={spec.palette.face}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.6"
      />
      <path
        d="M27.5 43.5h9M27.5 46h9"
        fill="none"
        opacity="0.5"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="0.9"
      />
      <ellipse
        cx="32"
        cy="29"
        fill={spec.palette.face}
        rx="11.5"
        ry="11"
        stroke={INK}
        strokeWidth="2"
      />
      <path
        d="M27 21.5Q32 20 37 21.5M28 24Q32 22.8 36 24"
        fill="none"
        opacity="0.45"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1"
      />
      <path
        d="M23 27Q26 25.4 29.6 27.4Q26 27 23.6 30ZM41 27Q38 25.4 34.4 27.4Q38 27 40.4 30Z"
        fill={PAPER}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="0.9"
      />
      <path
        d="M25.6 30.6Q27 31.8 28.4 30.6M35.6 30.6Q37 31.8 38.4 30.6"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.3"
      />
      {spec.detail === 'glasses' ? (
        <g fill="none" stroke={INK} strokeWidth="1.3">
          <circle cx="27" cy="30.6" fill={PAPER} fillOpacity="0.25" r="3.8" />
          <circle cx="37" cy="30.6" fill={PAPER} fillOpacity="0.25" r="3.8" />
          <path d="M30.8 30.2Q32 29.2 33.2 30.2" />
        </g>
      ) : null}
      <circle cx="31" cy="34.6" fill={INK} r="0.6" />
      <circle cx="33" cy="34.6" fill={INK} r="0.6" />
      <path
        d="M28.5 37Q32 39.6 35.5 37"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.3"
      />
      <path
        d="M29 39.4Q29.6 45.6 32 45.6Q34.4 45.6 35 39.4Q32 41.2 29 39.4Z"
        fill={PAPER}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1"
      />
    </g>
  );
}

/** Lines for a small fan of pine needles: [x1, y1, x2, y2] per needle. */
function needleFan(
  cx: number,
  cy: number,
  centre: number,
  length: number,
  count = 5,
  spread = 26,
): string {
  const lines: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0 : i / (count - 1) - 0.5;
    const angle = ((centre + t * 2 * spread) * Math.PI) / 180;
    const x = (cx + Math.cos(angle) * length).toFixed(1);
    const y = (cy + Math.sin(angle) * length).toFixed(1);
    lines.push(`M${cx} ${cy}L${x} ${y}`);
  }
  return lines.join('');
}

function Needles({
  d,
  colour,
  width = 1.5,
}: {
  d: string;
  colour: string;
  width?: number;
}) {
  return (
    <g fill="none" strokeLinecap="round">
      <path d={d} stroke={INK} strokeWidth={width + 1.5} />
      <path d={d} stroke={colour} strokeWidth={width} />
    </g>
  );
}

function WeaselHead({ spec }: { spec: DictationGamePortraitSpec }) {
  const readers = spec.detail === 'readers';
  return (
    <g>
      <g fill="none" opacity="0.75" stroke={spec.palette.accent} strokeLinecap="round" strokeWidth="1.7">
        <path d="M9.5 26Q4.5 30 9 34Q12 37 8.6 41" />
        <path d="M13.5 46Q9.6 48.4 12.6 51" />
      </g>
      <circle cx="19.6" cy="21.4" fill={spec.palette.face} r="4.2" stroke={INK} strokeWidth="1.7" />
      <circle cx="19.6" cy="21.8" fill={spec.palette.accent} opacity="0.4" r="1.9" />
      <circle cx="44.4" cy="21.4" fill={spec.palette.face} r="4.2" stroke={INK} strokeWidth="1.7" />
      <circle cx="44.4" cy="21.8" fill={spec.palette.accent} opacity="0.4" r="1.9" />
      <ellipse
        cx="32"
        cy="31.5"
        fill={spec.palette.face}
        rx="11.5"
        ry="12"
        stroke={INK}
        strokeWidth="2"
      />
      <path
        d="M21.2 30Q32 25.6 42.8 30Q41.6 34.6 32 34Q22.4 34.6 21.2 30Z"
        fill={INK}
        opacity="0.22"
      />
      <ellipse cx="32" cy="39" fill={PAPER} rx="6.6" ry="4.6" stroke={INK} strokeWidth="1.2" />
      <path d="M30 36.2h4L32 38.4Z" fill={INK} strokeLinejoin="round" />
      <path
        d="M32 38.4v1.6M29.2 41Q30.6 42.4 32 40.2Q33.4 42.4 34.8 41"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.1"
      />
      <path
        d="M25.4 38.2 18.4 36.6M25.4 40 18.4 41M38.6 38.2 45.6 36.6M38.6 40 45.6 41"
        fill="none"
        opacity="0.6"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="0.9"
      />
      <circle cx="27" cy="30.8" fill={INK} r="1.5" />
      <circle cx="37" cy="30.8" fill={INK} r="1.5" />
      <circle cx="27.4" cy="30.3" fill={PAPER} opacity="0.9" r="0.45" />
      <circle cx="37.4" cy="30.3" fill={PAPER} opacity="0.9" r="0.45" />
      <path
        d="M24.2 27.6Q27 26 29.6 27.2M34.4 26.4Q37.4 24.8 40 26.4"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.4"
      />
      {readers ? (
        <g data-part="readers">
          <path d="M24.4 22.6 22.2 24M39.6 22.6 41.8 24" fill="none" stroke={INK} strokeLinecap="round" strokeWidth="1.1" />
          <circle cx="28" cy="22.4" fill={PAPER} r="3.6" stroke={INK} strokeWidth="1.3" />
          <circle cx="36" cy="22.4" fill={PAPER} r="3.6" stroke={INK} strokeWidth="1.3" />
          <path d="M31.6 22Q32 21 32.4 22" fill="none" stroke={INK} strokeWidth="1.1" />
          <path d="M26 21Q27 20 28.4 20.2M34 21Q35 20 36.4 20.2" fill="none" stroke={spec.palette.accent} strokeLinecap="round" strokeWidth="0.9" />
        </g>
      ) : null}
    </g>
  );
}

/** A tiny extra eye: white, with a pupil. */
function LittleEye({ cx, cy, r = 1.35 }: { cx: number; cy: number; r?: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} fill={PAPER} r={r} stroke={INK} strokeWidth="0.7" />
      <circle cx={cx + 0.15} cy={cy + 0.1} fill={INK} r={r * 0.5} />
    </g>
  );
}

const CENTIPEDE_SEGMENTS: readonly (readonly [number, number, number])[] = [
  [13.4, 42.4, 3.9],
  [10.4, 36.4, 3.8],
  [9.4, 30.2, 3.6],
  [10.4, 24.2, 3.3],
  [13.2, 18.8, 3],
];

function CentipedeHead({ spec }: { spec: DictationGamePortraitSpec }) {
  const eyes = spec.detail === 'eyes';
  return (
    <g>
      <g fill="none" strokeLinecap="round">
        {CENTIPEDE_SEGMENTS.flatMap(([x, y, r]) => [
          `M${x - r + 1} ${y - 0.4}l-4.4 -1.6`,
          `M${64 - x + r - 1} ${y - 0.4}l4.4 -1.6`,
        ]).map((leg) => (
          <g key={leg}>
            <path d={leg} stroke={INK} strokeWidth="3" />
            <path d={leg} stroke={spec.palette.accent} strokeWidth="1.2" />
          </g>
        ))}
      </g>
      <g fill={spec.palette.face} stroke={INK} strokeWidth="1.5">
        {CENTIPEDE_SEGMENTS.map(([x, y, r]) => (
          <g key={`s${y}`}>
            <circle cx={x} cy={y} r={r} />
            <circle cx={64 - x} cy={y} r={r} />
          </g>
        ))}
      </g>
      <g fill={spec.palette.accent} opacity="0.55">
        {CENTIPEDE_SEGMENTS.map(([x, y, r]) => (
          <g key={`b${y}`}>
            <circle cx={x} cy={y} r={r * 0.4} />
            <circle cx={64 - x} cy={y} r={r * 0.4} />
          </g>
        ))}
      </g>
      <g fill="none" stroke={INK} strokeLinecap="round" strokeWidth="1.5">
        <path d="M26 20Q22 12 17 11.5" />
        <path d="M38 20Q42 12 47 11.5" />
      </g>
      <circle cx="16.6" cy="11.6" fill={spec.palette.accent} r="2" stroke={INK} strokeWidth="1.1" />
      <circle cx="47.4" cy="11.6" fill={spec.palette.accent} r="2" stroke={INK} strokeWidth="1.1" />
      <circle cx="32" cy="30.5" fill={spec.palette.face} r="12.6" stroke={INK} strokeWidth="2" />
      {eyes ? (
        <g data-part="eyes">
          <LittleEye cx={23.4} cy={25.4} />
          <LittleEye cx={27.6} cy={21.8} />
          <LittleEye cx={32} cy={20.6} />
          <LittleEye cx={36.4} cy={21.8} />
          <LittleEye cx={40.6} cy={25.4} />
          <LittleEye cx={21.6} cy={32.6} r={1.2} />
          <LittleEye cx={42.4} cy={32.6} r={1.2} />
        </g>
      ) : null}
      <circle cx="27.2" cy="29.4" fill={PAPER} r="2.7" stroke={INK} strokeWidth="1.1" />
      <circle cx="36.8" cy="29.4" fill={PAPER} r="2.7" stroke={INK} strokeWidth="1.1" />
      <circle cx="27.5" cy="29.8" fill={INK} r="1.3" />
      <circle cx="36.5" cy="29.8" fill={INK} r="1.3" />
      <circle cx="23.2" cy="36.6" fill={spec.palette.accent} opacity="0.4" r="2" />
      <circle cx="40.8" cy="36.6" fill={spec.palette.accent} opacity="0.4" r="2" />
      <path
        d="M31 33.4Q32 34.6 33 33.4"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.1"
      />
      <path
        d="M26.6 36.6Q29 35.4 32 36.8Q35 35.4 37.4 36.6Q35 38.2 32 37.6Q29 38.2 26.6 36.6Z"
        fill={spec.palette.hair}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="0.9"
      />
      <path
        d="M28.8 39.4Q32 42.8 35.2 39.4Z"
        fill={INK}
        strokeLinejoin="round"
      />
      <path
        d="M24 49.4 32 55.6 40 49.4 36.6 47.6 32 51 27.4 47.6Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.2"
      />
    </g>
  );
}

/** One coin-shaped spot: a round coin with a square hole. */
function CoinSpot({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  const hole = r * 0.8;
  return (
    <g>
      <circle cx={cx} cy={cy} fill={PAPER} r={r} stroke={INK} strokeWidth="0.9" />
      <rect fill={INK} height={hole} width={hole} x={cx - hole / 2} y={cy - hole / 2} />
    </g>
  );
}

function CatHead({ spec }: { spec: DictationGamePortraitSpec }) {
  const tiger = spec.detail === 'topknot';
  const coins = spec.detail === 'coins';
  return (
    <g>
      <circle cx="20.5" cy="21" fill={spec.palette.face} r="5.2" stroke={INK} strokeWidth="1.8" />
      <circle cx="43.5" cy="21" fill={spec.palette.face} r="5.2" stroke={INK} strokeWidth="1.8" />
      <circle cx="20.5" cy="21.6" fill={PAPER} opacity="0.9" r="2.5" />
      <circle cx="43.5" cy="21.6" fill={PAPER} opacity="0.9" r="2.5" />
      {tiger ? (
        <g data-part="topknot">
          <circle cx="32" cy="12" fill={spec.palette.hair} r="4.2" stroke={INK} strokeWidth="1.3" />
          <path d="M24.6 12H39.4" stroke={spec.palette.accent} strokeLinecap="round" strokeWidth="1.7" />
          <path
            d="M32 8V4.4M32 6.2 29.6 4.2M32 6.2 34.4 4.2"
            fill="none"
            stroke={spec.palette.accent}
            strokeLinecap="round"
            strokeWidth="1.4"
          />
        </g>
      ) : null}
      <path
        d="M19.6 33 15 35 19.6 37.4M44.4 33 49 35 44.4 37.4"
        fill={spec.palette.face}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.4"
      />
      <ellipse
        cx="32"
        cy="31.5"
        fill={spec.palette.face}
        rx="13"
        ry="12"
        stroke={INK}
        strokeWidth="2"
      />
      <ellipse cx="32" cy="39.2" fill={PAPER} rx="7.4" ry="5.2" stroke={INK} strokeWidth="1.2" />
      <path d="M29.8 35h4.4L32 37.6Z" fill={INK} strokeLinejoin="round" />
      <path
        d="M32 37.6v2.2M29 40.6Q30.5 42 32 39.8Q33.5 42 35 40.6"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.2"
      />
      <g fill={INK}>
        <circle cx="27.6" cy="38.6" r="0.45" />
        <circle cx="28.4" cy="40" r="0.45" />
        <circle cx="36.4" cy="38.6" r="0.45" />
        <circle cx="35.6" cy="40" r="0.45" />
      </g>
      <circle cx="26" cy="30" fill={INK} r="1.7" />
      <circle cx="38" cy="30" fill={INK} r="1.7" />
      <circle cx="26.5" cy="29.5" fill={PAPER} opacity="0.9" r="0.5" />
      <circle cx="38.5" cy="29.5" fill={PAPER} opacity="0.9" r="0.5" />
      <path
        d="M22.6 26.6 29 28M41.4 26.6 35 28"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.5"
      />
      {tiger ? (
        <g fill="none" stroke={INK} strokeLinecap="round" strokeWidth="1.5">
          <path d="M28.6 18.6h6.8M29.6 21.2h4.8M32 17.8V24" />
          <path d="M19.2 28.8 23 30M18.8 32.6 22.4 32.8M44.8 28.8 41 30M45.2 32.6 41.6 32.8" />
          <path d="M29 44.6Q32 50 35 44.6" stroke={spec.palette.hair} strokeWidth="1.3" />
        </g>
      ) : null}
      {coins ? (
        <g data-part="coins">
          <CoinSpot cx={32} cy={21.4} r={2.3} />
          <CoinSpot cx={22.4} cy={27.4} r={1.7} />
          <CoinSpot cx={41.6} cy={27.4} r={1.7} />
          <CoinSpot cx={20.8} cy={33.2} r={1.5} />
          <CoinSpot cx={43.2} cy={33.2} r={1.5} />
          <CoinSpot cx={20.5} cy={20.8} r={1.6} />
          <CoinSpot cx={43.5} cy={20.8} r={1.6} />
        </g>
      ) : null}
    </g>
  );
}

function DeerHead({ spec }: { spec: DictationGamePortraitSpec }) {
  const hat = spec.detail === 'official-hat';
  return (
    <g>
      <g fill="none" strokeLinecap="round">
        <path
          d="M15 14Q12.6 8.6 14.2 3.4M13.6 9.6Q10.2 8.6 8.8 5.6M14.2 6.2Q17.4 5.4 18.4 2.8M49 14Q51.4 8.6 49.8 3.4M50.4 9.6Q53.8 8.6 55.2 5.6M49.8 6.2Q46.6 5.4 45.6 2.8"
          stroke={INK}
          strokeWidth="3.6"
        />
        <path
          d="M15 14Q12.6 8.6 14.2 3.4M13.6 9.6Q10.2 8.6 8.8 5.6M14.2 6.2Q17.4 5.4 18.4 2.8M49 14Q51.4 8.6 49.8 3.4M50.4 9.6Q53.8 8.6 55.2 5.6M49.8 6.2Q46.6 5.4 45.6 2.8"
          stroke={spec.palette.accent}
          strokeWidth="1.8"
        />
      </g>
      <path
        d="M22 28Q12 24.6 9.4 30.4Q14.4 36.4 22.6 34Z"
        fill={spec.palette.face}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
      <path
        d="M42 28Q52 24.6 54.6 30.4Q49.6 36.4 41.4 34Z"
        fill={spec.palette.face}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
      <path d="M20.6 29.4Q14.6 28 12.4 30.8Q15.6 33 20.8 32Z" fill={spec.palette.accent} opacity="0.45" />
      <path d="M43.4 29.4Q49.4 28 51.6 30.8Q48.4 33 43.2 32Z" fill={spec.palette.accent} opacity="0.45" />
      <ellipse
        cx="32"
        cy="32.5"
        fill={spec.palette.face}
        rx="10.6"
        ry="13"
        stroke={INK}
        strokeWidth="2"
      />
      <path
        d="M23.4 28.4Q26.2 25.4 29.8 27.6M40.6 28.4Q37.8 25.4 34.2 27.6"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.8"
      />
      <circle cx="27" cy="31" fill={INK} r="1.5" />
      <circle cx="37" cy="31" fill={INK} r="1.5" />
      <circle cx="27.4" cy="30.5" fill={PAPER} r="0.45" />
      <circle cx="37.4" cy="30.5" fill={PAPER} r="0.45" />
      <circle cx="24.2" cy="36.2" fill={spec.palette.accent} opacity="0.4" r="2.1" />
      <circle cx="39.8" cy="36.2" fill={spec.palette.accent} opacity="0.4" r="2.1" />
      <ellipse cx="32" cy="42" fill={PAPER} rx="5.4" ry="3.8" stroke={INK} strokeWidth="1.2" />
      <ellipse cx="32" cy="40.6" fill={INK} rx="2.2" ry="1.5" />
      <path
        d="M29.4 44.2Q32 45.8 34.6 44.2"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.2"
      />
      <path
        d="M28.4 46Q32 55.6 35.6 46Q32 49 28.4 46Z"
        fill={PAPER}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.1"
      />
      {hat ? (
        <g data-part="hat">
          <rect fill={spec.palette.robe} height="3.8" rx="1.3" stroke={INK} strokeWidth="1.3" width="14.4" x="8.4" y="14.6" />
          <rect fill={spec.palette.robe} height="3.8" rx="1.3" stroke={INK} strokeWidth="1.3" width="14.4" x="41.2" y="14.6" />
          <path
            d="M22.4 22.4Q22 10.8 32 10.4Q42 10.8 41.6 22.4Z"
            fill={spec.palette.robe}
            stroke={INK}
            strokeLinejoin="round"
            strokeWidth="1.6"
          />
          <path d="M22.2 20H41.8" stroke={spec.palette.accent} strokeLinecap="round" strokeWidth="2.2" />
          <circle cx="32" cy="14.6" fill={spec.palette.accent} r="1.5" stroke={INK} strokeWidth="0.8" />
        </g>
      ) : null}
    </g>
  );
}

function RhinoHead({ spec }: { spec: DictationGamePortraitSpec }) {
  const scarf = spec.detail === 'scarf';
  return (
    <g>
      <ellipse
        cx="19.4"
        cy="19.6"
        fill={spec.palette.face}
        rx="3.4"
        ry="4.6"
        stroke={INK}
        strokeWidth="1.6"
        transform="rotate(-22 19.4 19.6)"
      />
      <ellipse
        cx="44.6"
        cy="19.6"
        fill={spec.palette.face}
        rx="3.4"
        ry="4.6"
        stroke={INK}
        strokeWidth="1.6"
        transform="rotate(22 44.6 19.6)"
      />
      <ellipse
        cx="32"
        cy="30.6"
        fill={spec.palette.face}
        rx="14"
        ry="12"
        stroke={INK}
        strokeWidth="2"
      />
      <ellipse
        cx="32"
        cy="38.6"
        fill={spec.palette.face}
        rx="11.4"
        ry="7.4"
        stroke={INK}
        strokeWidth="1.6"
      />
      <ellipse cx="32" cy="38.6" fill={PAPER} opacity="0.2" rx="9.6" ry="5.6" />
      <path
        d="M29.8 23.4Q31.4 19.4 33.4 18.4Q34 21.8 35 23.6Z"
        fill={PAPER}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.2"
      />
      <path
        d="M27 36Q29.6 29 33.6 24Q35.2 30.6 37 36Z"
        fill={PAPER}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
      <path
        d="M29.6 32.4Q32.4 33.6 35.2 32.2"
        fill="none"
        opacity="0.5"
        stroke={INK}
        strokeWidth="1"
      />
      <ellipse cx="26.6" cy="40.6" fill={INK} rx="1.3" ry="0.9" />
      <ellipse cx="37.4" cy="40.6" fill={INK} rx="1.3" ry="0.9" />
      <circle cx="23" cy="29.6" fill={INK} r="1.5" />
      <circle cx="41" cy="29.6" fill={INK} r="1.5" />
      <circle cx="23.4" cy="29.1" fill={PAPER} opacity="0.9" r="0.45" />
      <circle cx="41.4" cy="29.1" fill={PAPER} opacity="0.9" r="0.45" />
      <path
        d="M20 26.4Q23 25 26 26.6M44 26.4Q41 25 38 26.6"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.5"
      />
      <path
        d="M19 34Q21 36 19.2 38.4M45 34Q43 36 44.8 38.4"
        fill="none"
        opacity="0.45"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1"
      />
      <path
        d="M27.4 44.6Q32 47 36.6 44.6"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.3"
      />
      {scarf ? (
        <g data-part="scarf">
          <path
            d="M20.4 47.4Q32 55 43.6 47.4L44.6 52.6Q32 60.4 19.4 52.6Z"
            fill={spec.palette.accent}
            stroke={INK}
            strokeLinejoin="round"
            strokeWidth="1.4"
          />
          <path
            d="M37.6 55.2 39.6 61 44.2 59.8 42.6 53.6Z"
            fill={spec.palette.accent}
            stroke={INK}
            strokeLinejoin="round"
            strokeWidth="1.3"
          />
          <path
            d="M24 51.2 25 55.2M31 53.6 31.4 57.6M38 52.4 38.8 56"
            fill="none"
            opacity="0.7"
            stroke={PAPER}
            strokeLinecap="round"
            strokeWidth="1.2"
          />
        </g>
      ) : null}
    </g>
  );
}

type BirdMood = 'talk' | 'doubt' | 'sleepy' | 'proud';

const BIRD_EXTRA_HEADS: readonly {
  cx: number;
  cy: number;
  dir: -1 | 1;
  neck: string;
  mood: BirdMood;
}[] = [
  { cx: 11.5, cy: 17, dir: -1, neck: 'M25 47Q6 42 11.6 21', mood: 'talk' },
  { cx: 6.8, cy: 36, dir: -1, neck: 'M20.5 50Q3 52 6.8 40', mood: 'sleepy' },
  { cx: 52.5, cy: 17, dir: 1, neck: 'M39 47Q58 42 52.4 21', mood: 'doubt' },
  { cx: 57.2, cy: 36, dir: 1, neck: 'M43.5 50Q61 52 57.2 40', mood: 'proud' },
];

function BirdExtraHead({
  cx,
  cy,
  dir,
  mood,
  spec,
}: {
  cx: number;
  cy: number;
  dir: -1 | 1;
  mood: BirdMood;
  spec: DictationGamePortraitSpec;
}) {
  const ex = cx + dir * 0.9;
  return (
    <g>
      <circle cx={cx} cy={cy} fill={spec.palette.face} r="4.6" stroke={INK} strokeWidth="1.5" />
      <path
        d={`M${cx - 1.2} ${cy - 4.2}Q${cx - 0.6 + dir * 0.4} ${cy - 8} ${cx + 1.6} ${cy - 7.4}Q${cx + 1.4} ${cy - 5} ${cx + 1.8} ${cy - 4}Z`}
        fill={spec.palette.hair}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="0.9"
      />
      <path
        d={`M${cx + dir * 3.8} ${cy - 1}L${cx + dir * 8} ${cy + 0.8}L${cx + dir * 3.8} ${cy + 2.4}Z`}
        fill={spec.palette.accent}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="0.9"
      />
      {mood === 'sleepy' ? (
        <path
          d={`M${ex - 1.4} ${cy - 0.8}Q${ex} ${cy + 0.6} ${ex + 1.4} ${cy - 0.8}`}
          fill="none"
          stroke={INK}
          strokeLinecap="round"
          strokeWidth="1.1"
        />
      ) : (
        <circle cx={ex} cy={cy - 0.8} fill={INK} r="1.1" />
      )}
      {mood === 'doubt' ? (
        <path
          d={`M${ex - 2} ${cy - 3.4}L${ex + 1.8} ${cy - 2.2}`}
          stroke={INK}
          strokeLinecap="round"
          strokeWidth="1"
        />
      ) : null}
      {mood === 'talk' ? (
        <path
          d={`M${cx + dir * 9.6} ${cy - 2.4}l${dir * 1.6} -1.4M${cx + dir * 10.4} ${cy + 1}h${dir * 2}`}
          stroke={INK}
          strokeLinecap="round"
          strokeWidth="1"
        />
      ) : null}
      {mood === 'proud' ? (
        <path
          d={`M${ex - 2} ${cy - 3}Q${ex} ${cy - 4.4} ${ex + 2} ${cy - 3}`}
          fill="none"
          stroke={INK}
          strokeLinecap="round"
          strokeWidth="1"
        />
      ) : null}
    </g>
  );
}

function BirdHead({ spec }: { spec: DictationGamePortraitSpec }) {
  const groom = spec.detail === 'boutonniere';
  return (
    <g>
      <g fill="none" strokeLinecap="round">
        {BIRD_EXTRA_HEADS.map((head) => (
          <g key={head.neck}>
            <path d={head.neck} stroke={INK} strokeWidth="6.2" />
            <path d={head.neck} stroke={spec.palette.face} strokeWidth="3.8" />
          </g>
        ))}
      </g>
      {BIRD_EXTRA_HEADS.map((head) => (
        <BirdExtraHead
          cx={head.cx}
          cy={head.cy}
          dir={head.dir}
          key={head.neck}
          mood={head.mood}
          spec={spec}
        />
      ))}
      <g fill={spec.palette.hair} stroke={INK} strokeLinejoin="round" strokeWidth="1.2">
        <path d="M32 21Q29.4 14 32 7.6Q34.6 14 32 21Z" />
        <path d="M32 21Q29.4 14 32 7.6Q34.6 14 32 21Z" transform="rotate(-27 32 21)" />
        <path d="M32 21Q29.4 14 32 7.6Q34.6 14 32 21Z" transform="rotate(27 32 21)" />
      </g>
      <circle cx="32" cy="31" fill={spec.palette.face} r="11.8" stroke={INK} strokeWidth="2" />
      <circle cx="22.6" cy="36" fill={spec.palette.accent} opacity="0.35" r="2.3" />
      <circle cx="41.4" cy="36" fill={spec.palette.accent} opacity="0.35" r="2.3" />
      <circle cx="26.6" cy="29.4" fill={PAPER} r="3" stroke={INK} strokeWidth="1.1" />
      <circle cx="37.4" cy="29.4" fill={PAPER} r="3" stroke={INK} strokeWidth="1.1" />
      <circle cx="27.1" cy="29.9" fill={INK} r="1.4" />
      <circle cx="37.9" cy="29.9" fill={INK} r="1.4" />
      <path
        d="M23.4 24.8Q26.4 23 29.6 24.8M34.4 24.8Q37.4 23 40.6 24.8"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.6"
      />
      <path
        d="M28.2 34.4Q32 32.6 35.8 34.4L32 41.6Z"
        fill={spec.palette.accent}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.3"
      />
      <path d="M29.4 35.6h5.2" opacity="0.6" stroke={INK} strokeLinecap="round" strokeWidth="0.9" />
      {groom ? (
        <g data-part="boutonniere">
          <path
            d="M25.4 48.8 32 56.2 38.6 48.8Z"
            fill={PAPER}
            stroke={INK}
            strokeLinejoin="round"
            strokeWidth="1.2"
          />
          <path
            d="M29.4 51.2 32 52.6 34.6 51.2V55L32 53.6 29.4 55Z"
            fill={spec.palette.accent}
            stroke={INK}
            strokeLinejoin="round"
            strokeWidth="0.9"
          />
          <path
            d="M19.4 55.4Q16.4 53.4 17.6 50.8Q20.4 51 21 54.2Z"
            fill="var(--chart-4)"
            stroke={INK}
            strokeLinejoin="round"
            strokeWidth="0.9"
          />
          <g fill={spec.palette.accent} stroke={INK} strokeWidth="0.8">
            <circle cx="21.6" cy="50" r="1.9" />
            <circle cx="24.2" cy="51.6" r="1.9" />
            <circle cx="23.4" cy="54.4" r="1.9" />
            <circle cx="20" cy="54.2" r="1.9" />
            <circle cx="19.4" cy="51" r="1.9" />
          </g>
          <circle cx="21.8" cy="52.4" fill="var(--secondary)" r="1.4" stroke={INK} strokeWidth="0.7" />
        </g>
      ) : null}
    </g>
  );
}

function ElephantHead({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      <ellipse cx="14.4" cy="28.6" fill={spec.palette.face} rx="8.6" ry="11" stroke={INK} strokeWidth="1.8" />
      <ellipse cx="15.6" cy="29.6" fill={spec.palette.accent} opacity="0.3" rx="5" ry="7.6" />
      <ellipse cx="49.6" cy="28.6" fill={spec.palette.face} rx="8.6" ry="11" stroke={INK} strokeWidth="1.8" />
      <ellipse cx="48.4" cy="29.6" fill={spec.palette.accent} opacity="0.3" rx="5" ry="7.6" />
      <ellipse
        cx="32"
        cy="29"
        fill={spec.palette.face}
        rx="12"
        ry="12.6"
        stroke={INK}
        strokeWidth="2"
      />
      <path
        d="M25.4 21Q32 16.4 38.6 21"
        fill="none"
        opacity="0.45"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1"
      />
      <path
        d="M26.4 36.8Q22.2 39.4 21.4 45Q25.8 43.4 28.6 38.6Z"
        fill={PAPER}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.2"
      />
      <path
        d="M37.6 36.8Q41.8 39.4 42.6 45Q38.2 43.4 35.4 38.6Z"
        fill={PAPER}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.2"
      />
      <g fill="none" strokeLinecap="round">
        <path d="M32 31Q32 40 32 44Q32 50.4 38.4 50.6Q44.2 50.6 45 45.6" stroke={INK} strokeWidth="8.4" />
        <path d="M32 31Q32 40 32 44Q32 50.4 38.4 50.6Q44.2 50.6 45 45.6" stroke={spec.palette.face} strokeWidth="5.8" />
        <path d="M29.6 37.4Q32 38.4 34.4 37.4M29.6 41.4Q32 42.4 34.4 41.4M30 45.6Q32.4 46.6 34.8 45.6" opacity="0.45" stroke={INK} strokeWidth="0.9" />
      </g>
      <circle cx="26.2" cy="28" fill={INK} r="1.5" />
      <circle cx="37.8" cy="28" fill={INK} r="1.5" />
      <circle cx="26.6" cy="27.5" fill={PAPER} opacity="0.9" r="0.45" />
      <circle cx="38.2" cy="27.5" fill={PAPER} opacity="0.9" r="0.45" />
      <path
        d="M22.8 24.4Q26.2 22.4 29 24.6M35 24.6Q37.8 22.4 41.2 24.4"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.4"
      />
      <circle cx="22.6" cy="33.4" fill={spec.palette.accent} opacity="0.35" r="2.1" />
      <circle cx="41.4" cy="33.4" fill={spec.palette.accent} opacity="0.35" r="2.1" />
    </g>
  );
}

/** One jagged bough of the pine crown: apex up, two notches along the base. */
function pineTier(apexY: number, baseY: number, halfWidth: number): string {
  const notch = halfWidth / 2;
  return `M32 ${apexY}L${32 + halfWidth} ${baseY}L${32 + notch} ${baseY - 1.8}L32 ${baseY}L${32 - notch} ${baseY - 1.8}L${32 - halfWidth} ${baseY}Z`;
}

const PINE_TIERS = [
  pineTier(4.2, 11.6, 6.6),
  pineTier(8.2, 16.4, 10.6),
  pineTier(12.6, 21.6, 14.2),
] as const;

/** Needle clusters for the pine elder: moustache and beard. */
const PINE_BEARD = [
  needleFan(27.4, 41, 112, 7, 4, 18),
  needleFan(32, 43, 90, 8.4, 5, 20),
  needleFan(36.6, 41, 68, 7, 4, 18),
].join('');
const PINE_MOUSTACHE = [
  needleFan(31.4, 37.4, 160, 5.6, 3, 14),
  needleFan(32.6, 37.4, 20, 5.6, 3, 14),
].join('');

function PineHead({ spec }: { spec: DictationGamePortraitSpec }) {
  const bark = spec.detail === 'bark';
  return (
    <g>
      <g data-part="crown" fill={spec.palette.hair} stroke={INK} strokeLinejoin="round" strokeWidth="1.5">
        {PINE_TIERS.map((tier) => (
          <path d={tier} key={tier} />
        ))}
      </g>
      <path
        d="M21 23Q21 17.8 32 17.8Q43 17.8 43 23V37.6Q43 45.6 32 45.6Q21 45.6 21 37.6Z"
        fill={spec.palette.face}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="2"
      />
      {bark ? (
        <g data-part="bark" fill="none" opacity="0.5" stroke={INK} strokeLinecap="round" strokeWidth="1">
          <path d="M24.2 21.4Q22.6 28 24.6 34Q26 38.6 24.4 43" />
          <path d="M39.8 21.4Q41.4 28 39.4 34Q38 38.6 39.6 43" />
          <path d="M28 18.6Q27 21.4 28.4 24M36 18.6Q37 21.4 35.6 24" />
          <path d="M26.4 41.4Q27.6 43.2 27 45" />
          <path d="M37.6 41.4Q36.4 43.2 37 45" />
          <ellipse cx="38.2" cy="23.6" rx="2.1" ry="1.5" />
          <ellipse cx="38.2" cy="23.6" rx="0.8" ry="0.5" />
        </g>
      ) : null}
      <path
        d="M22.8 27.8Q25.6 24.6 29.8 27M41.2 27.8Q38.4 24.6 34.2 27"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="3.6"
      />
      <path
        d="M22.8 27.8Q25.6 24.6 29.8 27M41.2 27.8Q38.4 24.6 34.2 27"
        fill="none"
        stroke={PAPER}
        strokeLinecap="round"
        strokeWidth="1.8"
      />
      <path
        d="M25 32Q27.2 29.6 29.4 32M34.6 32Q36.8 29.6 39 32"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.6"
      />
      <circle cx="24.4" cy="36" fill={spec.palette.accent} opacity="0.35" r="2" />
      <circle cx="39.6" cy="36" fill={spec.palette.accent} opacity="0.35" r="2" />
      <path
        d="M30.4 33.2Q32 36.4 33.6 33.2"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.2"
      />
      <Needles colour={spec.palette.hair} d={PINE_BEARD} width={1.4} />
      <Needles colour={spec.palette.hair} d={PINE_MOUSTACHE} width={1.3} />
      <path
        d="M29.2 39.8Q32 41.6 34.8 39.8"
        fill="none"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="1.2"
      />
    </g>
  );
}

function BackAccent({
  accent,
  spec,
}: {
  accent: DictationGamePortraitAccent;
  spec: DictationGamePortraitSpec;
}) {
  if (accent === 'fan') {
    return (
      <g>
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

  if (accent === 'shell') {
    return (
      <g data-part="accent">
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

  if (accent === 'umbrella') {
    return (
      <g data-part="accent">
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

  if (accent === 'wind') {
    return (
      <g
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

  return null;
}

function FrontAccent({
  accent,
  spec,
}: {
  accent: DictationGamePortraitAccent;
  spec: DictationGamePortraitSpec;
}) {
  switch (accent) {
    case 'staff':
    case 'mirror-staff':
      return (
        <g data-part="staff">
          <path
            d="M51.5 7V59"
            stroke={accent === 'staff' ? spec.palette.accent : INK}
            strokeLinecap="round"
            strokeWidth="2.4"
          />
          <path
            d="M47.5 10h8M47.5 54h8"
            stroke={accent === 'staff' ? 'var(--primary)' : spec.palette.accent}
            strokeLinecap="round"
            strokeWidth="2.6"
          />
          {accent === 'mirror-staff' ? (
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
    case 'rake':
      return (
        <g data-part="staff">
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
    case 'spade':
      return (
        <g data-part="staff">
          <path d="M52 15V58" stroke={INK} strokeLinecap="round" strokeWidth="2.2" />
          <path
            d="M46 14Q52 4 58 14Q52 11 46 14Z"
            fill={spec.palette.accent}
            stroke={INK}
            strokeWidth="1.2"
          />
        </g>
      );
    case 'bones':
      return (
        <g data-part="accent">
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
    case 'sack':
      return (
        <g data-part="accent">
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
    case 'beads':
      return (
        <g data-part="accent" fill={spec.palette.accent} stroke={INK} strokeWidth="0.7">
          <circle cx="24" cy="46" r="1.6" />
          <circle cx="28" cy="49" r="1.6" />
          <circle cx="32" cy="50" r="1.6" />
          <circle cx="36" cy="49" r="1.6" />
          <circle cx="40" cy="46" r="1.6" />
        </g>
      );
    case 'cup':
      return (
        <g data-part="accent">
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
    case 'hourglass':
      return (
        <g data-part="accent">
          <path
            d="M45 43h10L50 50l5 7H45l5-7Z"
            fill={spec.palette.accent}
            opacity="0.85"
            stroke={INK}
            strokeLinejoin="round"
            strokeWidth="1.2"
          />
          <path d="M44 42h12M44 58h12" stroke={INK} strokeLinecap="round" strokeWidth="1.4" />
        </g>
      );
    case 'bell':
      return (
        <g data-part="accent">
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
    case 'gourd':
      return (
        <g data-part="accent">
          <path d="M52 41.6V39" stroke={INK} strokeLinecap="round" strokeWidth="1.4" />
          <path
            d="M52 41.5q-2.8 0-2.8 2.6 0 1.6 1.3 2.4-4 1.4-4 5.6 0 4.4 5.5 4.4t5.5-4.4q0-4.2-4-5.6 1.3-.8 1.3-2.4 0-2.6-2.8-2.6Z"
            fill="var(--chart-5)"
            stroke={INK}
            strokeLinejoin="round"
            strokeWidth="1.3"
          />
          <path d="M49.6 46.6h4.8" stroke={spec.palette.accent} strokeLinecap="round" strokeWidth="1.4" />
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
    case 'envelope':
      return (
        <g data-part="accent" transform="rotate(12 50 50)">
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
          <circle cx="50" cy="51.5" fill="var(--secondary)" r="1.8" stroke={INK} strokeWidth="0.7" />
        </g>
      );
    case 'spear':
      return (
        <g data-part="staff">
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
          <path d="M47.8 18h5.4" stroke="var(--secondary)" strokeLinecap="round" strokeWidth="2.2" />
        </g>
      );
    case 'bangle':
      return (
        <g data-part="accent">
          <circle cx="50" cy="49.5" fill="none" r="6" stroke={INK} strokeWidth="4.4" />
          <circle cx="50" cy="49.5" fill="none" r="6" stroke={spec.palette.accent} strokeWidth="2.6" />
          <path
            d="M43.6 40.6l1.6 1.6M56.6 40.8l-1.4 1.4M50 38.6v2.2"
            stroke={spec.palette.accent}
            strokeLinecap="round"
            strokeWidth="1.3"
          />
        </g>
      );
    case 'phone':
      return (
        <g data-part="accent">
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
    case 'pestle':
      return (
        <g data-part="accent">
          <path d="M54.6 37.4 49.4 48" stroke={INK} strokeLinecap="round" strokeWidth="2.6" />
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
    case 'keys':
      return (
        <g data-part="accent">
          <circle cx="47.5" cy="43" fill="none" r="2.6" stroke={spec.palette.accent} strokeWidth="1.4" />
          <g transform="rotate(-18 51 50.5)">
            <rect fill={INK} height="10" rx="2.6" width="8" x="47" y="45.5" />
            <circle cx="51" cy="48.6" fill={spec.palette.accent} r="1.1" />
            <circle cx="51" cy="52.2" fill={PAPER} r="1.1" />
          </g>
        </g>
      );
    case 'umbrella':
      return (
        <g data-part="staff">
          <path d="M48 22.4V50Q48 54 44.6 53.6" fill="none" stroke={INK} strokeLinecap="round" strokeWidth="2.2" />
          <circle cx="48" cy="9.4" fill={INK} r="1.2" />
        </g>
      );
    case 'far-phone':
      return (
        <g data-part="accent">
          <path d="M44.6 54Q52.4 52.6 52.6 41.6" fill="none" stroke={INK} strokeLinecap="round" strokeWidth="6.4" />
          <path d="M44.6 54Q52.4 52.6 52.6 41.6" fill="none" stroke={spec.palette.robe} strokeLinecap="round" strokeWidth="4" />
          <rect fill={INK} height="17.5" rx="2" width="10.4" x="47.4" y="21" />
          <rect fill={PAPER} height="13" rx="0.8" width="7.4" x="48.9" y="22.8" />
          <path d="M50.6 26.2h4.2M50.6 29.2h3.2M50.6 32.2h4.2" fill="none" stroke={spec.palette.accent} strokeLinecap="round" strokeWidth="1.5" />
          <circle cx="52.6" cy="40" fill={spec.palette.face} r="2.6" stroke={INK} strokeWidth="1.1" />
          <path d="M45.4 25.4Q44 29.6 45.4 33.8M42.6 23.4Q40.4 29.6 42.6 35.8" fill="none" opacity="0.55" stroke={INK} strokeLinecap="round" strokeWidth="1" />
        </g>
      );
    case 'banknote':
      return (
        <g data-part="accent" transform="rotate(-16 47 47)">
          <rect fill={spec.palette.accent} height="9" rx="1" stroke={INK} strokeWidth="1.3" width="15" x="39.5" y="42.5" />
          <circle cx="47" cy="47" fill={PAPER} r="2.6" stroke={INK} strokeWidth="0.9" />
          <rect fill={INK} height="1.9" width="1.9" x="46.05" y="46.05" />
          <path d="M41.4 44.6h2.4M50.2 49.4h2.4" stroke={PAPER} strokeLinecap="round" strokeWidth="1.1" />
        </g>
      );
    case 'gift':
      return (
        <g data-part="accent">
          <rect fill={spec.palette.accent} height="8.6" stroke={INK} strokeLinejoin="round" strokeWidth="1.3" width="12" x="41.6" y="46.2" />
          <rect fill={spec.palette.accent} height="3.6" stroke={INK} strokeLinejoin="round" strokeWidth="1.3" width="13.6" x="40.8" y="42.8" />
          <path d="M47.6 42.8V54.8" stroke="var(--primary)" strokeWidth="2.2" />
          <path d="M47.6 42.6Q43.4 37.4 42.6 41.4Q43.4 43.4 47.6 42.6ZM47.6 42.6Q51.8 37.4 52.6 41.4Q51.8 43.4 47.6 42.6Z" fill="var(--primary)" stroke={INK} strokeLinejoin="round" strokeWidth="1" />
        </g>
      );
    case 'flag':
      return (
        <g data-part="staff">
          <path d="M48 14V52" stroke={INK} strokeLinecap="round" strokeWidth="2.2" />
          <path d="M48.8 14.6H56.6L54.4 18.2L56.6 21.8H48.8Z" fill={spec.palette.accent} stroke={INK} strokeLinejoin="round" strokeWidth="1.2" />
          <circle cx="51.8" cy="18.2" fill={PAPER} r="1.3" stroke={INK} strokeWidth="0.6" />
        </g>
      );
    case 'candy':
      return (
        <g data-part="accent" transform="rotate(-24 45.4 41.4)">
          <path d="M41.6 41.4 38 38.8V44Z" fill={PAPER} stroke={INK} strokeLinejoin="round" strokeWidth="1" />
          <path d="M49.2 41.4 52.8 38.8V44Z" fill={PAPER} stroke={INK} strokeLinejoin="round" strokeWidth="1" />
          <ellipse cx="45.4" cy="41.4" fill={spec.palette.accent} rx="4.2" ry="3" stroke={INK} strokeWidth="1.3" />
          <path d="M43.6 38.6 42.8 44M47 38.6 46.2 44.2" fill="none" opacity="0.8" stroke={PAPER} strokeLinecap="round" strokeWidth="1" />
        </g>
      );
    case 'teacup':
      return (
        <g data-part="accent">
          <ellipse cx="46.2" cy="56" fill={PAPER} rx="6" ry="1.6" stroke={INK} strokeWidth="1.1" />
          <path d="M40.8 48.4h10.8q0 7-5.4 7t-5.4-7Z" fill={spec.palette.accent} stroke={INK} strokeLinejoin="round" strokeWidth="1.3" />
          <path d="M51.4 49.6h1.2q2 0 2 1.8t-2 1.8h-1.6" fill="none" stroke={INK} strokeWidth="1.2" />
          <path d="M43.4 45Q42 42.6 43.8 40.8M47.4 45Q46 42.6 47.8 40.8" fill="none" opacity="0.55" stroke={INK} strokeLinecap="round" strokeWidth="1.1" />
        </g>
      );
    default:
      return null;
  }
}

function InkTexture() {
  return (
    <g fill="none" opacity="0.18" stroke={INK} strokeLinecap="round" strokeWidth="1">
      <path d="M9 18 14 15" />
      <path d="M9 22 12 20" />
      <path d="M53 52 57 49" />
      <circle cx="10.5" cy="52" fill={INK} r="0.9" stroke="none" />
      <circle cx="54.5" cy="14" fill={INK} r="0.9" stroke="none" />
    </g>
  );
}
