// Ported verbatim from riff/features/dictation-game for mobile P3 (#178); mobile-only changes: none (imports resolve via mobile aliases).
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

import type { ComponentType } from 'react';

import { cn } from '@/lib/utils';

import {
  DICTATION_GAME_PORTRAITS,
  type DictationGamePortraitFamily,
  type DictationGamePortraitKey,
  type DictationGamePortraitSpec,
} from './art';
import { BackAccent, FrontAccent } from './portrait/accents';
import { HEADS_1 } from './portrait/heads-1';
import { HEADS_2 } from './portrait/heads-2';
import { HEADS_3 } from './portrait/heads-3';
import { INK } from './portrait/svg';

/** A missing family fails typecheck here (`satisfies` the full union). */
const HEADS = {
  ...HEADS_1,
  ...HEADS_2,
  ...HEADS_3,
} satisfies Record<
  DictationGamePortraitFamily,
  ComponentType<{ spec: DictationGamePortraitSpec }>
>;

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
  const Head = HEADS[spec.family];
  return <Head spec={spec} />;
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
