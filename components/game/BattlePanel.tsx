/**
 * The Tây Du Ký battle panel (ticket H2), shared by the extension and the
 * mobile app: hero against foe, the foe's bar, combo and rage, and one row
 * that holds the skill chips, then the strike, then the card. Every state of
 * that row has the same height, so a check never moves the page. The app
 * supplies the frame around it and the portraits.
 */

import {
  Check,
  Circle,
  Copy,
  Crown,
  Diamond,
  Eye,
  Lock,
  Shield,
  Star,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { DictationGameSkill, DictationGameTier } from '@/lib/dictation-game';

import './battle.css';
import {
  BATTLE_SKILL_NAMES,
  type BattleResultView,
  type BattleSkillView,
  type BattleView,
} from './battle-view';
import { useStrike } from './use-beat';

export const BATTLE_SKILL_ICONS: Record<DictationGameSkill, LucideIcon> = {
  shield: Shield,
  eyes: Eye,
  clone: Copy,
};

/** The mark beside a tier's name, so the tier never rests on colour. */
export const BATTLE_TIER_MARKS: Record<DictationGameTier, LucideIcon> = {
  common: Circle,
  rare: Diamond,
  epic: Star,
};

export const BATTLE_TIER_FRAMES: Record<DictationGameTier, string> = {
  common: 'border-2 border-foreground/40 bg-card',
  rare: 'border-2 border-foreground bg-accent/25',
  epic: 'border-4 border-double border-foreground bg-secondary/30',
};

/** The bars that are not a foe's HP. Ink clears 3:1 on the track in every
 *  skin, which no accent does. */
const INK_FILL = 'bg-foreground';

export type BattlePanelProps = {
  view: BattleView;
  /** The player's portrait. */
  hero: ReactNode;
  /** The portrait of `view.foe`. */
  foe: ReactNode;
  /** One row only: the learner is typing or a take is recording. */
  compact?: boolean;
  /** Story banner laid over the fight row (extension). */
  banner?: ReactNode;
  onArm: (skill: DictationGameSkill | null) => void;
  onOpenCard: () => void;
};

export function BattlePanel({
  view,
  hero,
  foe: portrait,
  compact = false,
  banner,
  onArm,
  onOpenCard,
}: BattlePanelProps) {
  const striking = useStrike(view.result?.key ?? null);
  const foe = view.foe.id === null ? <LinhSonSeal /> : portrait;

  return (
    <div
      className="riff-game relative min-w-0 font-bold"
      data-striking={striking || undefined}
    >
      {compact ? (
        <CompactRow foe={foe} view={view} />
      ) : (
        <div className="flex flex-col gap-0.5">
          <div className="relative">
            <FightRow foe={foe} hero={hero} view={view} />
            {banner}
          </div>
          <div className="h-11">
            {view.result === null ? (
              <SkillRow onArm={onArm} skills={view.skills} />
            ) : striking ? (
              <StrikeRow result={view.result} />
            ) : view.result.card !== null ? (
              <CardRow onOpen={onOpenCard} result={view.result} />
            ) : (
              <NoteRow result={view.result} />
            )}
          </div>
        </div>
      )}
      {/* The one live region, mounted before the first reward. */}
      <p className="sr-only" role="status">
        {view.result?.announce}
      </p>
    </div>
  );
}

type FightProps = { view: BattleView; hero: ReactNode; foe: ReactNode };

function FightRow({ view, hero, foe }: FightProps) {
  const { result } = view;
  const used = result?.used ?? null;
  const badge = used ?? view.armed;

  return (
    <div className="flex h-10 items-center gap-2">
      <Hero badge={badge} portrait={hero} used={used} view={view} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-center gap-1 text-[11px] leading-[13px]">
          {view.foe.boss ? (
            <Crown aria-label="Boss" className="size-3 shrink-0" role="img" />
          ) : null}
          <span className="min-w-0 flex-1 truncate font-black">
            {view.foe.name}
          </span>
          <span className="shrink-0 tabular-nums">{view.meter.text}</span>
        </div>
        <Meter
          key={view.foe.key}
          meter={view.meter}
          road={view.foe.id === null}
        />
        <div className="flex items-center justify-between gap-1 text-[11px] leading-[13px] whitespace-nowrap">
          <Combo view={view} />
          {result?.xp != null ? (
            <span className="tabular-nums">{result.xp}</span>
          ) : null}
          <span className="flex min-w-0 items-center gap-1 tabular-nums">
            {/* At 320px "Lên cấp N" needs the bar's room; the number stays. */}
            {result?.levelUp ? null : (
              <span
                aria-hidden="true"
                className="h-2 w-10 min-w-4 overflow-hidden rounded-full border border-foreground bg-muted"
              >
                <span
                  className={cn('riff-game__rage block h-full', INK_FILL)}
                  style={{ width: `${view.rage}%` }}
                />
              </span>
            )}
            Nộ {view.rage}
          </span>
        </div>
      </div>
      <Foe portrait={foe} result={result} />
    </div>
  );
}

function Combo({ view }: { view: BattleView }) {
  return (
    <span
      className={cn(
        'rounded-sm border border-foreground px-1 font-black tabular-nums',
        view.combo > 0 ? 'bg-accent text-accent-foreground' : 'bg-card',
        view.result?.comboUp && 'riff-game__pop',
      )}
      key={view.result?.comboUp ? view.combo : 'combo'}
    >
      Combo ×{view.combo}
    </span>
  );
}

/** `road`: the journey walked, at Linh Sơn, rather than a foe's HP. */
function Meter({
  meter,
  road,
}: {
  meter: BattleView['meter'];
  road: boolean;
}) {
  return (
    <div
      aria-label={meter.label}
      className="relative h-2.5 overflow-hidden rounded-full border-2 border-foreground bg-muted"
      role="img"
    >
      <span
        className="riff-game__ghost absolute inset-y-0 left-0 bg-destructive/35"
        style={{ width: `${meter.ghost}%` }}
      />
      <span
        className={cn(
          'riff-game__fill absolute inset-y-0 left-0',
          road ? INK_FILL : 'bg-destructive',
        )}
        style={{ width: `${meter.percent}%` }}
      />
    </div>
  );
}

function Hero({
  view,
  portrait,
  badge,
  used,
}: {
  view: BattleView;
  portrait: ReactNode;
  /** The skill on show: armed before the check, used after it. */
  badge: DictationGameSkill | null;
  used: DictationGameSkill | null;
}) {
  const Badge = badge === null ? null : BATTLE_SKILL_ICONS[badge];
  return (
    <div className="relative size-10 shrink-0">
      {used === 'clone' ? (
        <>
          <span
            aria-hidden="true"
            className="riff-game__clone absolute inset-0 translate-x-1.5 -translate-y-1.5 scale-90 overflow-hidden rounded-full border-2 border-accent opacity-70"
          >
            {portrait}
          </span>
          <span
            aria-hidden="true"
            className="riff-game__clone absolute inset-0 -translate-x-2.5 translate-y-1.5 scale-90 overflow-hidden rounded-full border-2 border-accent opacity-60"
          >
            {portrait}
          </span>
        </>
      ) : null}
      <span
        aria-hidden="true"
        className={cn(
          'riff-game__hero relative block size-full overflow-hidden rounded-full border-2 border-foreground bg-background',
          used === 'shield' && 'ring-[3px] ring-accent',
          used === 'eyes' && 'ring-[3px] ring-primary',
        )}
      >
        {portrait}
      </span>
      {/* Both hang off the corners on the far side, clear of the face, the
          foe's name and the bars. */}
      {Badge !== null ? (
        <span
          aria-hidden="true"
          className="absolute top-0 -left-1.5 flex size-4 items-center justify-center rounded-full border border-foreground bg-primary text-primary-foreground"
          data-testid="battle-badge"
        >
          <Badge className="size-2.5" />
        </span>
      ) : null}
      <span
        className="absolute bottom-0 -left-1.5 flex h-4 min-w-4 items-center justify-center rounded-full border border-foreground bg-card px-0.5 text-[11px] leading-none font-black tabular-nums"
        data-testid="battle-level"
        title={`Cấp ${view.level}`}
      >
        <span className="sr-only">Cấp </span>
        {view.level}
      </span>
    </div>
  );
}

function Foe({
  portrait,
  result,
}: {
  portrait: ReactNode;
  result: BattleResultView | null;
}) {
  const outcome = result?.outcome ?? undefined;
  return (
    <div className="relative size-10 shrink-0" data-outcome={outcome}>
      <span
        aria-hidden="true"
        className="riff-game__foe block size-full overflow-hidden rounded-full border-2 border-foreground bg-background"
      >
        {portrait}
      </span>
      {result?.badge != null ? (
        <span
          className={cn(
            'riff-game__stamp absolute bottom-0 left-1/2 -translate-x-1/2 rounded-sm border-2 border-foreground px-0.5 font-display text-base leading-4 whitespace-nowrap',
            result.outcome === 'fled'
              ? 'bg-secondary text-secondary-foreground'
              : 'bg-card text-card-foreground',
          )}
          data-testid="battle-stamp"
        >
          {result.badge}
        </span>
      ) : null}
    </div>
  );
}

function SkillRow({
  skills,
  onArm,
}: {
  skills: BattleSkillView[];
  onArm: BattlePanelProps['onArm'];
}) {
  return (
    <div aria-label="Chiêu" className="grid h-full grid-cols-3 gap-1.5" role="group">
      {skills.map((skill) => {
        const Icon =
          skill.state === 'armed'
            ? Check
            : skill.state === 'locked'
              ? Lock
              : BATTLE_SKILL_ICONS[skill.id];
        return (
          <Button
            aria-label={skill.label}
            aria-pressed={skill.state === 'armed'}
            className={cn(
              'h-full min-w-0 flex-col gap-0 rounded-lg border-2 px-0 py-0 tracking-tight shadow-[2px_2px_0_var(--foreground)]',
              skill.state === 'armed' &&
                'translate-x-0.5 translate-y-0.5 border-foreground bg-primary text-primary-foreground shadow-none hover:bg-primary hover:text-primary-foreground dark:hover:bg-primary',
              skill.state === 'ready' && 'border-foreground bg-card',
              skill.state === 'locked' &&
                'border-dashed border-foreground/50 bg-muted/50 text-muted-foreground shadow-none disabled:opacity-100',
            )}
            disabled={skill.state === 'locked'}
            key={skill.id}
            onClick={() => onArm(skill.state === 'armed' ? null : skill.id)}
            title={skill.label}
            type="button"
            variant="ghost"
          >
            <span className="flex max-w-full items-center gap-0.5 text-xs leading-[15px] font-black">
              <Icon aria-hidden="true" className="size-3 shrink-0" />
              <span className="truncate">{skill.name}</span>
            </span>
            <span className="max-w-full truncate text-[11px] leading-[13px] font-bold">
              {skill.note}
            </span>
          </Button>
        );
      })}
    </div>
  );
}

/** One mark per graded word, filled when it was right. */
function Words({ result }: { result: BattleResultView }) {
  const step = result.total > 1 ? Math.min(70, 600 / (result.total - 1)) : 0;
  return (
    <span aria-hidden="true" className="flex min-w-0 flex-1 items-center gap-0.5">
      {Array.from({ length: result.total }, (_, index) => (
        <span
          className={cn(
            'riff-game__word h-4 max-w-3.5 min-w-0 flex-1 rounded-[3px] border',
            index < result.right
              ? 'border-foreground bg-primary'
              : 'border-dashed border-foreground/60 bg-card',
          )}
          data-hit={index < result.right || undefined}
          key={index}
          style={{ animationDelay: `${Math.round(index * step)}ms` }}
        />
      ))}
    </span>
  );
}

function wordsLine(result: BattleResultView): string {
  return `Trúng ${result.right}/${result.total} từ`;
}

function StrikeRow({ result }: { result: BattleResultView }) {
  return (
    <div className="flex h-full items-center gap-2 rounded-lg border-2 border-foreground/30 px-2">
      <Words result={result} />
      <span className="shrink-0 text-xs font-black tabular-nums">
        {wordsLine(result)}
      </span>
    </div>
  );
}

function NoteRow({ result }: { result: BattleResultView }) {
  return (
    <div className="flex h-full flex-col justify-center gap-0.5 rounded-lg border-2 border-foreground/30 px-2">
      <div className="flex items-center gap-2 text-[11px] leading-[13px]">
        <Words result={result} />
        <span className="shrink-0 font-black tabular-nums">
          {wordsLine(result)}
        </span>
      </div>
      <p className="truncate text-xs leading-[15px]">
        {result.used === null ? null : `${BATTLE_SKILL_NAMES[result.used]}: `}
        {result.note}
      </p>
    </div>
  );
}

function CardRow({
  result,
  onOpen,
}: {
  result: BattleResultView;
  onOpen: () => void;
}) {
  const card = result.card!;
  const Mark = BATTLE_TIER_MARKS[card.tier];
  return (
    <button
      aria-label={`Xem thẻ ${card.tierName}: ${card.text}`}
      className={cn(
        'riff-game__card flex h-full w-full items-center gap-2 overflow-hidden rounded-lg px-1.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-muted',
        BATTLE_TIER_FRAMES[card.tier],
      )}
      data-tier={card.tier}
      onClick={onOpen}
      type="button"
    >
      <span className="flex w-[4.75rem] shrink-0 flex-col items-center text-[11px] leading-[13px]">
        <span className="flex items-center gap-0.5 font-black">
          <Mark aria-hidden="true" className="size-3 shrink-0" />
          {card.tierName}
        </span>
        <span className="whitespace-nowrap">{card.changeName}</span>
      </span>
      <span className="line-clamp-2 min-w-0 flex-1 text-[11px] leading-[14px] text-card-foreground">
        {card.text}
      </span>
    </button>
  );
}

function CompactRow({ view, foe }: { view: BattleView; foe: ReactNode }) {
  const Armed = view.armed === null ? null : BATTLE_SKILL_ICONS[view.armed];
  return (
    <div className="flex h-7 items-center gap-2 text-[11px] leading-[13px] whitespace-nowrap">
      <span
        aria-hidden="true"
        className="block size-7 shrink-0 overflow-hidden rounded-full border-2 border-foreground bg-background"
      >
        {foe}
      </span>
      <span className="max-w-[38%] min-w-0 truncate font-black">
        {view.foe.name}
      </span>
      <span className="min-w-8 flex-1">
        <Meter
          key={view.foe.key}
          meter={view.meter}
          road={view.foe.id === null}
        />
      </span>
      <span className="shrink-0 tabular-nums">{view.meter.text}</span>
      {Armed !== null && view.armed !== null ? (
        <Armed
          aria-label={`${BATTLE_SKILL_NAMES[view.armed]} đang bật`}
          className="size-3.5 shrink-0"
          role="img"
        />
      ) : null}
      <span className="shrink-0 rounded-sm border border-foreground bg-accent px-1 font-black text-accent-foreground tabular-nums">
        ×{view.combo}
      </span>
    </div>
  );
}

/** The end of the road has no foe to draw: a seal stands in its place. */
function LinhSonSeal() {
  return (
    <span className="flex size-full items-center justify-center bg-secondary text-secondary-foreground">
      <svg
        aria-hidden="true"
        className="size-2/3"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
        viewBox="0 0 24 24"
      >
        <path d="M7 5h10a2.5 2.5 0 0 1 0 5h-8a2.5 2.5 0 0 0 0 5h9a2.5 2.5 0 0 1 0 5H7" />
        <path d="M7 5v15" />
      </svg>
    </span>
  );
}
