/**
 * Local demo-code field in Settings → Thiết lập chung (v1.32.1).
 *
 * The field only collects the code and renders the outcome; persistence lives
 * in the active surface (the side panel routes through `useDictationGame`, the
 * popup writes storage directly). A wrong code never touches storage.
 */

import { type FormEvent, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import {
  DICTATION_GAME_UNLOCK_ACTION,
  DICTATION_GAME_UNLOCK_HINT,
  DICTATION_GAME_UNLOCK_LABEL,
  DICTATION_GAME_UNLOCK_PENDING,
  DICTATION_GAME_UNLOCK_PLACEHOLDER,
  dictationGameUnlockStatusLine,
} from '../copy';
import type { DictationGameUnlockStatus } from '../unlock';

type DictationGameUnlockFieldProps = {
  unlock: (code: string) => Promise<DictationGameUnlockStatus>;
};

const STATUS_CLASS = {
  unlocked: 'text-primary',
  invalid: 'text-destructive',
  error: 'text-destructive',
} as const;

export function DictationGameUnlockField({
  unlock,
}: DictationGameUnlockFieldProps) {
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<DictationGameUnlockStatus | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = code.trim();
    if (pending || trimmed.length === 0) {
      return;
    }

    void (async () => {
      setPending(true);
      const result = await unlock(trimmed);
      setPending(false);
      setStatus(result);
      if (result === 'unlocked') {
        setCode('');
      }
    })();
  };

  return (
    <form
      className="flex flex-col gap-1 rounded-lg border-2 border-dashed border-foreground/30 bg-card/60 px-2 py-1.5"
      onSubmit={handleSubmit}
    >
      <Label
        className="text-[11px] leading-none font-black tracking-[0.08em] text-muted-foreground uppercase"
        htmlFor="dictation-game-unlock-code"
      >
        {DICTATION_GAME_UNLOCK_LABEL}
      </Label>

      <div className="flex items-center gap-1.5">
        <Input
          autoComplete="off"
          className="h-7 min-w-0 flex-1 border-2 border-foreground bg-background px-2 text-xs font-bold"
          id="dictation-game-unlock-code"
          onChange={(event) => {
            setCode(event.target.value);
            if (status !== null) {
              setStatus(null);
            }
          }}
          placeholder={DICTATION_GAME_UNLOCK_PLACEHOLDER}
          spellCheck={false}
          value={code}
        />
        <Button
          className="h-7 shrink-0"
          disabled={pending || code.trim().length === 0}
          size="sm"
          type="submit"
          variant="outline"
        >
          {pending
            ? DICTATION_GAME_UNLOCK_PENDING
            : DICTATION_GAME_UNLOCK_ACTION}
        </Button>
      </div>

      <p className="text-[10px] leading-snug font-bold text-muted-foreground">
        {DICTATION_GAME_UNLOCK_HINT}
      </p>

      {status !== null ? (
        <p
          aria-live="polite"
          className={`text-[10px] leading-snug font-black ${STATUS_CLASS[status]}`}
          role="status"
        >
          {dictationGameUnlockStatusLine(status)}
        </p>
      ) : null}
    </form>
  );
}
