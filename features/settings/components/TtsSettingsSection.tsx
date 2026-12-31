import { KittenTtsSettingsCard } from '@/components/KittenTtsSettingsCard';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PreferenceToggle } from '@/components/PreferenceToggle';
import { useTtsSettings } from '@/features/ai/hooks/useTtsSettings';
import { useKittenTtsModel } from '@/features/kitten-tts/useKittenTtsModel';
import { ttsModelOptions } from '@/features/ai/settings-view';
import { GEMINI_TTS_MODEL_ID, GEMINI_TTS_VOICES } from '@/lib/ai';
import { kittenTtsSettingsView } from '@/lib/kitten-tts/view';

const TTS_VOICE_ITEMS = GEMINI_TTS_VOICES.map((voice) => ({
  value: voice,
  label: voice,
}));

const TTS_MODEL_OPTIONS = ttsModelOptions();

const TTS_MODEL_ITEMS = TTS_MODEL_OPTIONS.map((model) => ({
  value: model.value,
  label: model.label,
}));

/**
 * Settings → Luyện tập: lookup pronunciation through Google Gemini TTS
 * (ticket #226; #232). Mirrors the Máy nghe arrangement above it: an
 * `Ưu tiên AI` toggle, with the model/voice selects shown only while it
 * is on. The engine is fixed Gemini and never depends on the provider
 * selected in the AI tab; off, a missing key or any failure keeps the
 * on-device voice.
 */
export function TtsSettingsSection() {
  const tts = useTtsSettings();
  const kittenModel = useKittenTtsModel();
  const kittenView = kittenTtsSettingsView(kittenModel);

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
        Phát âm
      </p>

      <PreferenceToggle
        checked={tts.ttsEnabled}
        hint="Dùng cho nút loa trong thẻ tra từ, không đổi bản dịch."
        label="Ưu tiên AI"
        onChange={tts.setTtsEnabled}
      />

      {tts.ttsEnabled ? (
        <div className="flex flex-col gap-2 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
          <div className="flex flex-col gap-1">
            <Label
              className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase"
              htmlFor="ai-tts-model"
            >
              Model phát âm
            </Label>
            <Select
              items={TTS_MODEL_ITEMS}
              onValueChange={(value) => {
                if (typeof value === 'string') {
                  tts.chooseTtsModel(value);
                }
              }}
              value={tts.ttsModel}
            >
              <SelectTrigger
                aria-label="Model phát âm Google Gemini"
                className="w-full border-2 border-foreground font-bold"
                id="ai-tts-model"
                size="sm"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TTS_MODEL_OPTIONS.map((model) => (
                  <SelectItem key={model.value} value={model.value}>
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
            <p className="text-[11px] leading-snug font-bold text-muted-foreground">
              Mặc định: {GEMINI_TTS_MODEL_ID} · nhanh, rẻ. Chọn Flash TTS khi
              cần chất lượng cao hơn.
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <Label
              className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase"
              htmlFor="ai-tts-voice"
            >
              Giọng đọc
            </Label>
            <Select
              items={TTS_VOICE_ITEMS}
              onValueChange={(value) => {
                if (typeof value === 'string') {
                  tts.chooseTtsVoice(value);
                }
              }}
              value={tts.ttsVoice}
            >
              <SelectTrigger
                aria-label="Giọng đọc Google Gemini"
                className="w-full border-2 border-foreground font-bold"
                id="ai-tts-voice"
                size="sm"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GEMINI_TTS_VOICES.map((voice) => (
                  <SelectItem key={voice} value={voice}>
                    {voice}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p className="text-[11px] leading-snug font-bold text-muted-foreground">
            Khi bật và bấm loa trong thẻ tra từ, chỉ văn bản đang tra được gửi
            tới Google Gemini để tạo âm thanh; âm thanh không được lưu. Tắt,
            thiếu key hoặc lỗi thì thẻ dùng giọng trên máy và hiện gợi ý ngắn.
            Cần key Google ở trên.
          </p>
        </div>
      ) : null}

      <KittenTtsSettingsCard
        onDownload={kittenModel.download}
        onRemove={kittenModel.remove}
        onVoiceChange={tts.chooseKittenVoice}
        view={kittenView}
        voice={tts.kittenVoice}
      />
    </div>
  );
}
