import { Download, KeyRound, PanelRight } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PreferenceToggle } from '@/components/PreferenceToggle';
import { SettingsGroup } from '@/components/SettingsGroup';
import { TinyasrSettingsCard } from '@/components/TinyasrSettingsCard';
import { speakingSettingsView } from '@/features/ai/settings-view';
import { LIVE_TRANSCRIBE_MODELS } from '@/lib/live-transcribe';

import type { SpeakingSettings } from '../settings-types';
import { LessonSettingsSection } from './LessonSettingsSection';
import { TtsSettingsSection } from './TtsSettingsSection';

const LIVE_MODEL_ITEMS = LIVE_TRANSCRIBE_MODELS.map((model) => ({
  value: model.id,
  label: model.label,
}));

export type SpeakingSettingsSectionProps = {
  speaking: SpeakingSettings;
  /** Switch the shared Settings surface to the AI tab for the key field. */
  onOpenAiTab: () => void;
  revealLesson?: boolean;
};

/**
 * Settings → Luyện tập (v1.33): the only place Máy nghe is configured. The engine
 * is `Ưu tiên AI` (device by default, Gemini opt-in); the English pack is
 * probed here, so it works while Gemini is selected too.
 */
export function SpeakingSettingsSection({
  speaking,
  onOpenAiTab,
  revealLesson,
}: SpeakingSettingsSectionProps) {
  const view = speakingSettingsView({
    preferAi: speaking.preferAi,
    tinyasr: speaking.tinyasr,
    tinyasrModel: speaking.tinyasrModel,
    availability: speaking.availability,
    installing: speaking.installing,
    installSupported: speaking.installSupported,
    installFailed: speaking.installFailed,
    inPageFrame: speaking.inPageFrame,
    geminiKeyConfigured: speaking.geminiKeyConfigured,
    geminiKeyReadFailed: speaking.geminiKeyReadFailed,
  });

  return (
    <div className="flex flex-col gap-4">
      <SettingsGroup title="Máy nghe">
        <PreferenceToggle
          checked={speaking.preferAi}
          hint={view.preferAiHint}
          label="Ưu tiên AI"
          onChange={speaking.setPreferAi}
        />

        <div className="flex flex-col gap-1.5 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <p className="text-[11px] font-black tracking-[0.08em] uppercase">
              Máy nghe trên máy
            </p>
            <Badge
              className="border-2 border-foreground bg-secondary text-[11px] font-black text-secondary-foreground"
              variant="secondary"
            >
              {view.device.label}
            </Badge>
          </div>
          <p className="text-[11px] leading-snug font-bold text-muted-foreground">
            {view.device.hint}
          </p>
          {view.device.installError !== null ? (
            <p
              className="text-[11px] leading-snug font-bold text-destructive"
              role="alert"
            >
              {view.device.installError}
            </p>
          ) : null}
          {view.device.showInstall ? (
            <Button
              className="h-8 w-full text-[11px] font-black tracking-[0.08em] uppercase"
              disabled={view.device.installDisabled}
              onClick={speaking.install}
              type="button"
              variant="outline"
            >
              <Download aria-hidden="true" />
              {speaking.installing ? 'Đang tải gói…' : 'Tải gói tiếng Anh'}
            </Button>
          ) : null}
          {view.device.showSidePanelAction && speaking.onOpenSidePanel ? (
            <Button
              className="h-8 w-full text-[11px] font-black tracking-[0.08em] uppercase"
              onClick={speaking.onOpenSidePanel}
              type="button"
              variant="outline"
            >
              <PanelRight aria-hidden="true" />
              Mở side panel Chrome
            </Button>
          ) : null}
        </div>

        <TinyasrSettingsCard
          checked={speaking.tinyasr}
          onChange={speaking.setTinyasr}
          onDownload={speaking.downloadTinyasr}
          onRemove={speaking.removeTinyasr}
          view={view.tinyasr}
        />

        <div className="flex flex-col gap-1.5 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <p className="text-[11px] font-black tracking-[0.08em] uppercase">
              Google Gemini
            </p>
            <Badge
              className="border-2 border-foreground bg-secondary text-[11px] font-black text-secondary-foreground"
              variant="secondary"
            >
              {view.gemini.keyConfigured ? 'Đã lưu key' : 'Chưa có key'}
            </Badge>
          </div>
          <p className="text-[11px] leading-snug font-bold text-muted-foreground">
            {view.gemini.hint}
          </p>
          {view.gemini.showKeyAction ? (
            <Button
              className="h-8 w-full text-[11px] font-black tracking-[0.08em] uppercase"
              onClick={onOpenAiTab}
              type="button"
              variant="outline"
            >
              <KeyRound aria-hidden="true" />
              Thêm key trong tab AI
            </Button>
          ) : null}

          {view.showLiveModel ? (
            <div className="flex flex-col gap-1">
              <Label
                className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase"
                htmlFor="settings-live-model"
              >
                Model nghe trực tiếp
              </Label>
              <Select
                items={LIVE_MODEL_ITEMS}
                onValueChange={(value) => {
                  if (typeof value === 'string') {
                    speaking.chooseLiveModel(value);
                  }
                }}
                value={speaking.liveModelId}
              >
                <SelectTrigger
                  aria-label="Model nghe trực tiếp"
                  className="w-full border-2 border-foreground font-bold"
                  id="settings-live-model"
                  size="sm"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LIVE_TRANSCRIBE_MODELS.map((model) => (
                    <SelectItem key={model.id} value={model.id}>
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate">{model.label}</span>
                        <span className="text-[11px] font-bold text-muted-foreground">
                          {model.hint}
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </div>

        <p className="rounded-md border-2 border-foreground/30 bg-muted/60 px-2 py-1.5 text-[11px] leading-snug font-bold text-muted-foreground">
          Máy nghe không lưu âm thanh hay bản chép. Chế độ trên máy (Chrome/OS
          hoặc TinyASR) không gửi audio ra ngoài; bật Ưu tiên AI thì audio được
          gửi tới Google Gemini trong lúc ghi và cần key Google Gemini.
        </p>
      </SettingsGroup>

      <SettingsGroup title="Phát âm">
        <TtsSettingsSection />
      </SettingsGroup>

      <SettingsGroup title="Mẫu câu">
        <LessonSettingsSection revealed={revealLesson} />
      </SettingsGroup>
    </div>
  );
}
