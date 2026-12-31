import { Search, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  BTW_QUESTION_MAX_LENGTH,
  parseBtwCommand,
} from '@/features/ai/btw';
import {
  MAX_LOOKUP_LENGTH,
  normalizeLookupText,
  type LookupAnchor,
} from '@/lib/lookup';

type PanelLookupInputProps = {
  /** Normal lookup is only submitted while lookup itself is enabled. */
  lookupEnabled: boolean;
  /** `/btw` and the Hỏi AI button exist only while the AI option is enabled. */
  btwEnabled: boolean;
  onSubmit: (text: string, anchor: LookupAnchor) => void;
  /** False when the chat cannot take the question yet; the text then stays. */
  onBtw: (question: string) => boolean;
};

/** Persistent panel input for lookups and AI questions (Hỏi AI or `/btw`). */
export function PanelLookupInput({
  lookupEnabled,
  btwEnabled,
  onSubmit,
  onBtw,
}: PanelLookupInputProps) {
  const [text, setText] = useState('');
  const btw = btwEnabled ? parseBtwCommand(text) : null;
  const isBtw = btw !== null;
  // With lookup off the box only takes questions, so `/btw` is not needed.
  const chatOnly = btwEnabled && !lookupEnabled;
  // A question may be much longer than a dictionary query, and the box cannot
  // know which one is being typed; a lookup over its own limit says so itself.
  const inputMaxLength = btwEnabled
    ? BTW_QUESTION_MAX_LENGTH + '/btw '.length
    : MAX_LOOKUP_LENGTH;

  // Only opens the chat with a draft; sending stays the learner's own tap.
  const askAi = () => {
    if (onBtw(btw?.question ?? text.trim())) {
      setText('');
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isBtw || (chatOnly && text.trim())) {
      askAi();
      return;
    }
    if (!lookupEnabled) {
      return;
    }
    const value = normalizeLookupText(text);
    if (!value) {
      return;
    }
    const form = event.currentTarget;
    const rect = form.getBoundingClientRect();
    onSubmit(value, {
      left: rect.left,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
      getRect: () => {
        if (!form.isConnected) return null;
        const next = form.getBoundingClientRect();
        return {
          left: next.left,
          top: next.top,
          right: next.right,
          bottom: next.bottom,
        };
      },
    });
  };

  return (
    <form
      className="flex shrink-0 items-center gap-1.5 px-3 pt-2"
      onSubmit={submit}
    >
      <Input
        aria-label={
          chatOnly ? 'Hỏi AI' : btwEnabled ? 'Tra từ hoặc hỏi AI' : 'Tra từ'
        }
        autoComplete="off"
        className="h-8 border-2 border-foreground text-sm font-bold"
        maxLength={inputMaxLength}
        onChange={(event) => setText(event.target.value)}
        placeholder={chatOnly ? 'Hỏi AI…' : 'Tra từ, cụm hoặc câu ngắn…'}
        spellCheck={false}
        value={text}
      />
      {/* No submit button for a question: a disabled one would swallow Enter. */}
      {isBtw || chatOnly ? null : (
        <Button
          aria-label="Tra từ"
          size="icon-sm"
          type="submit"
          variant="outline"
        >
          <Search aria-hidden="true" />
        </Button>
      )}
      {btwEnabled ? (
        <Button
          aria-label="Hỏi AI"
          onClick={askAi}
          size="icon-sm"
          title="Hỏi AI"
          type="button"
          variant="outline"
        >
          <Sparkles aria-hidden="true" />
        </Button>
      ) : null}
    </form>
  );
}
