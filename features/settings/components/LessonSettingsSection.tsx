import { useEffect, useRef } from 'react';

import {
  ApiKeyField,
  BaseUrlField,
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
  revealed = false,
}: {
  /** The learner came for this group: scroll the tab to it, once. */
  revealed?: boolean;
}) {
  const lesson = useAiLessonSettings();
  const { provider, isManual, keys } = lesson;
  const efforts = lesson.model?.efforts ?? [];
  const host = useRef<HTMLDivElement>(null);
  const shown = useRef(false);
  // The group grows as the key and the models arrive: scroll once they have,
  // or the pane is still too short to bring it to the top. An endpoint without
  // a URL asks for no models, so it is as tall as it gets.
  const complete =
    lesson.loaded &&
    keys.known &&
    (lesson.catalog.status === 'ready' || lesson.catalog.status === 'error');
  useEffect(() => {
    const pane = host.current?.closest('[data-slot="tabs-content"]');
    if (!revealed || !complete || shown.current || !pane || !host.current) {
      return;
    }
    // Once per opening: the group lives as long as the surface is open.
    shown.current = true;
    // Never move the pane under a field the learner is already in.
    if (document.activeElement?.matches('input, textarea, select')) return;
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
        AI soạn câu giao tiếp và ngữ pháp từ phụ đề. Chỉ gửi khi bạn bấm tạo,
        thêm hoặc thử lại: tiêu đề, kênh và một phần phụ đề.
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

          {isManual ? (
            <BaseUrlField
              baseUrl={lesson.baseUrl}
              note={
                lesson.sharesTabModel
                  ? 'Dùng chung với tab AI: đổi ở đây là đổi cả tab AI.'
                  : null
              }
              onSave={lesson.saveBaseUrl}
            />
          ) : null}

          {lesson.needsBaseUrl ? null : (
            <>
              {keys.known && !keys.configured ? (
                <ApiKeyField
                  configured={false}
                  isManual={isManual}
                  key={provider.id}
                  onSave={lesson.saveKey}
                  providerLabel={provider.label}
                  readFailed={keys.readFailed}
                />
              ) : null}
              <ModelField
                ariaLabel="Model cho Mẫu câu"
                error={lesson.catalog.error}
                isManual={isManual}
                key={`model:${provider.id}`}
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
