/** Small InnerTube playlist replies, built to order for the recents tests. */

/** An 11-character video id for a short name. */
export const videoId = (name: string) => name.padEnd(11, '_');

const lockup = (name: string) => ({
  lockupViewModel: {
    contentType: 'LOCKUP_CONTENT_TYPE_VIDEO',
    contentId: videoId(name),
    metadata: {
      lockupMetadataViewModel: { title: { content: `Video ${name}` } },
    },
  },
});

const rows = (names: string[], next?: string) => [
  ...names.map(lockup),
  ...(next === undefined
    ? []
    : [
        {
          continuationItemRenderer: {
            continuationEndpoint: { continuationCommand: { token: next } },
          },
        },
      ]),
];

export function playlistReply(
  names: string[],
  {
    title = 'Daily English',
    channel = 'Lauren',
    count = `${names.length} videos`,
    next,
  }: {
    title?: string;
    channel?: string;
    count?: string;
    next?: string;
  } = {},
) {
  return {
    contents: { list: [{ itemSectionRenderer: { contents: rows(names, next) } }] },
    metadata: { playlistMetadataRenderer: { title } },
    header: {
      pageHeaderViewModel: {
        owner: { avatarStackViewModel: { text: { content: `by ${channel}` } } },
        metadata: {
          contentMetadataViewModel: {
            metadataRows: [{ metadataParts: [{ text: { content: count } }] }],
          },
        },
      },
    },
  };
}

export function nextPageReply(names: string[], next?: string) {
  return {
    onResponseReceivedActions: [
      { appendContinuationItemsAction: { continuationItems: rows(names, next) } },
    ],
  };
}

/** YouTube's answer for a private or removed playlist. */
export const refusedReply = {
  alerts: [{ alertRenderer: { type: 'ERROR' } }],
};
