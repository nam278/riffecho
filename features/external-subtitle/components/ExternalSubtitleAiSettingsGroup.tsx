/**
 * Popover settings → Dịch AI group (#288).
 *
 * External-subtitle translation has its own provider/model/effort, independent
 * of the AI tab's translation model and Mẫu câu. Content scripts cannot read
 * storage or keys: choices save through background messages and the slice
 * broadcast carries the resolved provider/key presence. Static catalogs render
 * without network; dynamic provider catalogs load lazily only when this
 * settings view is opened (or the provider changes) through a background
 * message. Menus portal into the shadow-root container passed by the surface.
 */

import { useEffect, useId, useMemo, useRef, useState } from 'react';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  type SelectPortalContainer,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { effortLabel } from '@/features/ai/copy';
import {
  AI_PROVIDERS,
  MANUAL_AI_PROVIDER,
  getAiProvider,
  resolveAiExternalSubtitleProvider,
  resolveAiExternalSubtitleSelection,
  staticAiModel,
  externalSubtitleEffortChoices,
  type AiExternalSubtitleSettings,
  type AiModel,
} from '@/lib/ai';
import {
  isExternalSubtitleAiCatalogResponse,
  isExternalSubtitleUpdateResponse,
  type ExternalSubtitleAiCatalogRequest,
  type ExternalSubtitleAiSettings,
  type SetExternalSubtitleAiRequest,
} from '@/lib/external-subtitle-settings';
import { cn } from '@/lib/utils';

const FOLLOW = 'follow';
const LABEL =
  'text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase';
const NOTE = 'text-[10px] leading-snug font-bold text-muted-foreground';
const FAILURE = 'text-[10px] leading-snug font-bold text-destructive';

type CatalogState = {
  status: 'loading' | 'ready' | 'error';
  models: AiModel[];
  error: string | null;
};

export function ExternalSubtitleAiSettingsGroup({
  ai,
  portalContainer,
  onSelectOpenChange,
}: {
  ai: ExternalSubtitleAiSettings;
  portalContainer?: SelectPortalContainer;
  onSelectOpenChange?: (open: boolean) => void;
}) {
  const [pending, setPending] = useState<{
    provider: string;
    model: string;
    effort: string;
  } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [manualDraft, setManualDraft] = useState(ai.modelChoice);
  const [catalogs, setCatalogs] = useState<Record<string, CatalogState>>({});
  const [catalogRetry, setCatalogRetry] = useState(0);
  const catalogsRef = useRef(catalogs);
  catalogsRef.current = catalogs;
  const manualInputId = useId();

  // Broadcasts are authoritative once they land; clear the optimistic choice.
  useEffect(() => {
    setPending(null);
    setManualDraft(ai.modelChoice);
  }, [ai.providerChoice, ai.modelChoice, ai.effortChoice]);

  const effective = pending ?? {
    provider: ai.providerChoice,
    model: ai.modelChoice,
    effort: ai.effortChoice,
  };
  const settingsInput: AiExternalSubtitleSettings = useMemo(
    () => ({
      aiProvider: ai.aiProvider,
      aiModel: ai.aiModel,
      aiManualBaseUrl: ai.aiManualBaseUrl,
      aiExternalSubtitleProvider: effective.provider,
      aiExternalSubtitleModel: effective.model,
      aiExternalSubtitleEffort: effective.effort,
    }),
    [
      ai.aiManualBaseUrl,
      ai.aiModel,
      ai.aiProvider,
      effective.effort,
      effective.model,
      effective.provider,
    ],
  );
  const provider = useMemo(
    () => resolveAiExternalSubtitleProvider(settingsInput),
    [settingsInput],
  );
  const isManual = provider.id === MANUAL_AI_PROVIDER.id;
  const staticModels = useMemo(
    () =>
      provider.staticModels === undefined
        ? null
        : provider.staticModels.map((model) => staticAiModel(provider, model)),
    [provider],
  );
  const pendingProviderChange =
    pending !== null && pending.provider !== ai.providerChoice;

  // Load a dynamic catalog lazily for this provider (static/manual need none).
  useEffect(() => {
    if (isManual || staticModels !== null) {
      return;
    }
    const current = catalogsRef.current[provider.id];
    if (current !== undefined && current.status !== 'error') {
      return;
    }
    let cancelled = false;
    setCatalogs((previous) => ({
      ...previous,
      [provider.id]: { status: 'loading', models: [], error: null },
    }));
    const request: ExternalSubtitleAiCatalogRequest = {
      type: 'EXTERNAL_SUBTITLE_AI_CATALOG',
      provider: provider.id,
    };
    void chrome.runtime
      .sendMessage(request)
      .then((response: unknown) => {
        if (cancelled) return;
        if (isExternalSubtitleAiCatalogResponse(response) && response.ok) {
          setCatalogs((previous) => ({
            ...previous,
            [provider.id]: { status: 'ready', models: response.models, error: null },
          }));
          return;
        }
        setCatalogs((previous) => ({
          ...previous,
          [provider.id]: {
            status: 'error',
            models: [],
            error:
              isExternalSubtitleAiCatalogResponse(response) && !response.ok
                ? response.error
                : 'unavailable',
          },
        }));
      })
      .catch(() => {
        if (!cancelled) {
          setCatalogs((previous) => ({
            ...previous,
            [provider.id]: {
              status: 'error',
              models: [],
              error: 'unavailable',
            },
          }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [catalogRetry, isManual, provider.id, staticModels]);

  const catalog = isManual
    ? null
    : staticModels !== null
      ? ({ status: 'ready', models: staticModels, error: null } as const)
      : (catalogs[provider.id] ?? {
          status: 'loading',
          models: [],
          error: null,
        });
  const models = catalog?.models ?? [];
  const selection = resolveAiExternalSubtitleSelection(settingsInput, models);
  const modelOptions = selection?.model
    ? models.some((model) => model.id === selection.model.id)
      ? models
      : [...models, selection.model]
    : models;
  const effortChoices = isManual
    ? []
    : externalSubtitleEffortChoices(selection?.model ?? null);

  const showManualOption =
    ai.manualConfigured ||
    ai.providerChoice === MANUAL_AI_PROVIDER.id ||
    provider.id === MANUAL_AI_PROVIDER.id;
  const providerItems = [
    { value: FOLLOW, label: 'Theo tab AI' },
    ...AI_PROVIDERS.filter((item) => item.id !== MANUAL_AI_PROVIDER.id).map(
      (item) => ({ value: item.id, label: item.label }),
    ),
    ...(showManualOption
      ? [{ value: MANUAL_AI_PROVIDER.id, label: 'Tự cấu hình' }]
      : []),
  ];
  const selectedProviderValue =
    getAiProvider(effective.provider) !== null ? effective.provider : FOLLOW;

  const saveConfig = async (next: {
    provider: string;
    model: string;
    effort: string;
  }) => {
    if (busy) return;
    setPending(next);
    setFailure(null);
    setBusy(true);
    try {
      const request: SetExternalSubtitleAiRequest = {
        type: 'SET_EXTERNAL_SUBTITLE_AI',
        provider: next.provider,
        model: next.model,
        effort: next.effort,
      };
      const response: unknown = await chrome.runtime.sendMessage(request);
      if (!(isExternalSubtitleUpdateResponse(response) && response.ok)) {
        throw new Error('update-failed');
      }
    } catch {
      setPending(null);
      setFailure('Không lưu được cài đặt. Thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const needsManualModel =
    isManual && manualExternalModelEmpty(settingsInput);
  const missingKey =
    !isManual &&
    provider.requiresKey &&
    !ai.keyConfigured &&
    !pendingProviderChange;
  const statusHint = isManual
    ? !ai.manualConfigured
      ? 'Chưa có endpoint. Đặt Base URL ở Cài đặt → AI.'
      : needsManualModel
        ? 'Nhập Model ID để dùng.'
        : 'Dùng endpoint tự cấu hình.'
    : pendingProviderChange
      ? 'Đang kiểm tra key…'
      : missingKey
        ? `Chưa có key ${provider.label}. Thêm key ở Cài đặt → AI.`
        : `Dùng key ${provider.label}.`;
  const statusIsWarning =
    missingKey || (isManual && (!ai.manualConfigured || needsManualModel));
  const sharingManualModel =
    isManual && ai.aiProvider === MANUAL_AI_PROVIDER.id;

  return (
    <section
      aria-label="Dịch AI cho phụ đề ngoài"
      className="flex flex-col gap-1.5 rounded-md border-2 border-foreground/15 bg-muted/40 px-2 py-1.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className={LABEL}>Dịch AI</span>
        <span className="min-w-0 truncate text-[10px] font-bold text-muted-foreground">
          {provider.label}
        </span>
      </div>
      <p className={NOTE}>Cấu hình riêng cho phụ đề ngoài.</p>

      <div className="flex flex-col gap-1">
        <Label className={LABEL}>Provider</Label>
        <Select
          items={providerItems}
          onOpenChange={(open) => onSelectOpenChange?.(open)}
          onValueChange={(next) => {
            if (typeof next !== 'string' || busy) return;
            void saveConfig({
              provider: next === FOLLOW ? '' : next,
              model: '',
              effort: '',
            });
          }}
          value={selectedProviderValue}
        >
          <SelectTrigger
            aria-label="Provider Dịch AI cho phụ đề ngoài"
            className="h-7 w-full border-2 border-foreground text-[11px] font-bold"
            size="sm"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent
            className="pointer-events-auto"
            portalContainer={portalContainer}
          >
            {providerItems.map((item) => (
              <SelectItem
                className="text-[11px] font-bold"
                key={item.value}
                value={item.value}
              >
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {selectedProviderValue === FOLLOW ? (
          <p className={NOTE}>Đang dùng {provider.label}.</p>
        ) : null}
      </div>

      {isManual ? (
        <div className="flex flex-col gap-1">
          <Label className={LABEL} htmlFor={manualInputId}>
            Model ID
          </Label>
          <div className="flex items-center gap-1">
            <Input
              aria-label="Model ID Dịch AI cho phụ đề ngoài"
              autoComplete="off"
              className="h-7 min-w-0 flex-1 border-2 border-foreground text-[11px] font-bold"
              id={manualInputId}
              onChange={(event) => setManualDraft(event.target.value)}
              placeholder="model-id"
              spellCheck={false}
              value={manualDraft}
            />
            <Button
              aria-label="Dùng Model ID cho Dịch AI"
              disabled={
                busy ||
                manualDraft.trim() === effective.model.trim() ||
                (manualDraft.trim().length === 0 &&
                  !(sharingManualModel && ai.aiModel.trim().length > 0))
              }
              onClick={() =>
                void saveConfig({
                  provider: effective.provider,
                  model: manualDraft.trim(),
                  effort: '',
                })
              }
              size="xs"
              type="button"
            >
              Dùng
            </Button>
          </div>
          <p className={NOTE}>
            {sharingManualModel
              ? 'Để trống dùng Model ID của tab AI.'
              : 'Nhập đúng Model ID endpoint nhận.'}
          </p>
        </div>
      ) : catalog?.status === 'loading' ? (
        <p className={NOTE} role="status">
          Đang tải danh sách model…
        </p>
      ) : catalog?.status === 'error' ? (
        <div className="flex items-center gap-1.5">
          <p className={FAILURE} role="alert">
            Không tải được danh sách model.
          </p>
          <Button
            aria-label="Tải lại danh sách model Dịch AI"
            onClick={() => {
              setCatalogs((previous) => {
                const next = { ...previous };
                delete next[provider.id];
                return next;
              });
              setCatalogRetry((value) => value + 1);
            }}
            size="xs"
            type="button"
            variant="outline"
          >
            Thử lại
          </Button>
        </div>
      ) : catalog !== null && catalog.models.length === 0 ? (
        <p className={NOTE}>Catalog không có model chat.</p>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <Label className={LABEL}>Model</Label>
            <Select
              items={modelOptions.map((model) => ({
                value: model.id,
                label: model.name,
              }))}
              onOpenChange={(open) => onSelectOpenChange?.(open)}
              onValueChange={(next) => {
                if (typeof next !== 'string' || busy) return;
                void saveConfig({
                  provider: effective.provider,
                  model: next,
                  effort: '',
                });
              }}
              value={selection?.model.id ?? ''}
            >
              <SelectTrigger
                aria-label="Model Dịch AI cho phụ đề ngoài"
                className="h-7 w-full border-2 border-foreground text-[11px] font-bold"
                size="sm"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent
                className="pointer-events-auto"
                portalContainer={portalContainer}
              >
                {modelOptions.map((model) => (
                  <SelectItem
                    className="text-[11px] font-bold"
                    key={model.id}
                    value={model.id}
                  >
                    {model.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {effortChoices.length > 0 ? (
            <div className="flex flex-col gap-1">
              <Label className={LABEL}>Mức suy nghĩ</Label>
              <Select
                items={effortChoices.map((effort) => ({
                  value: effort,
                  label: effortLabel(effort),
                }))}
                onOpenChange={(open) => onSelectOpenChange?.(open)}
                onValueChange={(next) => {
                  if (typeof next !== 'string' || busy) return;
                  void saveConfig({
                    provider: effective.provider,
                    model: effective.model,
                    effort: next,
                  });
                }}
                value={selection?.effort ?? ''}
              >
                <SelectTrigger
                  aria-label="Mức suy nghĩ Dịch AI cho phụ đề ngoài"
                  className="h-7 w-full border-2 border-foreground text-[11px] font-bold"
                  size="sm"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent
                  className="pointer-events-auto"
                  portalContainer={portalContainer}
                >
                  {effortChoices.map((effort) => (
                    <SelectItem
                      className="text-[11px] font-bold"
                      key={effort}
                      value={effort}
                    >
                      {effortLabel(effort)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </>
      )}

      <p
        className={cn(
          'text-[10px] leading-snug font-bold',
          statusIsWarning ? 'text-destructive' : 'text-muted-foreground',
        )}
        role={statusIsWarning ? 'status' : undefined}
      >
        {statusHint}
      </p>
      {failure !== null ? (
        <p className={FAILURE} role="alert">
          {failure}
        </p>
      ) : null}
    </section>
  );
}

function manualExternalModelEmpty(settings: AiExternalSubtitleSettings): boolean {
  return (
    settings.aiExternalSubtitleModel.trim().length === 0 &&
    !(
      settings.aiProvider === MANUAL_AI_PROVIDER.id &&
      settings.aiModel.trim().length > 0
    )
  );
}
