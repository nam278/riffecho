/**
 * Original vector portrait system for the Tây Du Ký game layer (v1.32, issue
 * #121).
 *
 * One shared ink frame, cloud and bust carries every character; the head
 * family, palette and accent come from `art.ts`. Shapes are drawn from
 * public-domain traits only (monkey fur, golden staff, pig snout, bull horns,
 * iron fan, white horse, skeleton, small imps) and use skin tokens, so the
 * five app skins restyle the whole cast. No external asset, no traced design.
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
    default:
      return <ImpHead spec={spec} />;
  }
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
