import { Search, Sparkles } from 'lucide-react';
import {
  useState,
  type ClipboardEvent,
  type FormEvent,
} from 'react';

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
  // `/btw` questions are allowed to be much longer than a dictionary query.
  // Raise the cap as soon as the command is typed, and intercept a pasted
  // `/btw …` so the browser cannot truncate it at the lookup limit first.
  const inputMaxLength =
    isBtw || chatOnly
      ? BTW_QUESTION_MAX_LENGTH + '/btw '.length
      : MAX_LOOKUP_LENGTH;

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    if (!btwEnabled) {
      return;
    }
    const pasted = event.clipboardData.getData('text').trimStart();
    if (!/^\/btw(\s|$)/i.test(pasted)) {
      return;
    }
    event.preventDefault();
    setText(pasted.slice(0, BTW_QUESTION_MAX_LENGTH + '/btw '.length));
  };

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
    const rect = event.currentTarget.getBoundingClientRect();
    onSubmit(value, {
      left: rect.left,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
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
        onPaste={handlePaste}
        placeholder={chatOnly ? 'Hỏi AI…' : 'Tra từ, cụm hoặc câu ngắn…'}
        spellCheck={false}
        value={text}
      />
      {/* No submit button for a question: a disabled one would swallow Enter. */}
      {isBtw || chatOnly ? null : (
        <Button
          aria-label="Tra từ"
          disabled={!lookupEnabled}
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
