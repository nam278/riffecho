/**
 * Settings → AI: editable `/btw` system prompt (#184) — mobile port
 * of the extension's `BtwPromptField` with ≥44pt buttons and a
 * `text-base` textarea (iOS no-zoom delta). The prompt applies to new
 * conversations; a chat with answers keeps the prompt it froze.
 */
import { useEffect, useState } from 'react';

import { Badge } from '@riff/components/ui/badge';
import { Button } from '@riff/components/ui/button';
import { Textarea } from '@riff/components/ui/textarea';

import {
  BTW_SYSTEM_PROMPT,
  BTW_SYSTEM_PROMPT_MAX_LENGTH,
} from '@/state/btw';

type BtwPromptFieldProps = {
  /** Custom prompt from Settings; empty means the built-in default. */
  value: string;
  onChange: (value: string) => void;
  onReset: () => void;
};

export function BtwPromptField({ value, onChange, onReset }: BtwPromptFieldProps) {
  const custom = value.trim().length > 0;
  const saved = custom ? value : BTW_SYSTEM_PROMPT;
  const [draft, setDraft] = useState(saved);

  // Re-sync after a save/reset, or if another surface changes the setting.
  useEffect(() => {
    setDraft(saved);
  }, [saved]);

  const trimmed = draft.trim();
  const dirty = trimmed !== saved.trim();

  const save = () => {
    if (!dirty) {
      return;
    }
    const next = trimmed.length === 0 ? '' : trimmed;
    onChange(next === BTW_SYSTEM_PROMPT ? '' : next);
    setDraft(next.length === 0 ? BTW_SYSTEM_PROMPT : next);
  };

  const reset = () => {
    onReset();
    setDraft(BTW_SYSTEM_PROMPT);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span
          className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase"
          id="ai-btw-system-prompt-label"
        >
          System prompt /btw
        </span>
        <Badge
          className="border-2 border-foreground bg-secondary text-[10px] font-black text-secondary-foreground"
          variant="secondary"
        >
          {custom ? 'Tuỳ chỉnh' : 'Mặc định'}
        </Badge>
      </div>

      <Textarea
        aria-labelledby="ai-btw-system-prompt-label"
        className="max-h-48 min-h-24 resize-y border-2 border-foreground text-base font-bold"
        id="ai-btw-system-prompt"
        maxLength={BTW_SYSTEM_PROMPT_MAX_LENGTH}
        onChange={(event) => setDraft(event.target.value)}
        spellCheck={false}
        value={draft}
      />

      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold text-muted-foreground">
          {draft.length}/{BTW_SYSTEM_PROMPT_MAX_LENGTH}
        </span>
        <div className="flex items-center gap-1">
          <Button
            className="min-h-11 px-3 text-sm"
            disabled={!custom && !dirty}
            onClick={reset}
            type="button"
            variant="outline"
          >
            Khôi phục mặc định
          </Button>
          <Button
            className="min-h-11 px-3 text-sm"
            disabled={!dirty}
            onClick={save}
            type="button"
          >
            Lưu
          </Button>
        </div>
      </div>

      <p className="text-[10px] leading-snug font-bold text-muted-foreground">
        Lưu trên máy và gửi cùng mỗi request /btw trong Player (trừ Tạo
        context luyện nói); hỏi
        nhanh ở Home dùng prompt nhanh cố định. Áp dụng cho cuộc trò
        chuyện mới, chat đã có câu trả lời giữ prompt cũ.
      </p>
    </div>
  );
}
