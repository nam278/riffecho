/**
 * Per-video `/btw` conversations (#184) — mobile port of the
 * extension's `useBtwChat` (panel variant semantics). Conversations
 * live only in Player memory: closing the sheet keeps them and lets
 * an in-flight answer finish, leaving the Player (back / video
 * switch) aborts it, and nothing is ever written to storage. The
 * Player owns sheet visibility; this hook owns conversation state,
 * the context lock, and the request lifecycle. System prompt and
 * context block freeze at the first successful answer; New chat
 * picks up the current Settings prompt.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  aiFailureKind,
  complete,
  createAiSessionId,
  isAiAbortError,
  type AiFailureKind,
} from '@riff/lib/ai';
import {
  practiceTurn,
  type BtwPractice,
  type PracticeAsk,
  type PracticeTurn,
} from '@riff/lib/btw-practice';
import { lruSet } from '@riff/lib/lru';
import type { Segment } from '@riff/lib/messages';
import type { RiffStorage } from '@riff/lib/storage';

import { nativeFetch } from '@/platform/native-http';
import {
  buildBtwContextBlock,
  buildBtwMessages,
  normalizeBtwAnswer,
  normalizeBtwQuestion,
  parseBtwCommand,
  trimBtwHistory,
  type BtwContext,
  type BtwHistoryMessage,
} from '@/state/btw';
import {
  resolveAiTranslateConfig,
  type AiSettingsSnapshot,
} from '@/state/ai-config';

export type BtwChatMessage = BtwHistoryMessage & {
  id: number;
  /** Sent in place of `content` on later turns. */
  sent?: string;
  /** The provider stopped this answer before its end. */
  cut?: boolean;
};

export type BtwConversation = {
  messages: BtwChatMessage[];
  /** Selected context; locked to this value after the first answer. */
  context: BtwContext;
  /** Built once on the first successful answer; null for `none`. */
  contextBlock: string | null;
  /** Custom system prompt frozen at the first send; null before that. */
  systemPrompt: string | null;
  /** Sentence frozen when the chat opened, so playback cannot swap it. */
  pinnedSegment: Segment | null;
  locked: boolean;
  /** Composer draft, kept per video. */
  draft: string;
  status: 'idle' | 'loading' | 'error';
  failure: AiFailureKind | null;
  /** The practice request that failed, so Thử lại repeats it. */
  failedPractice: PracticeAsk | null;
};

type PendingTurn = {
  key: string;
  controller: AbortController;
  previous: BtwConversation;
  question: string;
};

/** What the sheet is given: the chat and the one request it starts itself. */
export type BtwSheetConversation = BtwConversation & {
  practice: BtwPractice;
};

export type BtwChat = {
  conversation: BtwSheetConversation;
  canRiff: boolean;
  canVideo: boolean;
  /** Seed a question (e.g. from `/btw …`) and pin the current sentence. */
  openWith: (question: string) => void;
  setDraft: (draft: string) => void;
  setContext: (context: BtwContext) => void;
  send: () => void;
  stop: () => void;
  newChat: () => void;
};

export type BtwChatInput = {
  videoId: string;
  storage: Pick<RiffStorage, 'getAiKey'>;
  aiSettings: AiSettingsSnapshot;
  title: string | null;
  channel: string | null;
  activeSegment: Segment | null;
  segments: Segment[] | null;
  /** Custom prompt from Settings; empty uses the built-in default. */
  systemPrompt: string;
};

const NO_VIDEO_KEY = 'no-video';
/** Keep the most recent conversations only; this is session memory. */
const MAX_CONVERSATIONS = 10;

const EMPTY_CONVERSATION: BtwConversation = {
  messages: [],
  context: 'none',
  contextBlock: null,
  systemPrompt: null,
  pinnedSegment: null,
  locked: false,
  draft: '',
  status: 'idle',
  failure: null,
  failedPractice: null,
};

function createConversation(
  activeSegment: Segment | null,
  systemPrompt: string,
): BtwConversation {
  return {
    ...EMPTY_CONVERSATION,
    pinnedSegment: activeSegment,
    systemPrompt,
  };
}

/** Never send a context the current video cannot supply. */
function effectiveContext(
  context: BtwContext,
  activeSegment: Segment | null,
  segments: Segment[] | null,
): BtwContext {
  if (
    context === 'riff' &&
    (activeSegment === null || activeSegment.text.trim().length === 0)
  ) {
    return 'none';
  }
  if (context === 'video' && (segments === null || segments.length === 0)) {
    return 'none';
  }
  return context;
}

export function useBtwChat(input: BtwChatInput): BtwChat {
  const videoKey = input.videoId || NO_VIDEO_KEY;
  const [conversations, setConversations] = useState<
    Map<string, BtwConversation>
  >(() => new Map());
  const requestRef = useRef(0);
  const idRef = useRef(0);
  const pendingRef = useRef<PendingTurn | null>(null);
  const sessionId = useMemo(() => createAiSessionId(), []);
  // Latest input snapshot for async turns (extension hook dep array
  // semantics without re-creating callbacks on every segment change).
  const inputRef = useRef(input);
  // Sync after commit, not during render (#185 review): a discarded
  // concurrent render must not point async turns at uncommitted input.
  useEffect(() => {
    inputRef.current = input;
  });

  const conversation = conversations.get(videoKey) ?? EMPTY_CONVERSATION;

  const updateConversation = useCallback(
    (key: string, update: (latest: BtwConversation) => BtwConversation) => {
      setConversations((previous) => {
        const latest = previous.get(key) ?? EMPTY_CONVERSATION;
        // Refresh insertion order so the Map behaves as an LRU.
        return lruSet(previous, key, update(latest), MAX_CONVERSATIONS);
      });
    },
    [],
  );

  /** Invalidate an in-flight turn; optionally put the question back in the draft. */
  const abortPending = useCallback(
    (key: string, restore: boolean) => {
      const pending = pendingRef.current;
      if (pending === null || pending.key !== key) {
        return;
      }
      pendingRef.current = null;
      requestRef.current += 1;
      pending.controller.abort();
      if (!restore) {
        return;
      }
      updateConversation(key, () => ({
        ...pending.previous,
        draft: pending.question,
        status: 'idle',
        failure: null,
        failedPractice: null,
      }));
    },
    [updateConversation],
  );

  // Leaving the Player (back / video switch unmounts it) aborts any
  // in-flight turn; there is no memory to restore state into.
  useEffect(
    () => () => {
      requestRef.current += 1;
      pendingRef.current?.controller.abort();
      pendingRef.current = null;
    },
    [],
  );

  const openWith = useCallback(
    (question: string) => {
      const seed = normalizeBtwQuestion(question);
      updateConversation(videoKey, (latest) => {
        if (latest.status === 'loading') {
          return latest;
        }
        // A locked chat keeps its pinned context, but a new `/btw question`
        // must still land in the composer for the next turn.
        const base = latest.locked
          ? latest
          : { ...latest, pinnedSegment: inputRef.current.activeSegment };
        if (seed.length === 0) {
          return base;
        }
        return {
          ...base,
          draft: seed,
          failure: null,
          failedPractice: null,
          status: latest.status === 'error' ? 'idle' : latest.status,
        };
      });
    },
    [updateConversation, videoKey],
  );

  const setDraft = useCallback(
    (draft: string) => {
      updateConversation(videoKey, (latest) => {
        if (latest.status === 'loading') {
          return latest;
        }
        return {
          ...latest,
          draft,
          failure: null,
          failedPractice: null,
          status: latest.status === 'error' ? 'idle' : latest.status,
        };
      });
    },
    [updateConversation, videoKey],
  );

  const setContext = useCallback(
    (context: BtwContext) => {
      updateConversation(videoKey, (latest) => {
        if (latest.locked || latest.status === 'loading') {
          return latest;
        }
        return { ...latest, context };
      });
    },
    [updateConversation, videoKey],
  );

  const newChat = useCallback(() => {
    abortPending(videoKey, false);
    const current = inputRef.current;
    updateConversation(videoKey, () =>
      createConversation(current.activeSegment, current.systemPrompt),
    );
  }, [abortPending, updateConversation, videoKey]);

  const run = useCallback((practice: PracticeTurn | null) => {
    const snapshot = conversations.get(videoKey) ?? EMPTY_CONVERSATION;
    // A composer draft typed as `/btw <question>` sends just the
    // question (the lookup-box parse stays the primary entry).
    const question =
      practice?.label ??
      normalizeBtwQuestion(
        parseBtwCommand(snapshot.draft)?.question ?? snapshot.draft,
      );
    if (
      question.length === 0 ||
      snapshot.status === 'loading' ||
      pendingRef.current !== null
    ) {
      return;
    }

    const current = inputRef.current;
    const pinnedSegment = snapshot.pinnedSegment;
    const systemPrompt = snapshot.systemPrompt ?? current.systemPrompt;
    // In a new chat the practice request is about the whole video.
    const activeContext = snapshot.locked
      ? snapshot.context
      : practice === null
        ? effectiveContext(snapshot.context, pinnedSegment, current.segments)
        : practice.ask.situation === null
          ? 'video'
          : 'none';
    const contextBlock = snapshot.locked
      ? snapshot.contextBlock
      : buildBtwContextBlock({
          context: activeContext,
          title: current.title,
          channel: current.channel,
          activeSegment: pinnedSegment,
          segments: current.segments,
        });
    const history = snapshot.messages.map(({ role, content, sent }) => ({
      role,
      content: sent ?? content,
    }));
    const userMessage: BtwChatMessage = {
      id: ++idRef.current,
      role: 'user',
      content: question,
      ...(practice !== null && { sent: practice.historyNote }),
    };
    // What the composer goes back to: the practice button leaves it alone.
    const typed = practice === null ? question : snapshot.draft;
    const request = ++requestRef.current;
    const controller = new AbortController();
    pendingRef.current = {
      key: videoKey,
      controller,
      previous: snapshot,
      question: typed,
    };

    updateConversation(videoKey, (latest) => ({
      ...latest,
      systemPrompt,
      messages: [...latest.messages, userMessage],
      draft: practice === null ? '' : snapshot.draft,
      status: 'loading',
      failure: null,
      failedPractice: null,
    }));

    void (async () => {
      const pending = pendingRef.current;
      if (pending === null) {
        return;
      }

      const fail = (failure: AiFailureKind) => {
        if (requestRef.current !== request) {
          return;
        }
        pendingRef.current = null;
        // Roll back to the turn before the optimistic user bubble.
        updateConversation(videoKey, () => ({
          ...snapshot,
          draft: typed,
          status: 'error',
          failure,
          failedPractice: practice?.ask ?? null,
        }));
      };

      try {
        const resolution = await resolveAiTranslateConfig({
          storage: current.storage,
          settings: current.aiSettings,
          sessionId,
        });
        if (requestRef.current !== request) {
          return;
        }
        if (!resolution.configured || resolution.config === null) {
          fail('not-configured');
          return;
        }
        const config = resolution.config;

        const completion = await complete(
          config.provider,
          {
            apiKey: config.apiKey,
            model: config.model,
            effort: config.effort,
            messages:
              practice?.messages ??
              buildBtwMessages({
                question,
                history,
                contextBlock,
                systemPrompt,
              }),
            sessionId: config.sessionId,
            signal: pending.controller.signal,
          },
          nativeFetch,
        );
        if (requestRef.current !== request) {
          return;
        }

        const answer = normalizeBtwAnswer(completion.text);
        if (answer === null) {
          fail('empty');
          return;
        }

        const assistantMessage: BtwChatMessage = {
          id: ++idRef.current,
          role: 'assistant',
          content: practice?.finish(answer) ?? answer,
          ...(completion.truncated === true && { cut: true }),
        };
        pendingRef.current = null;
        updateConversation(videoKey, (latest) => ({
          ...latest,
          // `latest` already holds the optimistic user bubble.
          messages: trimBtwHistory([...latest.messages, assistantMessage]),
          context: activeContext,
          contextBlock,
          systemPrompt,
          locked: true,
          draft: practice === null ? '' : latest.draft,
          status: 'idle',
          failure: null,
        }));
      } catch (error) {
        if (requestRef.current !== request || isAiAbortError(error)) {
          return;
        }
        fail(aiFailureKind(error));
      }
    })();
  }, [conversations, sessionId, updateConversation, videoKey]);

  const send = useCallback(() => run(null), [run]);

  const startPractice = useCallback(
    (again?: PracticeAsk) => {
      // A turn in flight: nothing is sent, so nothing is picked either.
      if (pendingRef.current !== null) return;
      const { videoId, title, channel, segments } = inputRef.current;
      run(practiceTurn({ videoId, title, channel, segments }, again));
    },
    [run],
  );

  const stop = useCallback(() => {
    abortPending(videoKey, true);
  }, [abortPending, videoKey]);

  const canRiff =
    conversation.pinnedSegment !== null &&
    conversation.pinnedSegment.text.trim().length > 0;
  const canVideo = input.segments !== null && input.segments.length > 0;

  return {
    // Inside the conversation, which Home and Player already hand the sheet.
    conversation: {
      ...conversation,
      practice: { video: input.videoId !== '', start: startPractice },
    },
    canRiff,
    canVideo,
    openWith,
    setDraft,
    setContext,
    send,
    stop,
    newChat,
  };
}
