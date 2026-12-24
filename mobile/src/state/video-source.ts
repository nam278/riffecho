/**
 * What the video in the Player was opened from (mobile spec §6.2): the list
 * it was picked in and its place there, 1 = first. Kept on the route, in
 * memory only. Any other way of opening a video has no source.
 *
 * The video id is what finds the video in a list again. `row` counts the rows
 * a list view or a loaded list had; `linkIndex` is the `index` of a pasted
 * link, which also counts hidden videos, so the two are not interchangeable.
 */
export type VideoSource =
  | ListSource
  | {
      /** Played from the queue (**Thêm vào hàng chờ**), not from a list. */
      kind: 'queue';
      /**
       * The video that was playing before the queue began: its playlist or
       * channel goes on from there once the queue is done. None when the
       * queue was started on Home.
       */
      after?: { videoId: string; source?: ListSource };
    };

/** A channel or playlist the video was picked in. */
export type ListSource =
  | {
      kind: 'channel';
      channelId: string;
      name: string;
      row: number;
    }
  | {
      kind: 'playlist';
      playlistId: string;
      /** Null when only a pasted link named the playlist. */
      title: string | null;
      /** Null when no list was read on the way in. */
      row: number | null;
      /** Null when the way in was not a link naming a place. */
      linkIndex: number | null;
    };
