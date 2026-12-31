/**
 * Pure selection rules for AI settings: keep a saved model/effort when the
 * catalog still supports it, otherwise fall back to the provider default.
 * Manual model IDs stay selected but clear effort because their capabilities
 * are unknown.
 *
 * v1.33 moved the live Máy nghe settings out of the AI tab into the Luyện tập tab;
 * the engine switch view still resolves here, while the card copy lives with
 * the drill card in `lib/drill-card.ts`. Ticket #226 moved the Google TTS
 * controls the same way; #232 made their engine fixed Gemini (like the
 * Máy nghe Ưu tiên AI switch), so no provider capability gate remains.
 */

import {
  GEMINI_TTS_MODELS,
  pickDefaultEffort,
  pickDefaultModel,
  type AiModel,
} from '@/lib/ai';
import type { DeviceSpeechAvailability } from '@/lib/device-speech';
import {
  resolveLiveTranscriptEngine,
  type LiveTranscribeModelId,
  type LiveTranscriptEngine,
} from '@/lib/live-transcribe';
import {
  INITIAL_TINYASR_MODEL_SNAPSHOT,
  type TinyasrModelSnapshot,
} from '@/lib/tinyasr/core';
import {
  tinyasrSettingsView,
  type TinyasrSettingsView,
} from '@/lib/tinyasr/view';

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
      // Manual settings render their own Model ID field; this fallback input
      // belongs to a failed/empty catalog only.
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

export type SpeakingSettingsInput = {
  /** `Ưu tiên AI`: false = on-device (Chrome or TinyASR), true = Google Gemini. */
  preferAi: boolean;
  /** Optional TinyASR on-device engine switch; default false. */
  tinyasr?: boolean;
  /** TinyASR model download/cache status; default is the checking state. */
  tinyasrModel?: TinyasrModelSnapshot;
  /** Pack status probed by Settings itself; null until the probe settles. */
  availability: DeviceSpeechAvailability | null;
  /** True while a pack install is in flight. */
  installing: boolean;
  /** The constructor exposes the static `install()`. */
  installSupported: boolean;
  /** The last explicit install click reported a failure. */
  installFailed: boolean;
  /**
   * True inside the in-page iframe. Chrome exposes the pack to the extension's
   * top-level pages but reports it unavailable (and rejects `install()`) in
   * the cross-origin panel on YouTube, so the only honest action there is the
   * side-panel handoff.
   */
  inPageFrame?: boolean;
  geminiKeyConfigured: boolean;
  geminiKeyReadFailed: boolean;
};

export type SpeakingDeviceView = {
  status: DeviceSpeechAvailability | null;
  label: string;
  hint: string;
  /** Only a real download state offers the explicit install click. */
  showInstall: boolean;
  installDisabled: boolean;
  /** Short failure line from the last install click; button stays available. */
  installError: string | null;
  /** The iframe cannot install the pack; offer the side-panel handoff instead. */
  showSidePanelAction: boolean;
};

export type SpeakingGeminiView = {
  keyConfigured: boolean;
  keyReadFailed: boolean;
  hint: string;
  /** True when the AI tab's key field is the next step. */
  showKeyAction: boolean;
};

export type SpeakingSettingsView = {
  engine: LiveTranscriptEngine;
  /** One line explaining what turning the toggle on/off means. */
  preferAiHint: string;
  device: SpeakingDeviceView;
  gemini: SpeakingGeminiView;
  /** The live model only matters while Gemini is the engine. */
  showLiveModel: boolean;
  /** Optional TinyASR on-device engine card. */
  tinyasr: TinyasrSettingsView;
};

/**
 * The probe is async, so the tab starts with unknown pack state instead of
 * flashing the `unavailable` badge and an install button on a ready machine.
 */
const DEVICE_CHECKING_COPY = {
  label: 'Đang kiểm tra gói tiếng Anh…',
  hint: 'Đang hỏi Chrome trạng thái gói tiếng Anh trên máy.',
};

const DEVICE_STATUS_COPY: Record<
  DeviceSpeechAvailability,
  { label: string; hint: string }
> = {
  available: {
    label: 'Đã có gói tiếng Anh',
    hint: 'Máy nghe chạy ngay trên máy; âm thanh không rời máy và không cần key.',
  },
  downloadable: {
    label: 'Chưa tải gói tiếng Anh',
    hint: 'Tải gói một lần để nhận dạng trên máy; RiffEcho không tải ngầm.',
  },
  downloading: {
    label: 'Đang tải gói tiếng Anh…',
    hint: 'Chrome đang tải gói; thử lại sau ít phút.',
  },
  unavailable: {
    label: 'Chưa dùng được gói tiếng Anh',
    hint: 'Chrome báo gói chưa sẵn sàng; thử tải lại gói tiếng Anh.',
  },
  unsupported: {
    label: 'Chưa hỗ trợ trên máy',
    hint: 'Chrome này chưa hỗ trợ nhận dạng trên máy; bật Ưu tiên AI nếu đã có key Google Gemini.',
  },
};

/**
 * Resolve the Luyện tập tab: the engine switch, the on-device pack row and the
 * Gemini key/model row. The pack download is offered only from a click, and
 * never on an engine that cannot install it.
 */
export function speakingSettingsView(
  input: SpeakingSettingsInput,
): SpeakingSettingsView {
  const availability = input.availability;
  const checking = availability === null;
  const needsSidePanel =
    input.inPageFrame === true &&
    (availability === 'downloadable' || availability === 'unavailable');
  const status = needsSidePanel
    ? {
        label: 'Cần tải gói trong side panel Chrome',
        hint: 'Panel nhúng trên YouTube không tải được gói tiếng Anh. Mở side panel Chrome, vào Cài đặt → Luyện tập và bấm Tải gói tiếng Anh một lần.',
      }
    : checking
      ? DEVICE_CHECKING_COPY
      : input.installing && availability !== 'available'
        ? DEVICE_STATUS_COPY.downloading
        : DEVICE_STATUS_COPY[availability];
  const showInstall =
    !needsSidePanel &&
    input.installSupported &&
    !checking &&
    (availability === 'downloadable' || availability === 'unavailable');

  const gemini = input.geminiKeyReadFailed
    ? {
        keyConfigured: false,
        keyReadFailed: true,
        hint: 'Không đọc được key Google Gemini đã lưu; mở lại Cài đặt để thử lại.',
        showKeyAction: false,
      }
    : input.geminiKeyConfigured
      ? {
          keyConfigured: true,
          keyReadFailed: false,
          hint: 'Đã có key Google Gemini cho Máy nghe.',
          showKeyAction: false,
        }
      : {
          keyConfigured: false,
          keyReadFailed: false,
          hint: 'Chưa có key Google Gemini; chọn Google Gemini ở tab AI rồi thêm key để bật Ưu tiên AI.',
          showKeyAction: true,
        };

  return {
    engine: resolveLiveTranscriptEngine({
      preferAi: input.preferAi,
      tinyasr: input.tinyasr ?? false,
    }),
    preferAiHint:
      'Tắt: nhận dạng trên máy, âm thanh không rời máy (Chrome/OS hoặc TinyASR). Bật: gửi âm thanh tới Google Gemini khi ghi để chính xác hơn; cần key Google Gemini.',
    device: {
      status: input.availability,
      label: status.label,
      hint: status.hint,
      showInstall,
      installDisabled: input.installing || checking,
      installError:
        !needsSidePanel &&
        input.installFailed &&
        !checking &&
        input.availability !== 'available'
          ? 'Không tải được gói tiếng Anh; thử lại sau.'
          : null,
      showSidePanelAction: needsSidePanel,
    },
    gemini,
    showLiveModel: input.preferAi,
    tinyasr: tinyasrSettingsView({
      preferAi: input.preferAi,
      enabled: input.tinyasr ?? false,
      model: input.tinyasrModel ?? INITIAL_TINYASR_MODEL_SNAPSHOT,
    }),
  };
}

export type TtsModelOption = {
  value: string;
  label: string;
  hint: string;
};

/**
 * Settings copy for the two documented TTS models. The catalog entry carries
 * the default marker so the select never hardcodes the model list.
 */
export function ttsModelOptions(): TtsModelOption[] {
  return GEMINI_TTS_MODELS.map((model) => ({
    value: model.id,
    label: model.label,
    hint: model.hint,
  }));
}
