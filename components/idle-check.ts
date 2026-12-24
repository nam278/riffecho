import { cn } from '@/lib/utils';

/**
 * Kiểm tra on the side-panel practice cards while there is nothing to check:
 * dashed and muted rather than faded, so it stays readable. Spread on the
 * button, enabled or not; `data-idle-check` marks the one that takes this look
 * while disabled.
 */
export function idleCheck(className: string) {
  return {
    className: cn(
      className,
      'disabled:border-dashed disabled:text-muted-foreground disabled:opacity-100',
    ),
    'data-idle-check': '',
  };
}
