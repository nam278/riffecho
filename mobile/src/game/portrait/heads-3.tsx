// Ported verbatim from riff/features/dictation-game for mobile P3 (#178); mobile-only changes: none (imports resolve via mobile aliases).
/** Quyển 3 "Truyền Kinh" heads: life at 50+ (weasel to pine-tree elder). */

import type { ComponentType } from 'react';

import type {
  DictationGamePortraitFamily,
  DictationGamePortraitSpec,
} from '../art';
import {
  CoinSpot,
  INK,
  InkStroke,
  LittleEye,
  Needles,
  PAPER,
  needleFan,
} from './svg';

type HeadProps = { spec: DictationGamePortraitSpec };

function WeaselHead({ spec }: { spec: DictationGamePortraitSpec }) {
  const readers = spec.detail === 'readers';
  return (
    <g>
      <g
        fill="none"
        opacity="0.75"
        stroke={spec.palette.accent}
        strokeLinecap="round"
        strokeWidth="1.7"
      >
        <path d="M9.5 26Q4.5 30 9 34Q12 37 8.6 41" />
        <path d="M13.5 46Q9.6 48.4 12.6 51" />
      </g>
      <circle
        cx="19.6"
        cy="21.4"
        fill={spec.palette.face}
        r="4.2"
        stroke={INK}
        strokeWidth="1.7"
      />
      <circle cx="19.6" cy="21.8" fill={spec.palette.accent} opacity="0.4" r="1.9" />
      <circle
        cx="44.4"
        cy="21.4"
        fill={spec.palette.face}
        r="4.2"
        stroke={INK}
        strokeWidth="1.7"
      />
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
      <ellipse
        cx="32"
        cy="39"
        fill={PAPER}
        rx="6.6"
        ry="4.6"
        stroke={INK}
        strokeWidth="1.2"
      />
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
        <g data-detail="readers" data-part="detail">
          <path
            d="M24.4 22.6 22.2 24M39.6 22.6 41.8 24"
            fill="none"
            stroke={INK}
            strokeLinecap="round"
            strokeWidth="1.1"
          />
          <circle cx="28" cy="22.4" fill={PAPER} r="3.6" stroke={INK} strokeWidth="1.3" />
          <circle cx="36" cy="22.4" fill={PAPER} r="3.6" stroke={INK} strokeWidth="1.3" />
          <path d="M31.6 22Q32 21 32.4 22" fill="none" stroke={INK} strokeWidth="1.1" />
          <path
            d="M26 21Q27 20 28.4 20.2M34 21Q35 20 36.4 20.2"
            fill="none"
            stroke={spec.palette.accent}
            strokeLinecap="round"
            strokeWidth="0.9"
          />
        </g>
      ) : null}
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
          <InkStroke
            colour={spec.palette.accent}
            d={leg}
            inner="1.2"
            key={leg}
            outer="3"
          />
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
      <circle
        cx="16.6"
        cy="11.6"
        fill={spec.palette.accent}
        r="2"
        stroke={INK}
        strokeWidth="1.1"
      />
      <circle
        cx="47.4"
        cy="11.6"
        fill={spec.palette.accent}
        r="2"
        stroke={INK}
        strokeWidth="1.1"
      />
      <circle
        cx="32"
        cy="30.5"
        fill={spec.palette.face}
        r="12.6"
        stroke={INK}
        strokeWidth="2"
      />
      {eyes ? (
        <g data-detail="eyes" data-part="detail">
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

function CatHead({ spec }: { spec: DictationGamePortraitSpec }) {
  const tiger = spec.detail === 'topknot';
  const coins = spec.detail === 'coins';
  return (
    <g>
      <circle
        cx="20.5"
        cy="21"
        fill={spec.palette.face}
        r="5.2"
        stroke={INK}
        strokeWidth="1.8"
      />
      <circle
        cx="43.5"
        cy="21"
        fill={spec.palette.face}
        r="5.2"
        stroke={INK}
        strokeWidth="1.8"
      />
      <circle cx="20.5" cy="21.6" fill={PAPER} opacity="0.9" r="2.5" />
      <circle cx="43.5" cy="21.6" fill={PAPER} opacity="0.9" r="2.5" />
      {tiger ? (
        <g data-detail="topknot" data-part="detail">
          <circle
            cx="32"
            cy="12"
            fill={spec.palette.hair}
            r="4.2"
            stroke={INK}
            strokeWidth="1.3"
          />
          <path
            d="M24.6 12H39.4"
            stroke={spec.palette.accent}
            strokeLinecap="round"
            strokeWidth="1.7"
          />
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
      <ellipse
        cx="32"
        cy="39.2"
        fill={PAPER}
        rx="7.4"
        ry="5.2"
        stroke={INK}
        strokeWidth="1.2"
      />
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
        <g data-detail="coins" data-part="detail">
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
        <InkStroke
          colour={spec.palette.accent}
          d="M15 14Q12.6 8.6 14.2 3.4M13.6 9.6Q10.2 8.6 8.8 5.6M14.2 6.2Q17.4 5.4 18.4 2.8M49 14Q51.4 8.6 49.8 3.4M50.4 9.6Q53.8 8.6 55.2 5.6M49.8 6.2Q46.6 5.4 45.6 2.8"
          inner="1.8"
          outer="3.6"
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
      <path
        d="M20.6 29.4Q14.6 28 12.4 30.8Q15.6 33 20.8 32Z"
        fill={spec.palette.accent}
        opacity="0.45"
      />
      <path
        d="M43.4 29.4Q49.4 28 51.6 30.8Q48.4 33 43.2 32Z"
        fill={spec.palette.accent}
        opacity="0.45"
      />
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
      <ellipse
        cx="32"
        cy="42"
        fill={PAPER}
        rx="5.4"
        ry="3.8"
        stroke={INK}
        strokeWidth="1.2"
      />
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
        <g data-detail="official-hat" data-part="detail">
          <rect
            fill={spec.palette.robe}
            height="3.8"
            rx="1.3"
            stroke={INK}
            strokeWidth="1.3"
            width="14.4"
            x="8.4"
            y="14.6"
          />
          <rect
            fill={spec.palette.robe}
            height="3.8"
            rx="1.3"
            stroke={INK}
            strokeWidth="1.3"
            width="14.4"
            x="41.2"
            y="14.6"
          />
          <path
            d="M22.4 22.4Q22 10.8 32 10.4Q42 10.8 41.6 22.4Z"
            fill={spec.palette.robe}
            stroke={INK}
            strokeLinejoin="round"
            strokeWidth="1.6"
          />
          <path
            d="M22.2 20H41.8"
            stroke={spec.palette.accent}
            strokeLinecap="round"
            strokeWidth="2.2"
          />
          <circle
            cx="32"
            cy="14.6"
            fill={spec.palette.accent}
            r="1.5"
            stroke={INK}
            strokeWidth="0.8"
          />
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
        <g data-detail="scarf" data-part="detail">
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

/** The groom bird's three-feather crest: one feather, fanned by rotation. */
const BIRD_CREST = 'M32 21Q29.4 14 32 7.6Q34.6 14 32 21Z';
const BIRD_CREST_ROTATIONS: readonly number[] = [0, -27, 27];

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
      <circle
        cx={cx}
        cy={cy}
        fill={spec.palette.face}
        r="4.6"
        stroke={INK}
        strokeWidth="1.5"
      />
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
          <InkStroke
            colour={spec.palette.face}
            d={head.neck}
            inner="3.8"
            key={head.neck}
            outer="6.2"
          />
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
        {BIRD_CREST_ROTATIONS.map((angle) => (
          <path
            d={BIRD_CREST}
            key={angle}
            transform={angle === 0 ? undefined : `rotate(${angle} 32 21)`}
          />
        ))}
      </g>
      <circle
        cx="32"
        cy="31"
        fill={spec.palette.face}
        r="11.8"
        stroke={INK}
        strokeWidth="2"
      />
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
      <path
        d="M29.4 35.6h5.2"
        opacity="0.6"
        stroke={INK}
        strokeLinecap="round"
        strokeWidth="0.9"
      />
      {groom ? (
        <g data-detail="boutonniere" data-part="detail">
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
          <circle
            cx="21.8"
            cy="52.4"
            fill="var(--secondary)"
            r="1.4"
            stroke={INK}
            strokeWidth="0.7"
          />
        </g>
      ) : null}
    </g>
  );
}

function ElephantHead({ spec }: { spec: DictationGamePortraitSpec }) {
  return (
    <g>
      <ellipse
        cx="14.4"
        cy="28.6"
        fill={spec.palette.face}
        rx="8.6"
        ry="11"
        stroke={INK}
        strokeWidth="1.8"
      />
      <ellipse
        cx="15.6"
        cy="29.6"
        fill={spec.palette.accent}
        opacity="0.3"
        rx="5"
        ry="7.6"
      />
      <ellipse
        cx="49.6"
        cy="28.6"
        fill={spec.palette.face}
        rx="8.6"
        ry="11"
        stroke={INK}
        strokeWidth="1.8"
      />
      <ellipse
        cx="48.4"
        cy="29.6"
        fill={spec.palette.accent}
        opacity="0.3"
        rx="5"
        ry="7.6"
      />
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
        <InkStroke
          colour={spec.palette.face}
          d="M32 31Q32 40 32 44Q32 50.4 38.4 50.6Q44.2 50.6 45 45.6"
          inner="5.8"
          outer="8.4"
        />
        <path
          d="M29.6 37.4Q32 38.4 34.4 37.4M29.6 41.4Q32 42.4 34.4 41.4M30 45.6Q32.4 46.6 34.8 45.6"
          opacity="0.45"
          stroke={INK}
          strokeWidth="0.9"
        />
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
      <g
        data-part="crown"
        fill={spec.palette.hair}
        stroke={INK}
        strokeLinejoin="round"
        strokeWidth="1.5"
      >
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
        <g
          data-detail="bark"
          data-part="detail"
          fill="none"
          opacity="0.5"
          stroke={INK}
          strokeLinecap="round"
          strokeWidth="1"
        >
          <path d="M24.2 21.4Q22.6 28 24.6 34Q26 38.6 24.4 43" />
          <path d="M39.8 21.4Q41.4 28 39.4 34Q38 38.6 39.6 43" />
          <path d="M28 18.6Q27 21.4 28.4 24M36 18.6Q37 21.4 35.6 24" />
          <path d="M26.4 41.4Q27.6 43.2 27 45" />
          <path d="M37.6 41.4Q36.4 43.2 37 45" />
          <ellipse cx="38.2" cy="23.6" rx="2.1" ry="1.5" />
          <ellipse cx="38.2" cy="23.6" rx="0.8" ry="0.5" />
        </g>
      ) : null}
      <InkStroke
        cap="round"
        colour={PAPER}
        d="M22.8 27.8Q25.6 24.6 29.8 27M41.2 27.8Q38.4 24.6 34.2 27"
        inner="1.8"
        outer="3.6"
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

export const HEADS_3 = {
  weasel: WeaselHead,
  centipede: CentipedeHead,
  cat: CatHead,
  deer: DeerHead,
  rhino: RhinoHead,
  bird: BirdHead,
  elephant: ElephantHead,
  pine: PineHead,
} satisfies Partial<Record<DictationGamePortraitFamily, ComponentType<HeadProps>>>;
