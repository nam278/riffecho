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
import { ttsModelOptions } from '@/features/ai/settings-view';
import { GEMINI_TTS_MODEL_ID, GEMINI_TTS_VOICES } from '@/lib/ai';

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
 * Settings → Nói: lookup pronunciation through Google Gemini TTS
 * (ticket #226; moved here from the AI tab as a pure UI relocation).
 * The controls render only for a TTS-capable provider; every other
 * provider keeps the on-device voice and says so.
 */
export function TtsSettingsSection() {
  const tts = useTtsSettings();

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
        Âm thanh
      </p>

      {tts.supportsTts ? (
        <div className="flex flex-col gap-2 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
          <PreferenceToggle
            checked={tts.ttsEnabled}
            hint="Dùng cho nút loa trong thẻ tra từ, không đổi bản dịch."
            label="Phát âm bằng Google Gemini"
            onChange={tts.setTtsEnabled}
          />
          <div className="flex flex-col gap-1">
            <Label
              className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase"
              htmlFor="ai-tts-model"
            >
              Model phát âm
            </Label>
            <Select
              disabled={!tts.ttsEnabled}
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
                      <span className="text-[10px] font-bold text-muted-foreground">
                        {model.hint}
                      </span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[10px] leading-snug font-bold text-muted-foreground">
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
              disabled={!tts.ttsEnabled}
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
          <p className="text-[10px] leading-snug font-bold text-muted-foreground">
            Khi bật và bấm loa trong thẻ tra từ, chỉ văn bản đang tra được gửi
            tới Google Gemini để tạo âm thanh; âm thanh không được lưu. Tắt,
            thiếu key hoặc lỗi thì thẻ dùng giọng trên máy và hiện gợi ý ngắn.
            Cần key Google ở trên.
          </p>
        </div>
      ) : (
        <p className="rounded-md border-2 border-foreground/30 bg-muted/60 px-2 py-1.5 text-[10px] leading-snug font-bold text-muted-foreground">
          Provider này không có Google TTS; nút loa trong thẻ tra từ vẫn phát
          âm bằng giọng trên máy.
        </p>
      )}
    </div>
  );
}
