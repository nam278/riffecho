import { PanelRight, PanelTopOpen } from 'lucide-react';

import { Toaster } from '@/components/ui/sonner';
import { Button } from '@/components/ui/button';
import { BtwDialog } from '@/features/ai/components/BtwDialog';
import { ScriptureLibrary } from '@/features/dictation-game/components/ScriptureLibrary';
import { LookupStack } from '@/features/lookup/components/LookupStack';
import { PanelLookupInput } from '@/features/lookup/components/PanelLookupInput';
import { SettingsContent } from '@/features/settings/components/SettingsContent';

import {
  POPUP_BTW_DESCRIPTION,
  POPUP_BTW_EMPTY_HINT,
  POPUP_BTW_PLACEHOLDER,
} from './rules';
import { usePopupController } from './use-popup-controller';

export default function App() {
  const popup = usePopupController();
  const { sections, tabs } = popup;

  return (
    <div
      className="flex h-full min-h-0 flex-col bg-background text-foreground"
      data-skin-surface=""
    >
      <header className="shrink-0 border-b-2 border-foreground px-3 py-2.5">
        {/* One row in every skin: the title is sized for the widest, Băng từ. */}
        <div className="flex items-center justify-between gap-1.5">
          <h1 className="comic-title shrink-0 text-lg leading-none">RIFF ECHO!</h1>

          <div className="flex shrink-0 items-center gap-1">
            <Button
              onClick={popup.openSidePanel}
              size="xs"
              type="button"
              variant="outline"
            >
              <PanelRight aria-hidden="true" />
              Mở side panel
            </Button>
            <Button
              disabled={!popup.inPageGate.enabled}
              onClick={popup.openInPage}
              size="xs"
              type="button"
            >
              <PanelTopOpen aria-hidden="true" />
              Hiện trên trang
            </Button>
          </div>
        </div>

        <p className="mt-1 text-[11px] font-bold text-muted-foreground">
          Cài đặt nhanh — lưu ngay trên máy.
        </p>

        {popup.inPageGate.hint !== null ? (
          <p className="mt-1.5 text-[11px] leading-snug font-bold text-muted-foreground">
            {popup.inPageGate.hint}
          </p>
        ) : null}

        {popup.surfaceError !== null ? (
          <p
            className="mt-2 rounded-md border-2 border-foreground/30 bg-destructive/15 px-2 py-1 text-[11px] leading-snug font-bold text-destructive"
            role="alert"
          >
            {popup.surfaceError}
          </p>
        ) : null}
      </header>

      {popup.showLookupInput ? (
        <PanelLookupInput
          btwEnabled={popup.sections.btw.enabled}
          lookupEnabled={popup.sections.lookup.enabled}
          onBtw={popup.popupBtw.openWith}
          onSubmit={popup.lookup.submitRoot}
        />
      ) : null}

      <main className="flex min-h-0 flex-1 flex-col px-3 py-2.5">
        <SettingsContent
          {...sections}
          onSelectTab={tabs.selectTab}
          tab={tabs.tab}
          visitedTabs={tabs.visitedTabs}
        />
      </main>

      <LookupStack
        cards={popup.lookup.cards}
        onClose={popup.lookup.close}
        onOpen={popup.lookup.open}
        onRetry={popup.lookup.retry}
        onSubmitQuery={popup.lookup.replaceQuery}
      />

      <BtwDialog
        canRiff={false}
        canVideo={false}
        conversation={popup.popupBtw.conversation}
        description={POPUP_BTW_DESCRIPTION}
        emptyHint={POPUP_BTW_EMPTY_HINT}
        footerNote={`Chỉ gửi câu hỏi + lịch sử tới ${popup.aiConfig.providerLabel}; riêng Tạo context luyện nói (cả khi đang chat) gửi một tình huống ngẫu nhiên. Chat chỉ trong phiên popup, không lưu lịch sử.`}
        onContextChange={() => {
          // Quick popup chat never attaches video context.
        }}
        onDraftChange={popup.popupBtw.setDraft}
        onNewChat={popup.popupBtw.newChat}
        onOpenChange={popup.popupBtw.setOpen}
        onSend={popup.popupBtw.send}
        onStop={popup.popupBtw.stop}
        open={popup.popupBtw.open}
        placeholder={POPUP_BTW_PLACEHOLDER}
        practice={popup.popupBtw.practice}
        providerLabel={popup.aiConfig.providerLabel}
        showContext={false}
      />

      <ScriptureLibrary
        onOpenChange={popup.setScriptureLibraryOpen}
        open={popup.scriptureLibraryOpen}
      />

      <Toaster position="top-center" />
    </div>
  );
}
