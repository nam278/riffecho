/**
 * Mẫu câu in the Player (#261): the shared lesson view in the place of Xem's
 * transcript, scrolling under the video.
 */
import type { ReactNode } from 'react';

import { LessonView } from '@riff/components/lesson/LessonView';
import type { LessonSaid } from '@riff/lib/lesson';

import { pushBackLayer } from '@/app/back';
import type { useLesson } from '@/state/use-lesson';

export function LessonPanel({
  lesson,
  loading,
  notice,
  captionsFailed,
  focus,
  playDisabled,
  onPractise,
  onOpenSettings,
}: {
  lesson: ReturnType<typeof useLesson>;
  /** The video is not read yet: nothing can be said about its captions. */
  loading: boolean;
  /** A line above the lesson, such as captions that failed to load. */
  notice?: ReactNode;
  /** The captions did not load, which is not a video without any. */
  captionsFailed: boolean;
  focus: boolean;
  /** No video to play. */
  playDisabled: boolean;
  onPractise: (item: LessonSaid) => void;
  onOpenSettings: () => void;
}) {
  return (
    <div
      className={`flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 pb-[calc(0.25rem+var(--tab-bar-clearance))] ${focus ? 'pt-2' : 'pt-1'}`}
    >
      {notice}
      {loading ? (
        <p className="text-sm font-bold text-muted-foreground">Đang tải…</p>
      ) : (
        <LessonView
          actions={lesson.actions}
          captions={lesson.captions}
          captionsFailed={captionsFailed}
          copyPrompt={lesson.copyPrompt}
          holdBack={pushBackLayer}
          onOpenSettings={onOpenSettings}
          onPlay={lesson.togglePlay}
          onPractise={onPractise}
          playDisabled={playDisabled}
          playingKey={lesson.playingKey}
          setup={lesson.setup}
          size="touch"
          state={lesson.state}
        />
      )}
    </div>
  );
}
