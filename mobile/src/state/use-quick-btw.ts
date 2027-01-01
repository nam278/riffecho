/**
 * Shared quick `/btw` chat wiring for screens without video context
 * (Home and the Trình duyệt dịch article header, owner 2027-01-02):
 * the key-presence probe, availability/locked-hint copy, the in-memory
 * quick chat and its voice input. Keeping one hook means the three
 * quick-chat entry points (button, `/btw` command, hint) cannot drift.
 */
import { useEffect, useState } from 'react';

import type { RiffStorage } from '@riff/lib/storage';

import {
  probeAiConfigured,
  type AiProbeResolution,
  type AiSettingsSnapshot,
} from '@/state/ai-config';
import { POPUP_BTW_SYSTEM_PROMPT } from '@/state/btw';
import { useBtwChat } from '@/state/use-btw-chat';
import { useBtwVoice } from '@/state/use-btw-voice';

export type QuickBtwSettings = AiSettingsSnapshot & {
  aiBtwEnabled: boolean;
};

/**
 * Key-presence probe for the `/btw` entry (no catalog fetch, no
 * network): null settings means the screen has not loaded Settings yet
 * and clears the previous probe.
 */
export function useBtwProbe(
  storage: RiffStorage,
  settings: AiSettingsSnapshot | null,
): { probe: AiProbeResolution | null; configured: boolean; providerLabel: string } {
  const [probe, setProbe] = useState<AiProbeResolution | null>(null);
  const provider = settings?.aiProvider ?? null;
  const model = settings?.aiModel ?? null;
  const effort = settings?.aiEffort ?? null;
  const manualBaseUrl = settings?.aiManualBaseUrl ?? null;
  useEffect(() => {
    if (
      provider === null ||
      model === null ||
      effort === null ||
      manualBaseUrl === null
    ) {
      setProbe(null);
      return;
    }
    let cancelled = false;
    void probeAiConfigured({
      storage,
      settings: {
        aiProvider: provider,
        aiModel: model,
        aiEffort: effort,
        aiManualBaseUrl: manualBaseUrl,
      },
    }).then((resolution) => {
      if (!cancelled) setProbe(resolution);
    });
    return () => {
      cancelled = true;
    };
  }, [effort, manualBaseUrl, model, provider, storage]);
  return {
    probe,
    configured: probe?.configured ?? false,
    providerLabel: probe?.providerLabel ?? 'AI',
  };
}

/** Locked-hint copy shared by Home, Player and the article header. */
export function btwLockedHintText(
  enabled: boolean,
  providerLabel: string,
): string {
  return !enabled
    ? 'Chưa bật /btw. Vào Cài đặt → AI và bật “Bật /btw hỏi AI”, rồi cấu hình key/model.'
    : `Chưa cấu hình ${providerLabel}. Thêm API key (hoặc Base URL + Model ID) trong Cài đặt → AI.`;
}

/**
 * Quick `/btw` chat with no video or article context: fixed popup
 * prompt, in-memory history only, voice input bound to the sheet.
 */
export function useQuickBtwChat({
  storage,
  settings,
  open,
}: {
  storage: RiffStorage;
  settings: QuickBtwSettings | null;
  open: boolean;
}) {
  const { probe, configured, providerLabel } = useBtwProbe(storage, settings);
  const aiSettings: AiSettingsSnapshot = {
    aiProvider: settings?.aiProvider ?? 'gemini',
    aiModel: settings?.aiModel ?? '',
    aiEffort: settings?.aiEffort ?? '',
    aiManualBaseUrl: settings?.aiManualBaseUrl ?? '',
  };
  const chat = useBtwChat({
    videoId: '',
    storage,
    aiSettings,
    title: null,
    channel: null,
    activeSegment: null,
    segments: null,
    systemPrompt: POPUP_BTW_SYSTEM_PROMPT,
  });
  const voice = useBtwVoice(storage, {
    open,
    draft: chat.conversation.draft,
    onDraftChange: chat.setDraft,
    disabled: chat.conversation.status === 'loading',
  });
  const enabled = settings?.aiBtwEnabled ?? false;
  const available = settings !== null && enabled && configured;
  return {
    probe: probe,
    chat,
    voice,
    providerLabel,
    available,
    lockedHint: btwLockedHintText(enabled, providerLabel),
  };
}
