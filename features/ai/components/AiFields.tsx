/**
 * The provider, endpoint, key, model and effort fields of an AI choice, used by
 * the AI tab and by the Mẫu câu group.
 */
import { useEffect, useId, useState } from 'react';
import { Eye, EyeOff, RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { AiFailureKind, AiModel } from '@/lib/ai';

import {
  aiFailureCopy,
  aiModelPrice,
  effortLabel,
  manualEndpointErrorCopy,
  type ManualEndpointSaveError,
} from '../copy';
import type { ManualEndpointSaveResult } from '../manual-endpoint';
import { aiSettingsView } from '../settings-view';
import type { LoadStatus } from '../hooks/useAiCatalog';

const FIELD_LABEL =
  'text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase';
const NOTE = 'text-[11px] leading-snug font-bold text-muted-foreground';
const FAILURE = 'text-[11px] leading-snug font-bold text-destructive';

export function ProviderField({
  ariaLabel,
  items,
  value,
  onChange,
}: {
  ariaLabel: string;
  items: readonly { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className={FIELD_LABEL}>Provider</Label>
      <Select
        items={items}
        onValueChange={(next) => {
          if (typeof next === 'string') {
            onChange(next);
          }
        }}
        value={value}
      >
        <SelectTrigger
          aria-label={ariaLabel}
          className="w-full border-2 border-foreground font-bold"
          size="sm"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function BaseUrlField({
  baseUrl,
  onSave,
  note = null,
}: {
  /** The saved endpoint. */
  baseUrl: string;
  onSave: (raw: string) => Promise<ManualEndpointSaveResult>;
  /** Added to the hint. */
  note?: string | null;
}) {
  const id = useId();
  const [draft, setDraft] = useState(baseUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ManualEndpointSaveError | null>(null);
  useEffect(() => setDraft(baseUrl), [baseUrl]);

  const save = async () => {
    setBusy(true);
    setError(null);
    const result = await onSave(draft);
    if (result.ok) {
      setDraft(result.baseUrl);
      toast.success('Đã lưu endpoint tự cấu hình.');
    } else {
      setError(result.reason);
    }
    setBusy(false);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <Label className={FIELD_LABEL} htmlFor={id}>
        Base URL
      </Label>
      <div className="flex items-center gap-1">
        <Input
          aria-label="Base URL của endpoint AI"
          autoComplete="off"
          className="h-7 border-2 border-foreground text-sm font-bold"
          id={id}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="https://api.example.com/v1"
          spellCheck={false}
          value={draft}
        />
        <Button
          disabled={busy || draft.trim().length === 0}
          onClick={() => void save()}
          size="xs"
          type="button"
        >
          Lưu endpoint
        </Button>
      </div>
      <p className={NOTE}>
        Client tự nối <code>/chat/completions</code>. HTTPS bắt buộc; HTTP chỉ
        dùng được với localhost/127.0.0.1. Quyền chỉ xin cho origin của endpoint
        này.{note === null ? null : ` ${note}`}
      </p>
      {error === null ? null : (
        <p className={FAILURE}>{manualEndpointErrorCopy(error)}</p>
      )}
    </div>
  );
}

export function ApiKeyField({
  providerLabel,
  isManual,
  configured,
  readFailed,
  onSave,
  onDelete,
}: {
  providerLabel: string;
  isManual: boolean;
  configured: boolean;
  readFailed: boolean;
  onSave: (key: string) => Promise<void>;
  /** Absent where a stored key cannot be removed. */
  onDelete?: () => Promise<void>;
}) {
  const id = useId();
  const [draft, setDraft] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const attempt = async (action: () => Promise<void>, message: string) => {
    setBusy(true);
    setFailure(null);
    try {
      await action();
      setDraft('');
      setVisible(false);
    } catch {
      setFailure(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label className={FIELD_LABEL} htmlFor={id}>
          API key
        </Label>
        {configured ? (
          <Badge
            className="border-2 border-foreground bg-secondary text-[11px] font-black text-secondary-foreground"
            variant="secondary"
          >
            Đã lưu
          </Badge>
        ) : null}
      </div>
      <div className="flex items-center gap-1">
        <Input
          aria-label={`API key ${providerLabel}`}
          autoComplete="off"
          className="h-7 border-2 border-foreground text-sm font-bold"
          id={id}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={
            configured
              ? 'Dán key mới để thay key đã lưu'
              : isManual
                ? 'Dán key nếu endpoint cần (tuỳ chọn)'
                : `Dán API key ${providerLabel}`
          }
          spellCheck={false}
          type={visible ? 'text' : 'password'}
          value={draft}
        />
        <Button
          aria-label={visible ? 'Ẩn API key' : 'Hiện API key'}
          onClick={() => setVisible((current) => !current)}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </Button>
        <Button
          disabled={draft.trim().length === 0 || busy}
          onClick={() =>
            void attempt(
              () => onSave(draft),
              'Không lưu được key vào storage. Thử lại.',
            )
          }
          size="xs"
          type="button"
        >
          Lưu
        </Button>
        {configured && onDelete ? (
          <Button
            aria-label="Xoá API key"
            disabled={busy}
            onClick={() =>
              void attempt(onDelete, 'Không xoá được key. Thử lại.')
            }
            size="icon-sm"
            type="button"
            variant="destructive"
          >
            <Trash2 aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      {readFailed ? (
        <p className={FAILURE}>
          Không đọc được key đã lưu. Đóng rồi mở lại Cài đặt để thử lại.
        </p>
      ) : (
        <p className={NOTE}>
          {configured
            ? 'Key đã được lưu trên máy. Nhập key mới nếu muốn thay.'
            : isManual
              ? 'Key tuỳ chọn: local server có thể không cần. Có key thì gửi dạng Bearer.'
              : `Chưa có key. Lấy key từ ${providerLabel} rồi dán vào đây.`}
        </p>
      )}
      {failure ? <p className={FAILURE}>{failure}</p> : null}
    </div>
  );
}

export function ModelField({
  ariaLabel,
  isManual,
  providerLabel,
  modelId,
  selectedModel,
  models,
  options,
  status,
  error,
  note,
  manualInputLabel,
  manualDraft,
  manualHint = 'Provider tự cấu hình không có catalog; nhập đúng Model ID mà endpoint chấp nhận.',
  onChoose,
  onRefresh,
}: {
  ariaLabel: string;
  isManual: boolean;
  providerLabel: string;
  modelId: string;
  selectedModel: AiModel | null;
  models: readonly AiModel[];
  options: readonly AiModel[];
  status: LoadStatus;
  error: AiFailureKind | null;
  note: string;
  manualInputLabel: string;
  /** What the endpoint's input holds; the model id when it has its own. */
  manualDraft?: string;
  manualHint?: string;
  onChoose: (modelId: string) => void;
  onRefresh: () => void;
}) {
  const saved = isManual ? (manualDraft ?? modelId) : '';
  const [manualId, setManualId] = useState(saved);
  useEffect(() => {
    if (isManual) setManualId(saved);
  }, [isManual, saved]);
  // An empty endpoint model can be a choice: the one of the AI tab.
  const usable =
    manualDraft === undefined
      ? manualId.trim().length > 0
      : manualId.trim() !== manualDraft;
  const use = () => {
    if (usable) onChoose(manualId);
  };

  const manualModel =
    status === 'ready' &&
    modelId.trim().length > 0 &&
    !models.some((model) => model.id === modelId);
  const view = aiSettingsView({
    isManual,
    hasUsage: false,
    modelsStatus: status,
    modelCount: models.length,
    effortCount: 0,
  });

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label className={FIELD_LABEL}>Model</Label>
        {view.showCatalog && status === 'ready' ? (
          <Button
            aria-label="Tải lại danh sách model"
            onClick={onRefresh}
            size="icon-xs"
            type="button"
            variant="ghost"
          >
            <RefreshCw aria-hidden="true" />
          </Button>
        ) : null}
      </div>

      {isManual ? (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1">
            <Input
              aria-label={manualInputLabel}
              autoComplete="off"
              className="h-7 border-2 border-foreground text-sm font-bold"
              onChange={(event) => setManualId(event.target.value)}
              placeholder="model-id"
              spellCheck={false}
              value={manualId}
            />
            <Button disabled={!usable} onClick={use} size="xs" type="button">
              Dùng
            </Button>
          </div>
          <p className={NOTE}>{manualHint}</p>
        </div>
      ) : null}

      {!isManual && (status === 'loading' || status === 'idle') ? (
        <p className="text-[11px] font-bold text-muted-foreground">
          Đang tải danh sách model…
        </p>
      ) : null}

      {!isManual && status === 'ready' && models.length > 0 ? (
        <Select
          items={options.map((model) => ({
            value: model.id,
            label: model.name,
          }))}
          onValueChange={(value) => {
            if (typeof value === 'string') {
              onChoose(value);
            }
          }}
          value={modelId}
        >
          <SelectTrigger
            aria-label={ariaLabel}
            className="w-full border-2 border-foreground font-bold"
            size="sm"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((model) => (
              <SelectItem
                className="items-start whitespace-normal"
                key={model.id}
                value={model.id}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{model.name}</span>
                  <span className="text-[11px] font-bold text-muted-foreground">
                    {aiModelPrice(model)}
                  </span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}

      {!isManual && status === 'error' ? (
        <p className={FAILURE}>
          {aiFailureCopy(error ?? 'failed', providerLabel)}
        </p>
      ) : null}

      {!isManual && status === 'ready' && models.length === 0 ? (
        <p className={NOTE}>
          Catalog không trả về model chat. Nhập ID thủ công hoặc thử lại.
        </p>
      ) : null}

      {!isManual && selectedModel ? (
        <p className={NOTE}>
          {aiModelPrice(selectedModel)}
          {manualModel ? ' · ID thủ công' : ''}
        </p>
      ) : null}

      {view.showModelIdInput ? (
        <div className="flex items-center gap-1">
          <Input
            aria-label="Model ID thủ công"
            autoComplete="off"
            className="h-7 border-2 border-foreground text-sm font-bold"
            onChange={(event) => setManualId(event.target.value)}
            placeholder="model-id"
            spellCheck={false}
            value={manualId}
          />
          <Button disabled={!usable} onClick={use} size="xs" type="button">
            Dùng
          </Button>
          <Button onClick={onRefresh} size="xs" type="button" variant="outline">
            <RefreshCw aria-hidden="true" />
            Thử lại
          </Button>
        </div>
      ) : null}

      <p className={NOTE}>{note}</p>
    </div>
  );
}

export function EffortField({
  ariaLabel,
  label,
  efforts,
  value,
  hint,
  onChange,
}: {
  ariaLabel: string;
  label: string;
  efforts: readonly string[];
  value: string;
  hint: string | null;
  onChange: (effort: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className={FIELD_LABEL}>{label}</Label>
      <ToggleGroup
        aria-label={ariaLabel}
        className="comic-shadow-sm w-full rounded-lg border-2 border-foreground bg-card p-0.5"
        onValueChange={(values) => {
          const next = values[0];
          if (next !== undefined) {
            onChange(next);
          }
        }}
        value={value.length > 0 ? [value] : []}
      >
        {efforts.map((effort) => (
          <ToggleGroupItem
            className="h-7 flex-1 rounded-md px-1 text-[11px] font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
            key={effort}
            value={effort}
          >
            {effortLabel(effort)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {hint ? (
        <p className="text-[11px] font-bold text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
