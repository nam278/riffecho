/**
 * Minimal Tây Du Ký HUD strip (ticket #174, mobile spec §6.5): level +
 * XP progress, streak/tribulation meta, and the last reward line. One
 * compact row so the pinned card below keeps its actions above the
 * fold on phone heights; the reward line only appears after a counted
 * check. The extension's full HUD/stage/banners land in P3.
 */
import { Progress } from '@riff/components/ui/progress';

import type { GameHudView } from '@/state/game-hud-view';

export function GameHud({ view }: { view: GameHudView }) {
  return (
    <section aria-label="Hành trình Tây Du Ký" className="comic-panel px-2.5 py-2">
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-sm font-black">
          Cấp {view.level}
        </span>
        <Progress
          aria-label={`Cấp ${view.level}, ${view.xp} trên ${view.xpNext} XP`}
          className="min-w-0 flex-1 gap-0 [&_[data-slot=progress-track]]:h-2.5 [&_[data-slot=progress-track]]:rounded-full [&_[data-slot=progress-track]]:border-2 [&_[data-slot=progress-track]]:border-foreground [&_[data-slot=progress-track]]:bg-muted [&_[data-slot=progress-indicator]]:bg-primary"
          max={100}
          value={view.xpPercent}
        />
        <span className="shrink-0 text-[11px] font-extrabold tracking-[0.06em] text-muted-foreground uppercase">
          XP {view.xp}/{view.xpNext} · Chuỗi {view.streak} · Kiếp{' '}
          {view.tribulation}/{view.tribulationTotal}
        </span>
      </div>
      {view.rewardLine !== null ? (
        <p
          aria-live="polite"
          className="mt-1 text-sm leading-snug font-bold text-primary"
          role="status"
        >
          {view.rewardLine}
        </p>
      ) : null}
    </section>
  );
}
