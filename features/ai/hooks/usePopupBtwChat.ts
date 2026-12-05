/**
 * Quick `/btw` chat for the toolbar popup (v1.28, issue #95).
 *
 * The popup has no video context and no per-video conversations: one chat in
 * popup memory, aborted when the popup closes. It reuses the shared prompt
 * builders and AI adapter; only the conversation lifecycle is local.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  aiFailureKind,
  complete,
  isAiAbortError,
  type AiFailureKind,
} from '@/lib/ai';

import {
  POPUP_BTW_SYSTEM_PROMPT,
  buildBtwMessages,
  normalizeBtwAnswer,
  normalizeBtwQuestion,
  trimBtwHistory,
} from '../btw';
import type { AiConfig } from './useAiConfig';
import type { BtwChatMessage, BtwConversation } from './useBtwChat';

const EMPTY_CONVERSATION: BtwConversation = {
  messages: [],
  context: 'none',
  contextBlock: null,
  systemPrompt: POPUP_BTW_SYSTEM_PROMPT,
  pinnedSegment: null,
  locked: false,
  draft: '',
  status: 'idle',
  failure: null,
};

type PendingTurn = {
  controller: AbortController;
  previous: BtwConversation;
  question: string;
};

export type PopupBtwChat = {
  open: boolean;
  conversation: BtwConversation;
  openWith: (question: string) => void;
  setOpen: (open: boolean) => void;
  setDraft: (draft: string) => void;
  send: () => void;
  stop: () => void;
  newChat: () => void;
};

export function usePopupBtwChat(input: { ai: AiConfig }): PopupBtwChat {
  const [open, setOpen] = useState(false);
  const [conversation, setConversation] =
    useState<BtwConversation>(EMPTY_CONVERSATION);
  const pendingRef = useRef<PendingTurn | null>(null);
  const requestRef = useRef(0);
  const idRef = useRef(0);

  const abortPending = useCallback((restore: boolean) => {
    const pending = pendingRef.current;
    if (pending === null) {
      return;
    }
    pendingRef.current = null;
    requestRef.current += 1;
    pending.controller.abort();
    if (restore) {
      setConversation({
        ...pending.previous,
        draft: pending.question,
        status: 'idle',
        failure: null,
      });
    }
  }, []);

  // Closing the popup unmounts the hook; no request may outlive it.
  useEffect(
    () => () => {
      requestRef.current += 1;
      pendingRef.current?.controller.abort();
      pendingRef.current = null;
    },
    [],
  );

  const openWith = useCallback((question: string) => {
    const seed = normalizeBtwQuestion(question);
    setConversation((latest) =>
      latest.status === 'loading'
        ? latest
        : {
            ...latest,
            draft: seed.length > 0 ? seed : latest.draft,
            failure: null,
            status: latest.status === 'error' ? 'idle' : latest.status,
          },
    );
    setOpen(true);
  }, []);

  const setDraft = useCallback((draft: string) => {
    setConversation((latest) =>
      latest.status === 'loading'
        ? latest
        : {
            ...latest,
            draft,
            failure: null,
            status: latest.status === 'error' ? 'idle' : latest.status,
          },
    );
  }, []);

  const send = useCallback(() => {
    const snapshot = conversation;
    const question = normalizeBtwQuestion(snapshot.draft);
    if (
      question.length === 0 ||
      snapshot.status === 'loading' ||
      pendingRef.current !== null
    ) {
      return;
    }

    const history = snapshot.messages.map(({ role, content }) => ({
      role,
      content,
    }));
    const userMessage: BtwChatMessage = {
      id: ++idRef.current,
      role: 'user',
      content: question,
    };
    const request = ++requestRef.current;
    const controller = new AbortController();
    pendingRef.current = { controller, previous: snapshot, question };

    setConversation({
      ...snapshot,
      messages: [...snapshot.messages, userMessage],
      draft: '',
      status: 'loading',
      failure: null,
    });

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
        setConversation({
          ...snapshot,
          draft: question,
          status: 'error',
          failure,
        });
      };

      try {
        const config = await input.ai.getRequestConfig();
        if (requestRef.current !== request) {
          return;
        }
        if (config === null) {
          fail('not-configured');
          return;
        }

        const completion = await complete(config.provider, {
          apiKey: config.apiKey,
          model: config.model,
          effort: config.effort,
          messages: buildBtwMessages({
            question,
            history,
            systemPrompt: POPUP_BTW_SYSTEM_PROMPT,
          }),
          sessionId: input.ai.sessionId,
          signal: pending.controller.signal,
        });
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
          content: answer,
        };
        pendingRef.current = null;
        setConversation((latest) => ({
          ...latest,
          messages: trimBtwHistory([...latest.messages, assistantMessage]),
          locked: true,
          draft: '',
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
  }, [conversation, input.ai]);

  const stop = useCallback(() => {
    abortPending(true);
  }, [abortPending]);

  const newChat = useCallback(() => {
    abortPending(false);
    setConversation(EMPTY_CONVERSATION);
    setOpen(true);
  }, [abortPending]);

  return {
    open,
    conversation,
    openWith,
    setOpen,
    setDraft,
    send,
    stop,
    newChat,
  };
}
