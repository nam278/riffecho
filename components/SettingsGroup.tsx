import type { ReactNode } from 'react';

/**
 * One titled Settings section (extension + mobile): a small uppercase
 * heading with a hairline rule, followed by the controls in a vertical
 * stack. Shared so both apps group their four tabs the same way.
 */
export function SettingsGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 px-0.5">
        <h2 className="shrink-0 text-[11px] font-black tracking-[0.14em] text-foreground/70 uppercase">
          {title}
        </h2>
        <span
          aria-hidden="true"
          className="h-0.5 min-w-0 flex-1 rounded-full bg-foreground/12"
        />
      </div>
      <div className="flex flex-col gap-2.5">{children}</div>
    </section>
  );
}
