import { useEffect, useState } from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { AI_PROVIDERS, type AiUsageMeter } from '@/lib/ai';
import { EXPLAIN_LEVELS } from '@/lib/sentence-explain';
import { cn } from '@/lib/utils';

import {
  aiFailureCopy,
  usageMeterCopy,
  usageMeterLabel,
} from '../copy';
import { aiSettingsView } from '../settings-view';
import { useAiSettings } from '../hooks/useAiSettings';
import {
  ApiKeyField,
  BaseUrlField,
  EffortField,
  ModelField,
  ProviderField,
} from './AiFields';

const PROVIDER_ITEMS = AI_PROVIDERS.map((provider) => ({
  value: provider.id,
  label: provider.label,
}));

const METERS = ['rolling', 'weekly', 'monthly'] as const;

const EXPLAIN_LEVEL_ITEMS = [
  { value: 'none', label: 'Không chọn' },
  ...EXPLAIN_LEVELS.map((level) => ({ value: level, label: level })),
];

function UsageMeterRow({
  meterKey,
  meter,
}: {
  meterKey: (typeof METERS)[number];
  meter: AiUsageMeter;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
        <span>{usageMeterLabel(meterKey)}</span>
        <span
          className={cn(
            meter.status === 'rate-limited' && 'text-destructive',
          )}
        >
          {usageMeterCopy(meter)}
        </span>
      </div>
      <Progress
        aria-label={`Đã dùng ${usageMeterLabel(meterKey)}: ${meter.percent}%`}
        className={cn(
          'h-2 gap-0',
          '[&_[data-slot=progress-track]]:h-2 [&_[data-slot=progress-track]]:border-2 [&_[data-slot=progress-track]]:border-foreground',
          '[&_[data-slot=progress-track]]:bg-muted [&_[data-slot=progress-indicator]]:bg-primary',
        )}
        max={100}
        value={meter.percent}
      />
    </div>
  );
}

/** Settings → AI → Nhà cung cấp AI: provider, key, model, effort, usage. */
export function AiSettingsSection() {
  const ai = useAiSettings();
  const efforts = ai.selectedModel?.efforts ?? [];
  const view = aiSettingsView({
    isManual: ai.isManual,
    hasUsage: ai.provider.usageUrl !== undefined,
    modelsStatus: ai.modelsStatus,
    modelCount: ai.models.length,
    effortCount: efforts.length,
  });
  const usageMeters = METERS.flatMap((key) => {
    const meter = ai.usage?.[key] ?? null;
    return meter === null ? [] : [{ key, meter }];
  });

  return (
    <div className="flex flex-col gap-2.5">
      <ProviderField
        ariaLabel="AI provider"
        items={PROVIDER_ITEMS}
        onChange={ai.selectProvider}
        value={ai.providerId}
      />

      {ai.isManual ? (
        <BaseUrlField
          baseUrl={ai.manualBaseUrl}
          onSave={ai.saveManualBaseUrl}
        />
      ) : null}

      <ApiKeyField
        configured={ai.keyConfigured}
        isManual={ai.isManual}
        onDelete={ai.deleteKey}
        onSave={ai.saveKey}
        providerLabel={ai.providerLabel}
        readFailed={ai.keyReadFailed}
      />

      <ModelField
        ariaLabel="AI model"
        error={ai.modelsError}
        isManual={ai.isManual}
        manualInputLabel="Model ID tự cấu hình"
        modelId={ai.modelId}
        models={ai.models}
        note="Dùng cho dịch, giải thích và Hỏi AI. Mẫu câu chọn model riêng trong Luyện tập."
        onChoose={ai.chooseModel}
        onRefresh={ai.refreshModels}
        options={ai.modelOptions}
        providerLabel={ai.providerLabel}
        selectedModel={ai.selectedModel}
        status={ai.modelsStatus}
      />

      {view.showEffort ? (
        <EffortField
          ariaLabel="AI effort"
          efforts={efforts}
          hint={
            efforts.includes('none')
              ? 'Tắt = không thinking, dịch nhanh hơn; chất lượng có thể giảm.'
              : null
          }
          label="Mức suy nghĩ"
          onChange={ai.chooseEffort}
          value={ai.effort}
        />
      ) : null}

      <div className="flex flex-col gap-1.5">
        <p className="text-[11px] font-black tracking-[0.08em] uppercase">
          Trình độ giải thích câu
        </p>
        <Select
          items={EXPLAIN_LEVEL_ITEMS}
          onValueChange={(value) => {
            if (typeof value === 'string') {
              ai.chooseExplainLevel(value === 'none' ? '' : value);
            }
          }}
          value={ai.explainLevel === '' ? 'none' : ai.explainLevel}
        >
          <SelectTrigger
            aria-label="Trình độ giải thích câu"
            className="w-full border-2 border-foreground font-bold"
            size="sm"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EXPLAIN_LEVEL_ITEMS.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-[11px] leading-snug font-bold text-muted-foreground">
          Chỉ là mức bạn tự khai để AI giải thích vừa sức, không phải bài kiểm
          tra hay điểm đánh giá.
        </p>
      </div>

      {view.showUsage ? (
        <div className="flex flex-col gap-1.5 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-black tracking-[0.08em] uppercase">
              Usage
            </p>
            <Button
              disabled={!ai.keyConfigured || ai.usageStatus === 'loading'}
              onClick={ai.refreshUsage}
              size="xs"
              type="button"
              variant="outline"
            >
              <RefreshCw aria-hidden="true" />
              Kiểm tra key
            </Button>
          </div>

          {!ai.keyConfigured ? (
            <p className="text-[11px] leading-snug font-bold text-muted-foreground">
              Lưu key để xem giới hạn 5 giờ, tuần và tháng của {ai.providerLabel}.
            </p>
          ) : ai.usageStatus === 'loading' ? (
            <p className="text-[11px] font-bold text-muted-foreground">
              Đang kiểm tra key…
            </p>
          ) : ai.usageStatus === 'error' ? (
            <div className="flex flex-col gap-1">
              <p className="text-[11px] leading-snug font-bold text-destructive">
                {aiFailureCopy(ai.usageError ?? 'failed', ai.providerLabel)}
              </p>
              <Button
                className="self-start"
                onClick={ai.refreshUsage}
                size="xs"
                type="button"
                variant="outline"
              >
                <RefreshCw aria-hidden="true" />
                Thử lại
              </Button>
            </div>
          ) : usageMeters.length === 0 ? (
            <p className="text-[11px] leading-snug font-bold text-muted-foreground">
              Provider này không trả về số liệu usage. Key vẫn dùng được nếu
              model chạy.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {usageMeters.map(({ key, meter }) => (
                <UsageMeterRow key={key} meter={meter} meterKey={key} />
              ))}
            </div>
          )}
        </div>
      ) : null}

      <p className="rounded-md border-2 border-foreground/30 bg-muted/60 px-2 py-1.5 text-[11px] leading-snug font-bold text-muted-foreground">
        Key và system prompt tuỳ chỉnh chỉ lưu trong chrome.storage.local trên
        máy này, không đồng bộ và không được mã hoá — ai mở được profile Chrome
        có thể đọc chúng. Chỉ khi bật nguồn dịch AI, câu đang chọn, câu trước đó
        làm ngữ cảnh, các câu đang thấy và tối đa 3 câu kế tiếp trong panel
        hoặc trên thanh phụ đề (một request batch) mới được gửi tới{' '}
        {ai.providerLabel}; prompt
        `/btw` tuỳ chỉnh được gửi
        cùng mỗi request
        `/btw`. Mẫu câu gửi riêng khi bạn bấm, xem Luyện tập.
        {ai.providerNote ? ` ${ai.providerNote}` : ''}
      </p>

      {ai.isManual ? (
        <p className="rounded-md border-2 border-foreground/30 bg-muted/60 px-2 py-1.5 text-[11px] leading-snug font-bold text-muted-foreground">
          Base URL và key (nếu có) chỉ lưu trên máy này. Request đi thẳng tới
          origin bạn đã cấp quyền; đổi endpoint sẽ xoá key manual cũ để không
          gửi credential sang host mới.
        </p>
      ) : null}
    </div>
  );
}

/** Settings → AI → Dữ liệu AI: clear persisted AI translations/explanations. */
export function AiDataSection({
  onClearCache,
}: {
  onClearCache: () => Promise<void>;
}) {
  const [cacheBusy, setCacheBusy] = useState(false);

  const clearCache = async () => {
    setCacheBusy(true);
    try {
      await onClearCache();
      toast.success('Đã xoá cache AI.');
    } catch {
      toast.error('Không xoá được cache AI — thử lại.');
    } finally {
      setCacheBusy(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
      <div className="min-w-0">
        <p className="text-[11px] font-black tracking-[0.08em] uppercase">
          Cache AI
        </p>
        <p className="text-[11px] leading-snug font-bold text-muted-foreground">
          Xoá bản dịch AI và giải thích câu đã lưu trên máy này.
        </p>
      </div>
      <Button
        aria-label="Xoá cache AI"
        className="text-foreground [&_svg]:text-destructive"
        disabled={cacheBusy}
        onClick={() => {
          void clearCache();
        }}
        size="xs"
        type="button"
        variant="destructive"
      >
        <Trash2 aria-hidden="true" />
        Xoá cache
      </Button>
    </div>
  );
}
