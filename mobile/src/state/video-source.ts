/**
 * What the video in the Player was opened from (mobile spec §6.2): the list
 * it was picked in and its place there, 1 = first. Kept on the route, in
 * memory only. Any other way of opening a video has no source.
 */
export type VideoSource =
  | {
      kind: 'channel';
      channelId: string;
      name: string;
      position: number;
    }
  | {
      kind: 'playlist';
      playlistId: string;
      /** Null when only a pasted link named the playlist. */
      title: string | null;
      /** Null when the link named no place. */
      position: number | null;
    };
