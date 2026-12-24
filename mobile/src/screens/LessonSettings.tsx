/**
 * Cài đặt → Luyện tập → Mẫu câu (#261): the AI that writes lessons. Mirrors the
 * extension's `LessonSettingsSection`.
 */
import { useEffect, useMemo, useRef } from 'react';

import {
  AI_PROVIDERS,
  aiLessonProviderPatch,
  getAiProvider,
  MANUAL_AI_PROVIDER,
  resolveAiLessonProvider,
  resolveAiLessonSelection,
} from '@riff/lib/ai';
import type { RiffStorage, Settings } from '@riff/lib/storage';

import {
  ApiKeyField,
  BaseUrlField,
  EffortField,
  ModelField,
  ProviderField,
  saveEndpoint,
} from '@/screens/AiFields';
import { useKeyPresence, useModelCatalog } from '@/state/use-ai-fields';

/** A select has no empty value; this one means "follow the AI tab". */
const FOLLOW = 'follow';

const PROVIDER_ITEMS = [
  { value: FOLLOW, label: 'Giống tab AI' },
  ...AI_PROVIDERS.map((provider) => ({
    value: provider.id,
    label: provider.label,
  })),
];

const NOTE = 'text-[10px] leading-snug font-bold text-muted-foreground';

export function LessonSettings({
  storage,
  settings,
  onPatch,
  onKeySaved,
  reveal,
  onRevealed,
}: {
  storage: RiffStorage;
  settings: Settings;
  onPatch: (patch: Partial<Settings>) => void;
  onKeySaved: () => void;
  /** The learner came for this group, and what is above it has its height. */
  reveal: boolean;
  onRevealed: () => void;
}) {
  const { aiProvider, aiLessonProvider, aiManualBaseUrl } = settings;
  const provider = useMemo(
    () =>
      resolveAiLessonProvider({
        aiProvider,
        aiLessonProvider,
        aiManualBaseUrl,
      }),
    [aiLessonProvider, aiManualBaseUrl, aiProvider],
  );
  const isManual = provider.id === MANUAL_AI_PROVIDER.id;
  const needsBaseUrl = isManual && aiManualBaseUrl.length === 0;
  const sharesTabModel = aiProvider === MANUAL_AI_PROVIDER.id;
  const chosen = getAiProvider(aiLessonProvider) ? aiLessonProvider : '';
  const keys = useKeyPresence(storage, provider.id);
  const catalog = useModelCatalog(provider);
  const selection =
    catalog.status === 'ready' || catalog.status === 'error'
      ? resolveAiLessonSelection(settings, catalog.models)
      : null;
  const model = selection?.model ?? null;
  const efforts = model?.efforts ?? [];

  const host = useRef<HTMLDivElement>(null);
  // The group grows as the key and the models arrive: scroll once they have,
  // or the pane is still too short to bring it to the top. A manual endpoint
  // has no catalog to wait for.
  const complete =
    keys.known &&
    (isManual || catalog.status === 'ready' || catalog.status === 'error');
  useEffect(() => {
    const pane = host.current?.closest('[data-slot="tabs-content"]');
    if (!reveal || !complete || !pane || !host.current) return;
    onRevealed();
    // Never move the pane under a field the learner is already in.
    if (document.activeElement?.matches('input, textarea, select')) return;
    pane.scrollTop +=
      host.current.getBoundingClientRect().top -
      pane.getBoundingClientRect().top;
  }, [complete, onRevealed, reveal]);

  return (
    <div className="flex flex-col gap-2.5" id="settings-lesson" ref={host}>
      <p className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
        Mẫu câu
      </p>
      <p className={NOTE}>
        AI soạn câu giao tiếp và ngữ pháp từ phụ đề. Chỉ gửi khi bạn bấm tạo,
        thêm hoặc thử lại: tiêu đề, kênh và một phần phụ đề.
      </p>

      <ProviderField
        ariaLabel="Provider cho Mẫu câu"
        items={PROVIDER_ITEMS}
        onChange={(value) =>
          onPatch(aiLessonProviderPatch(value === FOLLOW ? '' : value))
        }
        value={chosen || FOLLOW}
      />
      {chosen === '' ? (
        <p className={NOTE}>Đang dùng {provider.label}.</p>
      ) : null}

      {isManual ? (
        <BaseUrlField
          baseUrl={aiManualBaseUrl}
          note={
            sharesTabModel
              ? 'Dùng chung với tab AI: đổi ở đây là đổi cả tab AI.'
              : null
          }
          onSave={async (raw) => {
            const result = await saveEndpoint(storage, raw, (baseUrl) =>
              onPatch({ aiManualBaseUrl: baseUrl }),
            );
            if (result.ok && result.changed) keys.update(false);
            return result;
          }}
        />
      ) : null}

      {needsBaseUrl ? null : (
        <>
          {keys.known && !keys.configured ? (
            <ApiKeyField
              configured={false}
              isManual={isManual}
              key={provider.id}
              onSave={async (key) => {
                await storage.setAiKey(provider.id, key);
                keys.update(true);
                onKeySaved();
              }}
              providerLabel={provider.label}
              readFailed={keys.readFailed}
            />
          ) : null}
          <ModelField
            ariaLabel="Model cho Mẫu câu"
            error={catalog.error}
            isManual={isManual}
            key={`model:${provider.id}`}
            manualDraft={settings.aiLessonModel}
            manualHint={
              sharesTabModel
                ? 'Để trống thì dùng Model ID của tab AI.'
                : 'Nhập đúng Model ID mà endpoint chấp nhận.'
            }
            manualInputLabel="Model ID cho Mẫu câu"
            modelId={model?.id ?? ''}
            models={catalog.models}
            note="Model này chỉ dùng cho Mẫu câu; dịch và Hỏi AI theo tab AI."
            onChoose={(id) =>
              onPatch({ aiLessonModel: id, aiLessonEffort: '' })
            }
            onRefresh={catalog.refresh}
            providerLabel={provider.label}
            selectedModel={model}
            status={catalog.status}
          />
          {efforts.length > 0 && !isManual ? (
            <EffortField
              ariaLabel="Mức suy nghĩ cho Mẫu câu"
              efforts={efforts}
              hint="Cao hơn thì bài kỹ hơn nhưng chờ lâu hơn."
              onChange={(effort) => onPatch({ aiLessonEffort: effort })}
              value={selection?.effort ?? ''}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
