import { useEffect, useState } from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { AI_PROVIDERS, type AiUsageMeter } from '@/lib/ai';
import { cn } from '@/lib/utils';

import {
  aiFailureCopy,
  manualEndpointErrorCopy,
  usageMeterCopy,
  usageMeterLabel,
} from '../copy';
import { aiSettingsView } from '../settings-view';
import { useAiSettings } from '../hooks/useAiSettings';
import { ApiKeyField, EffortField, ModelField, ProviderField } from './AiFields';

const PROVIDER_ITEMS = AI_PROVIDERS.map((provider) => ({
  value: provider.id,
  label: provider.label,
}));

const METERS = ['rolling', 'weekly', 'monthly'] as const;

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

/** Settings → AI: provider, key, model, effort and Go usage (ticket #33). */
export function AiSettingsSection({
  onClearCache,
}: {
  onClearCache: () => Promise<void>;
}) {
  const ai = useAiSettings();
  const [endpointDraft, setEndpointDraft] = useState('');
  const [cacheBusy, setCacheBusy] = useState(false);

  useEffect(() => {
    setEndpointDraft(ai.manualBaseUrl);
  }, [ai.manualBaseUrl]);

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

  const saveEndpoint = async () => {
    const result = await ai.saveManualBaseUrl(endpointDraft);
    if (result.ok) {
      toast.success('Đã lưu endpoint tự cấu hình.');
    }
  };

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
    <div className="flex flex-col gap-2.5">
      <ProviderField
        ariaLabel="AI provider"
        items={PROVIDER_ITEMS}
        onChange={ai.selectProvider}
        value={ai.providerId}
      />

      {ai.isManual ? (
        <div className="flex flex-col gap-1.5">
          <Label
            className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase"
            htmlFor="ai-base-url"
          >
            Base URL
          </Label>
          <div className="flex items-center gap-1">
            <Input
              aria-label="Base URL của endpoint AI"
              autoComplete="off"
              className="h-7 border-2 border-foreground text-sm font-bold"
              id="ai-base-url"
              onChange={(event) => setEndpointDraft(event.target.value)}
              placeholder="https://api.example.com/v1"
              spellCheck={false}
              value={endpointDraft}
            />
            <Button
              disabled={
                ai.manualSaveBusy || endpointDraft.trim().length === 0
              }
              onClick={() => void saveEndpoint()}
              size="xs"
              type="button"
            >
              Lưu endpoint
            </Button>
          </div>
          <p className="text-[11px] leading-snug font-bold text-muted-foreground">
            Client tự nối <code>/chat/completions</code>. HTTPS bắt buộc; HTTP
            chỉ dùng được với localhost/127.0.0.1. Quyền chỉ xin cho origin của
            endpoint này.
          </p>
          {manualEndpointErrorCopy(ai.manualSaveError) ? (
            <p className="text-[11px] leading-snug font-bold text-destructive">
              {manualEndpointErrorCopy(ai.manualSaveError)}
            </p>
          ) : null}
        </div>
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
          label="Mức suy luận"
          onChange={ai.chooseEffort}
          value={ai.effort}
        />
      ) : null}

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
          disabled={cacheBusy}
          onClick={() => {
            void clearCache();
          }}
          className="text-foreground [&_svg]:text-destructive"
          size="xs"
          type="button"
          variant="destructive"
        >
          <Trash2 aria-hidden="true" />
          Xoá cache
        </Button>
      </div>

      <p className="rounded-md border-2 border-foreground/30 bg-muted/60 px-2 py-1.5 text-[11px] leading-snug font-bold text-muted-foreground">
        Key và system prompt tuỳ chỉnh chỉ lưu trong chrome.storage.local trên
        máy này, không đồng bộ và không được mã hoá — ai mở được profile Chrome
        có thể đọc chúng. Chỉ khi bật nguồn dịch AI, câu đang chọn, câu trước đó
        làm ngữ cảnh, các câu đang thấy và tối đa 3 câu kế tiếp trong panel
        hoặc trên thanh phụ đề (một request batch) mới được gửi tới{' '}
        {ai.providerLabel}; prompt
        `/btw` tuỳ chỉnh được gửi
        cùng mỗi request
        `/btw`.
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
