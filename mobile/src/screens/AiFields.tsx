/**
 * The provider, endpoint, key, model and effort fields of an AI choice, used
 * by the AI tab and by the Mẫu câu group: the extension's `AiFields` at touch
 * size.
 */
import { useEffect, useState } from 'react';
import { Eye, EyeOff, RefreshCw, Trash2 } from 'lucide-react';

import {
  normalizeManualBaseUrl,
  storeManualBaseUrl,
  type AiFailureKind,
  type AiModel,
  type ManualEndpointError,
} from '@riff/lib/ai';
import type { RiffStorage } from '@riff/lib/storage';

import { Badge } from '@riff/components/ui/badge';
import { Button } from '@riff/components/ui/button';
import { Input } from '@riff/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@riff/components/ui/select';
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@riff/components/ui/toggle-group';

import {
  aiModelPrice,
  aiSettingsView,
  effortLabel,
  manualEndpointErrorCopy,
} from '@/state/ai-settings-view';
import { aiFailureCopy } from '@riff/lib/ai/copy';
import type { CatalogStatus } from '@/state/use-ai-fields';

const FIELD_LABEL =
  'text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase';
const NOTE = 'text-[10px] leading-snug font-bold text-muted-foreground';
const FAILURE = 'text-[10px] leading-snug font-bold text-destructive';
const INPUT =
  'min-h-11 min-w-0 flex-1 border-2 border-foreground text-base font-bold';
const ACTION = 'min-h-11 shrink-0 px-3 text-sm';
const TRIGGER = 'min-h-11 w-full border-2 border-foreground text-sm font-bold';

export function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className={FIELD_LABEL}>{label}</span>
      {children}
    </div>
  );
}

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
    <Field label="Provider">
      <Select
        items={items}
        onValueChange={(next) => {
          if (typeof next === 'string') onChange(next);
        }}
        value={value}
      >
        <SelectTrigger aria-label={ariaLabel} className={TRIGGER}>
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
    </Field>
  );
}

export type EndpointSaveResult =
  | { ok: true; baseUrl: string; changed: boolean }
  | { ok: false; reason: ManualEndpointError | 'failed' };

/**
 * Mobile calls the endpoint directly, so there is no permission to ask for.
 * `onSaved` brings the screen's settings up to date.
 */
export async function saveEndpoint(
  storage: RiffStorage,
  raw: string,
  onSaved: (baseUrl: string) => void,
): Promise<EndpointSaveResult> {
  const normalized = normalizeManualBaseUrl(raw);
  if (!normalized.ok) return normalized;
  const { baseUrl } = normalized.endpoint;
  try {
    const changed = await storeManualBaseUrl(storage, baseUrl);
    onSaved(baseUrl);
    return { ok: true, baseUrl, changed };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

export function BaseUrlField({
  baseUrl,
  onSave,
  note = null,
}: {
  /** The saved endpoint. */
  baseUrl: string;
  onSave: (raw: string) => Promise<EndpointSaveResult>;
  /** Added to the hint. */
  note?: string | null;
}) {
  const [draft, setDraft] = useState(baseUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ManualEndpointError | 'failed' | null>(
    null,
  );
  useEffect(() => setDraft(baseUrl), [baseUrl]);

  const save = async () => {
    setBusy(true);
    setError(null);
    const result = await onSave(draft);
    if (result.ok) setDraft(result.baseUrl);
    else setError(result.reason);
    setBusy(false);
  };
  const failure = manualEndpointErrorCopy(error);

  return (
    <Field label="Base URL">
      <div className="flex items-center gap-1">
        <Input
          aria-label="Base URL của endpoint AI"
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          className={INPUT}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="https://api.example.com/v1"
          spellCheck={false}
          value={draft}
        />
        <Button
          className={ACTION}
          disabled={busy || draft.trim().length === 0}
          onClick={() => void save()}
          type="button"
        >
          Lưu endpoint
        </Button>
      </div>
      <p className={NOTE}>
        Client tự nối <code>/chat/completions</code>. HTTPS bắt buộc; HTTP chỉ
        dùng được với localhost/127.0.0.1. Đổi endpoint sẽ xoá key cũ.
        {note === null ? null : ` ${note}`}
      </p>
      {failure === null ? null : <p className={FAILURE}>{failure}</p>}
    </Field>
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
  const [draft, setDraft] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const attempt = async (action: () => Promise<void>, message: string) => {
    if (busy) return;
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
        <span className={FIELD_LABEL}>API key</span>
        {configured ? (
          <Badge
            className="border-2 border-foreground bg-secondary text-[10px] font-black text-secondary-foreground"
            variant="secondary"
          >
            Đã lưu
          </Badge>
        ) : null}
      </div>
      <div className="flex items-center gap-1">
        <Input
          aria-label={`API key ${providerLabel}`}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          className={INPUT}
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
          className="min-h-11 min-w-11 shrink-0 px-2"
          onClick={() => setVisible((current) => !current)}
          type="button"
          variant="ghost"
        >
          {visible ? (
            <EyeOff aria-hidden="true" className="size-4" />
          ) : (
            <Eye aria-hidden="true" className="size-4" />
          )}
        </Button>
        <Button
          className={ACTION}
          disabled={draft.trim().length === 0 || busy}
          onClick={() =>
            void attempt(
              () => onSave(draft.trim()),
              'Không lưu được key. Thử lại.',
            )
          }
          type="button"
        >
          Lưu
        </Button>
        {configured && onDelete ? (
          <Button
            aria-label="Xoá API key"
            className="min-h-11 min-w-11 shrink-0 px-2"
            disabled={busy}
            onClick={() =>
              void attempt(onDelete, 'Không xoá được key. Thử lại.')
            }
            type="button"
            variant="destructive"
          >
            <Trash2 aria-hidden="true" className="size-4" />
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
      {failure !== null ? <p className={FAILURE}>{failure}</p> : null}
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
  status: CatalogStatus;
  error: AiFailureKind | null;
  note?: string;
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

  const listed = models.some((model) => model.id === modelId);
  const options =
    selectedModel !== null && !listed ? [...models, selectedModel] : models;
  const manualModel =
    status === 'ready' && modelId.trim().length > 0 && !listed;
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
        <span className={FIELD_LABEL}>Model</span>
        {view.showCatalog && status === 'ready' ? (
          <Button
            aria-label="Tải lại danh sách model"
            className="min-h-11 min-w-11 px-2"
            onClick={onRefresh}
            type="button"
            variant="ghost"
          >
            <RefreshCw aria-hidden="true" className="size-4" />
          </Button>
        ) : null}
      </div>

      {isManual ? (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1">
            <Input
              aria-label={manualInputLabel}
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              className={INPUT}
              onChange={(event) => setManualId(event.target.value)}
              placeholder="model-id"
              spellCheck={false}
              value={manualId}
            />
            <Button
              className={ACTION}
              disabled={!usable}
              onClick={() => onChoose(manualId.trim())}
              type="button"
            >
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
            if (typeof value === 'string') onChoose(value);
          }}
          value={modelId}
        >
          <SelectTrigger aria-label={ariaLabel} className={TRIGGER}>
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
                  <span className="text-[10px] font-bold text-muted-foreground">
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

      {!isManual && selectedModel !== null ? (
        <p className={NOTE}>
          {aiModelPrice(selectedModel)}
          {manualModel ? ' · ID thủ công' : ''}
        </p>
      ) : null}

      {view.showModelIdInput ? (
        <div className="flex items-center gap-1">
          <Input
            aria-label="Model ID thủ công"
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            className={INPUT}
            onChange={(event) => setManualId(event.target.value)}
            placeholder="model-id"
            spellCheck={false}
            value={manualId}
          />
          <Button
            className={ACTION}
            disabled={manualId.trim().length === 0}
            onClick={() => onChoose(manualId.trim())}
            type="button"
          >
            Dùng
          </Button>
          <Button
            className={ACTION}
            onClick={onRefresh}
            type="button"
            variant="outline"
          >
            <RefreshCw aria-hidden="true" className="size-4" />
            Thử lại
          </Button>
        </div>
      ) : null}

      {note === undefined ? null : <p className={NOTE}>{note}</p>}
    </div>
  );
}

export function EffortField({
  ariaLabel,
  efforts,
  value,
  hint,
  onChange,
}: {
  ariaLabel: string;
  efforts: readonly string[];
  value: string;
  hint: string | null;
  onChange: (effort: string) => void;
}) {
  return (
    <Field label="Mức suy nghĩ">
      <ToggleGroup
        aria-label={ariaLabel}
        className="comic-shadow-sm w-full rounded-lg border-2 border-foreground bg-card p-0.5"
        onValueChange={(values) => {
          const next = values[0];
          if (next !== undefined) onChange(next);
        }}
        value={value.length > 0 ? [value] : []}
      >
        {efforts.map((effort) => (
          <ToggleGroupItem
            className="min-h-11 flex-1 rounded-md px-1 text-sm font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
            key={effort}
            value={effort}
          >
            {effortLabel(effort)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {hint !== null ? (
        <p className="text-[10px] font-bold text-muted-foreground">{hint}</p>
      ) : null}
    </Field>
  );
}
