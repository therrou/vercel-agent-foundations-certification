"use client";

import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import type { UIMessage } from "ai";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

// True in the browser, false while server-rendering. Chats render nothing until this is true,
// because they restore their conversation from sessionStorage during the first render.
export function useIsClient() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

function load<M>(key: string): M[] {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "[]");
  } catch {
    return [];
  }
}

// useChat over a durable workflow run, with recovery after a refresh or dropped connection.
// `api` is the chat route; `${api}/<runId>/stream` must re-attach to a run. Each chat passes its
// own `storageKey`, which keeps the shopping and admin conversations apart. State lives in
// sessionStorage: it survives a refresh and is gone when the tab closes.
export function useResumableChat<M extends UIMessage>(api: string, storageKey: string) {
  const messagesKey = `${storageKey}-messages`;
  const runKey = `${storageKey}-run-id`;
  const [saved] = useState(() => ({ messages: load<M>(messagesKey), runId: sessionStorage.getItem(runKey) }));

  const transport = useMemo(
    () =>
      new WorkflowChatTransport<M>({
        api,
        // Remember the run while it is in flight so a refresh can re-attach to it.
        onChatSendMessage: (response) => {
          const runId = response.headers.get("x-workflow-run-id");
          if (runId) sessionStorage.setItem(runKey, runId);
        },
        onChatEnd: () => sessionStorage.removeItem(runKey),
        prepareReconnectToStreamRequest: ({ api: _api, ...rest }) => {
          const runId = sessionStorage.getItem(runKey);
          if (!runId) throw new Error("No active run to reconnect to");
          return { ...rest, api: `${api}/${encodeURIComponent(runId)}/stream` };
        },
      }),
    [api, runKey],
  );

  const chat = useChat<M>({ messages: saved.messages, resume: Boolean(saved.runId), transport });
  const { messages, status, error, setMessages, clearError } = chat;
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    // A reply in progress is not saved: after a refresh the run's stream replays from the start,
    // so a stored partial reply would appear twice.
    const inProgress = busy && messages.at(-1)?.role === "assistant";
    sessionStorage.setItem(messagesKey, JSON.stringify(inProgress ? messages.slice(0, -1) : messages));
  }, [messages, busy, messagesKey]);

  useEffect(() => {
    // A run that can no longer be reached must not be retried on every reload.
    if (error) sessionStorage.removeItem(runKey);
  }, [error, runKey]);

  const send = (text: string) => {
    if (!text.trim() || busy) return false;
    clearError();
    chat.sendMessage({ text: text.trim() });
    return true;
  };

  const reset = () => {
    sessionStorage.removeItem(runKey);
    clearError();
    setMessages([]);
  };

  return { messages, status, error, busy, send, reset };
}
