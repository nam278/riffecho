// Ported verbatim from riff/features/dictation-game for mobile P3 (#178); mobile-only changes: none (imports resolve via mobile aliases).
/** Quyển 2 "Hậu Thỉnh Kinh" heads: office twins, auntie, bratty kid, old turtle. */

import type { ComponentType } from 'react';

import type {
  DictationGamePortraitFamily,
  DictationGamePortraitSpec,
} from '../art';
import { INK, PAPER } from './svg';

type HeadProps = { spec: DictationGamePortraitSpec };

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
          data-detail="horns"
          data-part="detail"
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
          data-detail="pincers"
          data-part="detail"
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
        <g
          data-detail="question"
          data-part="detail"
          fill="none"
          stroke={spec.palette.accent}
          strokeLinecap="round"
          strokeWidth="1.8"
        >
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
          data-detail="web"
          data-part="detail"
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
          data-detail="crown"
          data-part="detail"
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
          data-detail="moon"
          data-part="detail"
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
        <g
          data-detail="glasses"
          data-part="detail"
          fill="none"
          stroke={INK}
          strokeWidth="1.3"
        >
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

export const HEADS_2 = {
  twins: TwinsHead,
  scorpion: ScorpionHead,
  child: ChildHead,
  spider: SpiderHead,
  lion: LionHead,
  rabbit: RabbitHead,
  turtle: TurtleHead,
} satisfies Partial<Record<DictationGamePortraitFamily, ComponentType<HeadProps>>>;
