import { Settings2 } from 'lucide-react';

import { ModeToggle } from '@/components/ModeToggle';
import { TranslationBar } from '@/components/TranslationBar';
import { Button } from '@/components/ui/button';
import { PRACTICE_MODES } from '@/lib/modes';
import { SavedVideosDialog } from '@/features/session/components/SavedVideosDialog';
import { VideoHeader } from '@/features/session/components/VideoHeader';

import type { PanelController } from '../use-panel-controller';

type PanelHeaderProps = {
  panel: PanelController;
};

export function PanelHeader({ panel }: PanelHeaderProps) {
  const {
    captionLabel,
    handleModeChange,
    headerLoading,
    mode,
    setSettingsOpen,
    showTranslationStatus,
    showVideoHeader,
    thumbnailUrl,
    translation,
    view,
  } = panel;

  return (
    <header className="shrink-0 px-3 pt-2">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h1 className="comic-title text-2xl leading-none whitespace-nowrap">
          RIFF ECHO!
        </h1>
        <div className="flex items-center gap-1">
          <SavedVideosDialog onBeforeRemove={panel.forgetVideo} />
          <Button
            aria-label="Cài đặt"
            onClick={() => setSettingsOpen(true)}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <Settings2 aria-hidden="true" />
          </Button>
        </div>
      </div>

      <ModeToggle
        className="mb-1.5 w-full [&>button]:h-7 [&>button]:flex-1"
        mode={mode}
        modes={PRACTICE_MODES}
        onChange={handleModeChange}
      />

      {showVideoHeader ? (
        <VideoHeader
          captions={captionLabel}
          channel={view.video?.channel ?? null}
          durationMs={view.video?.durationMs ?? view.durationMs}
          loading={headerLoading}
          thumbnailUrl={thumbnailUrl}
          title={view.video?.title ?? null}
        />
      ) : null}

      {showTranslationStatus ? (
        <TranslationBar
          action={translation.action}
          hint={translation.hint}
          label={translation.label}
          onDownload={translation.download}
          onRetry={translation.retry}
          progress={translation.progress}
          status={translation.status}
        />
      ) : null}
    </header>
  );
}
