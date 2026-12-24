/**
 * Home's search results (mobile spec §6.2): Video shows up to two matching
 * channels, then the videos; Kênh and Playlist each show a search of their
 * own. They take the recents' place until Đóng.
 */
import { Button } from '@riff/components/ui/button';
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@riff/components/ui/toggle-group';

import {
  ChannelList,
  PlaylistList,
  VideoList,
  type VideoOpening,
} from '@/screens/YoutubeCards';
import type { Browse, ResultFilter, SearchList } from '@/state/browse';
import type {
  YoutubeChannel,
  YoutubePlaylist,
} from '@/state/youtube-search';

export const SECTION_TITLE =
  'text-sm font-black tracking-wide text-muted-foreground uppercase';

const FILTERS: { value: ResultFilter; label: string }[] = [
  { value: 'video', label: 'Video' },
  { value: 'channel', label: 'Kênh' },
  { value: 'playlist', label: 'Playlist' },
];
const MATCHING_CHANNELS = 2;

/** One filter's own search: searching, failed, nothing, or its rows. */
function FoundList<T>({
  list,
  noun,
  query,
  onRetry,
  children,
}: {
  list: SearchList<T> | null;
  noun: string;
  query: string;
  onRetry: () => void;
  children: (items: T[]) => React.ReactNode;
}) {
  if (list?.status === 'error') {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm font-bold text-destructive" role="alert">
          Không tìm được {noun}. Kiểm tra mạng rồi thử lại.
        </p>
        <Button
          className="min-h-11 px-3"
          onClick={onRetry}
          type="button"
          variant="outline"
        >
          Thử lại
        </Button>
      </div>
    );
  }
  if (list?.status !== 'ready') {
    return (
      <p aria-hidden="true" className="text-sm text-muted-foreground">
        Đang tìm {noun}…
      </p>
    );
  }
  if (list.items.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Không thấy {noun} nào cho “{query}”. Thử từ khoá khác nhé.
      </p>
    );
  }
  return children(list.items);
}

export function SearchResults({
  browse,
  onFilter,
  onClose,
  onOpenChannel,
  onOpenPlaylist,
  onRetryList,
  videoOpening,
}: {
  browse: Browse;
  onFilter: (filter: ResultFilter) => void;
  onClose: () => void;
  onOpenChannel: (channel: YoutubeChannel) => void;
  onOpenPlaylist: (playlist: YoutubePlaylist) => void;
  onRetryList: (filter: 'channel' | 'playlist') => void;
  videoOpening: VideoOpening;
}) {
  const { query, filter, videos, channels, lists } = browse;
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
            className="min-h-11 min-w-0 flex-1 rounded-md px-1 text-sm font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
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
      ) : filter === 'channel' ? (
        <FoundList
          list={lists.channel}
          noun="kênh"
          onRetry={() => onRetryList('channel')}
          query={query}
        >
          {(found) => (
            <ChannelList
              channels={found}
              inert={inert}
              label="Kênh"
              onOpen={onOpenChannel}
            />
          )}
        </FoundList>
      ) : (
        <FoundList
          list={lists.playlist}
          noun="playlist"
          onRetry={() => onRetryList('playlist')}
          query={query}
        >
          {(found) => (
            <PlaylistList
              inert={inert}
              onOpen={onOpenPlaylist}
              playlists={found}
            />
          )}
        </FoundList>
      )}
    </section>
  );
}
