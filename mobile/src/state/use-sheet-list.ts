/**
 * The list shown in the Player's sheet (mobile spec §6.3): what the session
 * already read, else its first page, asked for when the sheet is opened.
 * Further pages only on **Xem thêm**.
 */
import { useEffect, useRef, useState } from 'react';

import {
  knownList,
  listId,
  openList,
  type AutoNextSession,
  type List,
} from '@/state/next-video';
import type { ListSource } from '@/state/video-source';
import { ChannelNotFoundError } from '@/state/youtube-channel';
import { PlaylistUnavailableError } from '@/state/youtube-playlist';

export type SheetList = {
  status: 'loading' | 'ready' | 'error' | 'missing';
  list: List | undefined;
  more: 'idle' | 'loading' | 'error';
};

export function useSheetList(
  session: AutoNextSession,
  source: ListSource | undefined,
) {
  const [state, setState] = useState<SheetList>(() => {
    const list = source && knownList(session, source);
    return { status: list ? 'ready' : 'loading', list, more: 'idle' };
  });
  const [attempt, setAttempt] = useState(0);
  const request = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const key = source ? `${source.kind}:${listId(source)}` : '';

  useEffect(() => {
    if (source === undefined) return;
    const abort = new AbortController();
    request.current = abort;
    busy.current = false;
    if (knownList(session, source) === undefined) {
      setState({ status: 'loading', list: undefined, more: 'idle' });
    }
    openList(session, source.kind, listId(source), abort.signal).then(
      (open) => {
        if (abort.signal.aborted) return;
        setState({ status: 'ready', list: open.get(), more: 'idle' });
      },
      (error: unknown) => {
        if (abort.signal.aborted) return;
        const missing =
          error instanceof ChannelNotFoundError ||
          error instanceof PlaylistUnavailableError;
        setState({
          status: missing ? 'missing' : 'error',
          list: undefined,
          more: 'idle',
        });
      },
    );
    return () => abort.abort();
    // `source` is a new object on each render; `key` names it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, key, session]);

  const readMore = async () => {
    const abort = request.current;
    if (source === undefined || abort === null || busy.current) return;
    busy.current = true;
    setState((now) => ({ ...now, more: 'loading' }));
    try {
      const open = await openList(
        session,
        source.kind,
        listId(source),
        abort.signal,
      );
      await open.more();
      if (!abort.signal.aborted) {
        setState({ status: 'ready', list: open.get(), more: 'idle' });
      }
    } catch {
      if (!abort.signal.aborted) {
        setState((now) => ({ ...now, more: 'error' }));
      }
    }
    busy.current = false;
  };

  return {
    ...state,
    retry: () => setAttempt((count) => count + 1),
    readMore: () => void readMore(),
  };
}
