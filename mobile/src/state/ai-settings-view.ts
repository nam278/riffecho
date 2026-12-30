/**
 * Pure selection rules + copy for Settings → AI (ticket #182),
 * ported from the extension's `features/ai/settings-view.ts` and the
 * copy helpers in `features/ai/copy.ts`: keep a saved model/effort
 * when the catalog still supports it, otherwise fall back to the
 * provider default. Mobile delta: manual-endpoint errors have no
 * browser-permission case (mobile calls the endpoint directly). The
 * Gemini TTS section lives in the Luyện tập tab (#183/#226).
 * No React, no storage — unit-tested directly.
 */
import {
  pickDefaultEffort,
  pickDefaultModel,
  type AiModel,
  type AiUsageMeter,
  type ManualEndpointError,
} from '@riff/lib/ai';

export type AiSelection = {
  modelId: string;
  effort: string;
};

/** Keep a supported effort; otherwise use the model's preferred level. */
export function pickEffortFor(
  model: AiModel | null,
  currentEffort: string,
): string {
  if (model === null || model.efforts.length === 0) {
    return '';
  }
  if (model.efforts.includes(currentEffort)) {
    return currentEffort;
  }
  return pickDefaultEffort(model);
}

export function resolveAiSelection(input: {
  models: readonly AiModel[];
  modelId: string;
  effort: string;
  /** Provider catalog default when no model is saved. */
  defaultModelId?: string;
}): AiSelection {
  const modelId = input.modelId.trim();
  const fallback = pickDefaultModel(input.models, input.defaultModelId);
  if (modelId.length === 0) {
    return {
      modelId: fallback?.id ?? '',
      effort: pickEffortFor(fallback, input.effort),
    };
  }

  const model =
    input.models.find((candidate) => candidate.id === modelId) ?? null;
  // A non-empty catalog is authoritative. A saved id it does not list is
  // stale (for example a model from the previous provider); only an empty
  // catalog keeps a hand-typed model id.
  if (model === null && input.models.length > 0) {
    return {
      modelId: fallback?.id ?? '',
      effort: pickEffortFor(fallback, input.effort),
    };
  }
  return { modelId, effort: pickEffortFor(model, input.effort) };
}

export type AiSettingsView = {
  /** Catalog select, refresh, prices and catalog errors. */
  showCatalog: boolean;
  /** Free-text model ID when the catalog is empty or failed (non-manual). */
  showModelIdInput: boolean;
  /** Provider usage/quota card; only providers with a usage endpoint show it. */
  showUsage: boolean;
  /** Reasoning-effort controls; manual providers never advertise efforts. */
  showEffort: boolean;
};

export function aiSettingsView(input: {
  isManual: boolean;
  /** Only providers with a usage endpoint show the quota/usage card. */
  hasUsage: boolean;
  modelsStatus: 'idle' | 'loading' | 'ready' | 'error';
  modelCount: number;
  effortCount: number;
}): AiSettingsView {
  if (input.isManual) {
    return {
      showCatalog: false,
      // Manual settings render their own Model ID field; this fallback
      // input belongs to a failed/empty catalog only.
      showModelIdInput: false,
      showUsage: false,
      showEffort: false,
    };
  }
  return {
    showCatalog: true,
    showModelIdInput:
      input.modelsStatus === 'error' ||
      (input.modelsStatus === 'ready' && input.modelCount === 0),
    showUsage: input.hasUsage,
    showEffort: input.effortCount > 0,
  };
}

export function effortLabel(effort: string): string {
  switch (effort) {
    case 'none':
      return 'Tắt';
    case 'minimal':
      return 'Tối thiểu';
    case 'low':
      return 'Thấp';
    case 'medium':
      return 'Vừa';
    case 'high':
      return 'Cao';
    case 'max':
      return 'Tối đa';
    default:
      return effort;
  }
}

/** USD per 1M tokens, matching the provider catalog. */
export function aiModelPrice(model: AiModel): string {
  const parts: string[] = [];
  if (model.inputPrice !== null) {
    parts.push(`vào $${model.inputPrice}`);
  }
  if (model.outputPrice !== null) {
    parts.push(`ra $${model.outputPrice}`);
  }
  if (parts.length === 0) {
    return 'Chưa rõ giá';
  }
  return `${parts.join(' · ')} / 1M token`;
}

export function usageMeterLabel(
  meter: 'rolling' | 'weekly' | 'monthly',
): string {
  switch (meter) {
    case 'rolling':
      return '5 giờ';
    case 'weekly':
      return 'Tuần';
    case 'monthly':
      return 'Tháng';
  }
}

/** Relative reset time; invalid timestamps are simply omitted. */
export function usageResetCopy(
  resetsAt: string | null,
  now: number = Date.now(),
): string | null {
  if (resetsAt === null) {
    return null;
  }
  const resetAt = Date.parse(resetsAt);
  if (!Number.isFinite(resetAt)) {
    return null;
  }
  const remainingMs = resetAt - now;
  if (remainingMs <= 0) {
    return 'Sắp đặt lại';
  }
  const minutes = Math.ceil(remainingMs / 60_000);
  if (minutes < 60) {
    return `Đặt lại sau ${minutes} phút`;
  }
  const hours = Math.ceil(minutes / 60);
  if (hours < 24) {
    return `Đặt lại sau ${hours} giờ`;
  }
  const days = Math.ceil(hours / 24);
  return `Đặt lại sau ${days} ngày`;
}

export function usageMeterCopy(meter: AiUsageMeter): string {
  const reset = usageResetCopy(meter.resetsAt);
  const used = `${meter.percent}%`;
  return reset === null ? used : `${used} · ${reset}`;
}

/** Actionable copy for a rejected manual endpoint. */
export function manualEndpointErrorCopy(
  error: ManualEndpointError | 'failed' | null,
): string | null {
  switch (error) {
    case 'empty':
      return 'Nhập Base URL của endpoint OpenAI-compatible.';
    case 'invalid':
      return 'URL không hợp lệ. Ví dụ: https://api.example.com/v1';
    case 'insecure':
      return 'Dùng HTTPS; HTTP chỉ được với localhost hoặc 127.0.0.1.';
    case 'credentials':
      return 'Bỏ username/password khỏi URL; dùng ô API key bên dưới.';
    case 'query':
      return 'Bỏ query string/hash khỏi Base URL.';
    case 'failed':
      return 'Không lưu được endpoint. Thử lại.';
    default:
      return null;
  }
}
