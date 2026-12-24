/**
 * Home's search results (mobile spec §6.2): Video shows up to two matching
 * channels, then the videos; Kênh shows the channels-only search. They take
 * the recents' place until Đóng.
 */
import { Button } from '@riff/components/ui/button';
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@riff/components/ui/toggle-group';

import {
  ChannelList,
  VideoList,
  type VideoOpening,
} from '@/screens/YoutubeCards';
import type { Browse, ResultFilter } from '@/state/browse';
import type { YoutubeChannel } from '@/state/youtube-search';

export const SECTION_TITLE =
  'text-sm font-black tracking-wide text-muted-foreground uppercase';

const FILTERS: { value: ResultFilter; label: string }[] = [
  { value: 'video', label: 'Video' },
  { value: 'channel', label: 'Kênh' },
];
const MATCHING_CHANNELS = 2;

export function SearchResults({
  browse,
  onFilter,
  onClose,
  onOpenChannel,
  onRetryChannels,
  videoOpening,
}: {
  browse: Browse;
  onFilter: (filter: ResultFilter) => void;
  onClose: () => void;
  onOpenChannel: (channel: YoutubeChannel) => void;
  onRetryChannels: () => void;
  videoOpening: VideoOpening;
}) {
  const { query, filter, videos, channels, channelList } = browse;
  const { inert } = videoOpening;
  return (
    <section aria-label="Kết quả">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2
          className={`outline-none ${SECTION_TITLE}`}
          data-results-heading
          tabIndex={-1}
        >
          Kết quả
        </h2>
        <Button
          className="min-h-11 shrink-0 px-3"
          disabled={videoOpening.openingId !== null}
          onClick={onClose}
          type="button"
          variant="ghost"
        >
          Đóng
        </Button>
      </div>
      <ToggleGroup
        aria-label="Loại kết quả"
        className="comic-shadow-sm mb-2 w-full gap-0.5 rounded-lg border-2 border-foreground bg-card p-0.5"
        onValueChange={(values) => {
          const next = FILTERS.find((option) => option.value === values[0]);
          if (next !== undefined) onFilter(next.value);
        }}
        value={[filter]}
      >
        {FILTERS.map((option) => (
          <ToggleGroupItem
            className="min-h-11 flex-1 rounded-md text-sm font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
            key={option.value}
            value={option.value}
          >
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {filter === 'video' ? (
        <div className="flex flex-col gap-2">
          {channels.length > 0 ? (
            <ChannelList
              channels={channels.slice(0, MATCHING_CHANNELS)}
              inert={inert}
              label="Kênh phù hợp"
              onOpen={onOpenChannel}
            />
          ) : null}
          {videos.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Không thấy video nào cho “{query}”. Thử từ khoá khác nhé.
            </p>
          ) : (
            <VideoList videos={videos} {...videoOpening} />
          )}
        </div>
      ) : channelList?.status === 'error' ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm font-bold text-destructive" role="alert">
            Không tìm được kênh. Kiểm tra mạng rồi thử lại.
          </p>
          <Button
            className="min-h-11 px-3"
            onClick={onRetryChannels}
            type="button"
            variant="outline"
          >
            Thử lại
          </Button>
        </div>
      ) : channelList?.status !== 'ready' ? (
        <p aria-hidden="true" className="text-sm text-muted-foreground">
          Đang tìm kênh…
        </p>
      ) : channelList.channels.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Không thấy kênh nào cho “{query}”. Thử từ khoá khác nhé.
        </p>
      ) : (
        <ChannelList
          channels={channelList.channels}
          inert={inert}
          label="Kênh"
          onOpen={onOpenChannel}
        />
      )}
    </section>
  );
}
