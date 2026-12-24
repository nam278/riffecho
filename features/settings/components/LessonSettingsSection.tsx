import { Sparkles } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { Button } from '@/components/ui/button';
import {
  ApiKeyField,
  EffortField,
  ModelField,
  ProviderField,
} from '@/features/ai/components/AiFields';
import { useAiLessonSettings } from '@/features/ai/hooks/useAiLessonSettings';
import { AI_PROVIDERS } from '@/lib/ai';

/** A select has no empty value; this one means "follow the AI tab". */
const FOLLOW = 'follow';

const PROVIDER_ITEMS = [
  { value: FOLLOW, label: 'Giống tab AI' },
  ...AI_PROVIDERS.map((provider) => ({
    value: provider.id,
    label: provider.label,
  })),
];

const NOTE = 'text-[11px] leading-snug font-bold text-muted-foreground';

/** Settings → Luyện tập → Mẫu câu: the AI that writes lessons (#261). */
export function LessonSettingsSection({
  onOpenAiTab,
  revealed = false,
}: {
  /** The endpoint's Base URL is set on the AI tab. */
  onOpenAiTab: () => void;
  /** The learner came for this group: scroll the tab to it. */
  revealed?: boolean;
}) {
  const lesson = useAiLessonSettings();
  const { provider, isManual, keys } = lesson;
  const efforts = lesson.model?.efforts ?? [];
  const host = useRef<HTMLDivElement>(null);
  // The group grows as the key and the models arrive: scroll once they have,
  // or the pane is still too short to bring it to the top.
  const complete =
    lesson.loaded &&
    keys.known &&
    (lesson.catalog.status === 'ready' || lesson.catalog.status === 'error');
  useEffect(() => {
    const pane = host.current?.closest('[data-slot="tabs-content"]');
    if (!revealed || !complete || !pane || !host.current) return;
    // Only the pane scrolls: `scrollIntoView` would move the dialog too.
    pane.scrollTop +=
      host.current.getBoundingClientRect().top -
      pane.getBoundingClientRect().top;
  }, [revealed, complete]);

  return (
    <div className="flex flex-col gap-2.5" id="settings-lesson" ref={host}>
      <p className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
        Mẫu câu
      </p>
      <p className={NOTE}>
        AI soạn câu giao tiếp và ngữ pháp từ phụ đề. Chỉ gửi khi bạn bấm Tạo bài
        học hoặc Thêm câu: tiêu đề, kênh và một phần phụ đề.
      </p>

      {lesson.loaded ? (
        <>
          <ProviderField
            ariaLabel="Provider cho Mẫu câu"
            items={PROVIDER_ITEMS}
            onChange={(value) =>
              lesson.selectProvider(value === FOLLOW ? '' : value)
            }
            value={lesson.chosenProvider || FOLLOW}
          />
          {lesson.chosenProvider === '' ? (
            <p className={NOTE}>Đang dùng {provider.label}.</p>
          ) : null}

          {lesson.needsBaseUrl ? (
            <Button
              className="h-8 w-full text-[11px] font-black"
              onClick={onOpenAiTab}
              type="button"
              variant="outline"
            >
              <Sparkles aria-hidden="true" />
              Nhập Base URL trong tab AI
            </Button>
          ) : (
            <>
              {keys.known && !keys.configured ? (
                <ApiKeyField
                  configured={false}
                  isManual={isManual}
                  key={provider.id}
                  onDelete={async () => {}}
                  onSave={lesson.saveKey}
                  providerLabel={provider.label}
                  readFailed={keys.readFailed}
                />
              ) : null}
              <ModelField
                ariaLabel="Model cho Mẫu câu"
                error={lesson.catalog.error}
                isManual={isManual}
                manualDraft={lesson.ownModelId}
                manualHint={
                  lesson.sharesTabModel
                    ? 'Để trống thì dùng Model ID của tab AI.'
                    : 'Nhập đúng Model ID mà endpoint chấp nhận.'
                }
                manualInputLabel="Model ID cho Mẫu câu"
                modelId={lesson.model?.id ?? ''}
                models={lesson.catalog.models}
                note="Model này chỉ dùng cho Mẫu câu; dịch và Hỏi AI theo tab AI."
                onChoose={lesson.chooseModel}
                onRefresh={lesson.catalog.refresh}
                options={lesson.options}
                providerLabel={provider.label}
                selectedModel={lesson.model}
                status={lesson.catalog.status}
              />
              {efforts.length > 0 && !isManual ? (
                <EffortField
                  ariaLabel="Mức suy nghĩ cho Mẫu câu"
                  efforts={efforts}
                  hint="Cao hơn thì bài kỹ hơn nhưng chờ lâu hơn."
                  label="Mức suy nghĩ"
                  onChange={lesson.chooseEffort}
                  value={lesson.effort}
                />
              ) : null}
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
