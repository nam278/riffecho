import { BookOpenText, ChevronRight } from 'lucide-react';

import { PreferenceToggle } from '@/components/PreferenceToggle';
import { SettingsGroup } from '@/components/SettingsGroup';
import { Button } from '@/components/ui/button';
import { Toggle } from '@/components/ui/toggle';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TranslationBar } from '@/components/TranslationBar';
import {
  AiDataSection,
  AiSettingsSection,
} from '@/features/ai/components/AiSettingsSection';
import { BtwPromptField } from '@/features/ai/components/BtwPromptField';
import {
  DICTATION_GAME_SETTINGS_HINT,
  DICTATION_GAME_SETTINGS_LABEL,
} from '@/features/dictation-game/copy';
import { PageSubtitleSettings } from '@/features/page-subtitle/components/PageSubtitleSettings';
import { TranscriptSettings } from '@/features/transcript/components/TranscriptSettings';
import { SpeakingSettingsSection } from '@/features/settings/components/SpeakingSettingsSection';
import {
  isThemeMode,
  isThemeStyle,
  themeLabel,
  themeStyleLabel,
  THEME_ORDER,
  THEME_STYLE_ORDER,
} from '@/lib/theme';
import {
  DICTATION_GAME_LIBRARY_SETTINGS_HINT,
  DICTATION_GAME_LIBRARY_TITLE,
} from '@/lib/dictation-game/library';

import type { SettingsSectionsProps } from '../settings-types';
import { SETTINGS_TABS, type SettingsTab } from '../tabs';

export type SettingsContentProps = SettingsSectionsProps & {
  tab: SettingsTab;
  visitedTabs: ReadonlySet<string>;
  onSelectTab: (value: string) => void;
  /** Scroll the Mẫu câu group into view. */
  revealLesson?: boolean;
};

/**
 * The four settings tabs (Chung, Hiển thị, Luyện tập, AI — same tabs and
 * section groups as mobile), without the dialog shell. The sidebar dialog
 * and the toolbar popup render the same component so their controls never
 * drift.
 */
export function SettingsContent({
  autoScroll,
  btw,
  dictationGame,
  dictationGameLibrary,
  dictationIgnoreEdgeExtras,
  externalSubtitle,
  lookup,
  onAutoScrollChange,
  onClearAiCache,
  onDictationGameChange,
  onDictationIgnoreEdgeExtrasChange,
  onExternalSubtitleChange,
  onPageSubtitleChange,
  onPageSubtitleInVideoChange,
  onPageSubtitleStyleChange,
  onSelectTab,
  onTranscriptStyleChange,
  onThemeChange,
  onThemeStyleChange,
  pageSubtitle,
  pageSubtitleInVideo,
  pageSubtitleStyle,
  resolvedTheme,
  revealLesson,
  speaking,
  tab,
  theme,
  themeStyle,
  transcriptStyle,
  translation,
  visitedTabs,
}: SettingsContentProps) {
  return (
    <Tabs
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-2"
      onValueChange={(value) => {
        if (typeof value === 'string') {
          onSelectTab(value);
        }
      }}
      value={tab}
    >
      <TabsList
        className="comic-shadow-sm flex h-auto! min-h-8 w-full min-w-0 justify-start overflow-x-auto overflow-y-hidden overscroll-x-contain rounded-lg border-2 border-foreground bg-muted/60 p-0.5 [scrollbar-width:none]"
        id="settings-tabs"
      >
        {SETTINGS_TABS.map((settingsTab) => (
          <TabsTrigger
            className="h-6 min-w-fit flex-1 rounded-md px-0.5 text-[11px] font-black text-foreground/80 dark:text-foreground/80"
            key={settingsTab.value}
            value={settingsTab.value}
          >
            {settingsTab.label}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent className="min-h-0 overflow-y-auto pr-1 pb-2" value="general">
        <div className="flex flex-col gap-4">
          <SettingsGroup title="Giao diện">
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                Kiểu
              </span>
              <ToggleGroup
                aria-label="Kiểu giao diện"
                className="comic-shadow-sm grid w-full grid-cols-[repeat(5,auto)] gap-0.5 rounded-lg border-2 border-foreground bg-card p-0.5"
                onValueChange={(values) => {
                  const next = values[0];
                  if (isThemeStyle(next)) {
                    onThemeStyleChange(next);
                  }
                }}
                value={[themeStyle]}
              >
                {THEME_STYLE_ORDER.map((style) => (
                  <ToggleGroupItem
                    className="h-9 min-w-0 rounded-md px-0 text-[11px] font-black whitespace-nowrap data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
                    key={style}
                    value={style}
                  >
                    {themeStyleLabel(style)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                Chế độ
              </span>
              <ToggleGroup
                aria-label="Chế độ sáng tối"
                className="comic-shadow-sm w-full rounded-lg border-2 border-foreground bg-card p-0.5"
                onValueChange={(values) => {
                  const next = values[0];
                  if (isThemeMode(next)) {
                    onThemeChange(next);
                  }
                }}
                value={[theme]}
              >
                {THEME_ORDER.map((mode) => (
                  <ToggleGroupItem
                    className="h-7 flex-1 rounded-md px-1 text-[11px] font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
                    key={mode}
                    value={mode}
                  >
                    {themeLabel(mode)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          </SettingsGroup>

          <SettingsGroup title="Xem video">
            <PreferenceToggle
              checked={autoScroll}
              hint="Ở Xem, danh sách tự cuộn theo câu đang phát."
              label="Tự cuộn transcript"
              onChange={onAutoScrollChange}
            />
          </SettingsGroup>

          <SettingsGroup title="Học & trò chơi">
            <PreferenceToggle
              checked={dictationIgnoreEdgeExtras}
              hint="Tiếng có thể lệch phụ đề một hai từ: thiếu hay thừa ở đầu/cuối câu không tính lỗi."
              label="Bỏ qua từ lệch đầu/cuối"
              onChange={onDictationIgnoreEdgeExtrasChange}
            />

            <PreferenceToggle
              checked={dictationGame}
              hint={DICTATION_GAME_SETTINGS_HINT}
              label={DICTATION_GAME_SETTINGS_LABEL}
              onChange={onDictationGameChange}
            />

            {dictationGameLibrary.available ? (
              <Button
                className="comic-shadow-sm h-auto w-full items-center justify-start gap-2 whitespace-normal rounded-lg border-2 border-foreground bg-card px-2 py-1.5 text-left"
                onClick={dictationGameLibrary.open}
                type="button"
                variant="ghost"
              >
                <BookOpenText
                  aria-hidden="true"
                  className="size-4 shrink-0 text-primary"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate text-sm font-black">
                      {DICTATION_GAME_LIBRARY_TITLE}
                    </span>
                    <span className="shrink-0 text-[11px] font-black text-muted-foreground">
                      {dictationGameLibrary.summary}
                    </span>
                  </span>
                  <span className="block text-[11px] leading-snug font-bold text-muted-foreground">
                    {DICTATION_GAME_LIBRARY_SETTINGS_HINT}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />
              </Button>
            ) : null}
          </SettingsGroup>

          <SettingsGroup title="Tra từ">
            <PreferenceToggle
              checked={lookup.enabled}
              hint="Bôi đen hoặc click đúp một từ trong câu để tra nghĩa."
              label="Bật tra từ"
              onChange={lookup.setEnabled}
            />
            {lookup.enabled ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-black">Kích hoạt</p>
                  <div className="flex flex-wrap justify-end gap-1">
                    <Toggle
                      aria-label="Tra khi bôi đen"
                      className="h-6 rounded-md border-2 border-foreground px-2 text-[11px] font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
                      onPressedChange={lookup.setSelection}
                      pressed={lookup.selection}
                      size="sm"
                      type="button"
                    >
                      Bôi đen
                    </Toggle>
                    <Toggle
                      aria-label="Tra khi click đúp một từ"
                      className="h-6 rounded-md border-2 border-foreground px-2 text-[11px] font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
                      onPressedChange={lookup.setDoubleClick}
                      pressed={lookup.doubleClick}
                      size="sm"
                      type="button"
                    >
                      Click đúp
                    </Toggle>
                  </div>
                </div>
                <p className="text-[11px] leading-snug font-bold text-muted-foreground">
                  Chỉ nút Phát ở mỗi dòng mới phát câu; bấm vào chữ thì không.
                </p>
                <PreferenceToggle
                  checked={lookup.page}
                  hint="Dùng được ở mọi trang web. Cần quyền đọc trang khi cài."
                  label="Tra từ trên mọi trang"
                  onChange={lookup.setPage}
                />
                <PreferenceToggle
                  checked={lookup.autoOpen}
                  hint="Tắt thì hiện nút “Tra” nhỏ cạnh chữ đã chọn."
                  label="Tự mở kết quả"
                  onChange={lookup.setAutoOpen}
                />
                <PreferenceToggle
                  checked={lookup.pauseVideoOnLookup}
                  hint="Video dừng khi mở kết quả tra từ và phát tiếp khi đóng."
                  label="Dừng video khi tra từ"
                  onChange={lookup.setPauseVideoOnLookup}
                />
                <p className="rounded-md border-2 border-foreground/30 bg-card px-2 py-1.5 text-[11px] leading-snug font-bold text-muted-foreground">
                  Tra từ gửi chữ đã chọn tới dictionaryapi.dev. Nghĩa tiếng Việt
                  chạy on-device khi gói đã có, hoặc qua AI khi bạn chọn nguồn
                  AI/Ưu tiên AI; không tự tải gói hay tự gọi AI. Bật “mọi trang”
                  thì chữ bôi đen trên bất kỳ trang nào cũng có thể được gửi.
                </p>
              </>
            ) : null}
          </SettingsGroup>
        </div>
      </TabsContent>

      <TabsContent className="min-h-0 overflow-y-auto pr-1 pb-2" value="display">
        <div className="flex flex-col gap-4">
          <SettingsGroup title="Bản dịch">
            <PreferenceToggle
              checked={translation.enabled}
              hint="On-device và YouTube không gửi text ra ngoài. Nguồn AI gửi câu đang chọn, câu trước và câu sau đó làm ngữ cảnh, các câu đang thấy và tối đa 3 câu kế tiếp trong panel hoặc trên thanh phụ đề tới nhà cung cấp AI đã chọn. Tự động chỉ gửi text tới AI khi bật Ưu tiên AI trong Tự động."
              label="Bật bản dịch EN–VI"
              onChange={translation.setEnabled}
            />
            {translation.enabled ? (
              <TranslationBar
                action={translation.action}
                hint={translation.hint}
                label={translation.label}
                onDownload={translation.download}
                onRetry={translation.retry}
                onSourceChange={translation.setSource}
                progress={translation.progress}
                source={translation.source}
                status={translation.status}
              />
            ) : null}
            {translation.enabled &&
            (translation.source === 'auto' ||
              translation.source === 'youtube') ? (
              <PreferenceToggle
                checked={translation.preferVietnameseCaptions}
                hint="Video có sẵn phụ đề tiếng Việt thì dùng luôn; không có hoặc tải lỗi mới sang bước sau."
                label="Ưu tiên phụ đề VI có sẵn"
                onChange={translation.setPreferVietnameseCaptions}
              />
            ) : null}
            {translation.enabled && translation.source === 'auto' ? (
              <PreferenceToggle
                checked={translation.preferAiOverOnDevice}
                hint="Thứ tự khi bật: phụ đề tiếng Việt có sẵn → AI → YouTube tự dịch → On-device. AI cần key và có thể tốn token; AI lỗi thì sang bước sau và báo cho bạn."
                label="Ưu tiên AI trong Tự động"
                onChange={translation.setPreferAiOverOnDevice}
              />
            ) : null}
          </SettingsGroup>

          <SettingsGroup title="Phụ đề">
            <PageSubtitleSettings
              onPageSubtitleChange={onPageSubtitleChange}
              onPageSubtitleInVideoChange={onPageSubtitleInVideoChange}
              onStyleChange={onPageSubtitleStyleChange}
              pageSubtitle={pageSubtitle}
              pageSubtitleInVideo={pageSubtitleInVideo}
              style={pageSubtitleStyle}
              theme={resolvedTheme}
            />

            <div className="rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
              <PreferenceToggle
                checked={externalSubtitle}
                hint="Bật/tắt nút “Phụ đề” trên video ở trang web khác. Style và nguồn nằm trong nút Cài đặt của popover."
                label="Phụ đề ngoài"
                onChange={onExternalSubtitleChange}
              />
            </div>
          </SettingsGroup>

          <SettingsGroup title="Transcript">
            <TranscriptSettings
              onStyleChange={onTranscriptStyleChange}
              style={transcriptStyle}
            />
          </SettingsGroup>
        </div>
      </TabsContent>

      <TabsContent
        className="min-h-0 overflow-y-auto pr-1 pb-2"
        keepMounted={visitedTabs.has('speaking')}
        value="speaking"
      >
        <SpeakingSettingsSection
          onOpenAiTab={() => onSelectTab('ai')}
          revealLesson={revealLesson}
          speaking={speaking}
        />
      </TabsContent>

      <TabsContent
        className="min-h-0 overflow-y-auto pr-1 pb-2"
        keepMounted={visitedTabs.has('ai')}
        value="ai"
      >
        <div className="flex flex-col gap-4">
          <SettingsGroup title="Nhà cung cấp AI">
            <AiSettingsSection />
          </SettingsGroup>

          <SettingsGroup title="Hỏi AI với /btw">
            <PreferenceToggle
              checked={btw.enabled}
              hint="Bấm nút Hỏi AI cạnh ô tra từ, hoặc gõ /btw trong ô, để hỏi AI nối tiếp theo video (panel) hoặc hỏi nhanh (popup). Chỉ gửi câu hỏi và ngữ cảnh bạn chọn; riêng Tạo context luyện nói gửi tiêu đề, kênh, link, trích phụ đề hoặc một tình huống. Chat chỉ trong phiên panel/popup, không lưu lịch sử."
              label="Bật /btw hỏi AI"
              onChange={btw.setEnabled}
            />
            {btw.enabled ? (
              <BtwPromptField
                onChange={btw.setSystemPrompt}
                onReset={btw.resetSystemPrompt}
                value={btw.systemPrompt}
              />
            ) : null}
          </SettingsGroup>

          <SettingsGroup title="Dữ liệu AI">
            <AiDataSection onClearCache={onClearAiCache} />
          </SettingsGroup>
        </div>
      </TabsContent>
    </Tabs>
  );
}
