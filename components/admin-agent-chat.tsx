"use client";

import { useState } from "react";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputBody,
  PromptInputButton,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import type { AdminUIMessage } from "@/lib/admin-agent";
import { AdminTerminal } from "./admin-terminal";
import { ToolNotice } from "./agent-tool-notice";
import { useIsClient, useResumableChat } from "./use-resumable-chat";

const SUGGESTIONS = [
  "Which products have the worst return rate?",
  "Any low-stock items that are top sellers?",
  "Any urgent support tickets open right now?",
  "Summarize sales for the last 7 days",
];

// What each data lookup is called in the conversation, so staff never need to know tool names.
const LOOKUPS = {
  "tool-getSupportTickets": "support tickets",
  "tool-getReturnsHistory": "returns",
  "tool-getInventoryStock": "inventory",
  "tool-getSalesAnalytics": "sales",
  "tool-searchProducts": "the catalog",
  "tool-getAllCategories": "categories",
} as const;

export function AdminAgentChat() {
  return useIsClient() ? <Chat /> : null;
}

function Chat() {
  const [input, setInput] = useState("");
  const { messages, status, error, busy, send, reset } = useResumableChat<AdminUIMessage>("/admin/api/chat", "admin-chat");

  const handleSubmit = () => {
    if (send(input)) setInput("");
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Conversation className="flex-1">
        <ConversationContent>
          {messages.length === 0 && (
            <ConversationEmptyState
              title="Store operations"
              description="Ask about support tickets, returns, inventory or sales. Numbers are computed in a sandbox from live store data."
            />
          )}
          {messages.map((m) =>
            m.parts.map((p, i) => {
              const key = `${m.id}-${i}`;
              if (p.type === "text") {
                return (
                  <Message key={key} from={m.role}>
                    <MessageContent>
                      <MessageResponse>{p.text}</MessageResponse>
                    </MessageContent>
                  </Message>
                );
              }
              if (p.type === "tool-bash") return <AdminTerminal key={key} invocation={p} />;
              if (p.type in LOOKUPS) {
                const what = LOOKUPS[p.type as keyof typeof LOOKUPS];
                // Narrowed by the check above: every remaining tool part is one of the lookups.
                const part = p as Extract<typeof p, { type: keyof typeof LOOKUPS }>;
                if (part.state === "input-streaming" || part.state === "input-available") {
                  return <ToolNotice key={key} tone="progress">Fetching {what}…</ToolNotice>;
                }
                if (part.state !== "output-available") {
                  return <ToolNotice key={key} tone="error">Fetching {what} failed.</ToolNotice>;
                }
                if ("error" in part.output) {
                  return <ToolNotice key={key} tone="error">Fetching {what} failed: {part.output.error}</ToolNotice>;
                }
                const rows = "totalRows" in part.output ? part.output.totalRows : part.output.count;
                return (
                  <p key={key} className="text-xs text-muted-foreground">
                    Fetched {what}: {rows} {rows === 1 ? "row" : "rows"}
                  </p>
                );
              }
              return null;
            }),
          )}
          {status === "submitted" && <ToolNotice tone="progress">Thinking…</ToolNotice>}
          {error && <ToolNotice tone="error">Something went wrong. Please send your message again.</ToolNotice>}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="flex flex-col gap-3 border-t p-3">
        {messages.length === 0 && (
          <Suggestions>
            {SUGGESTIONS.map((s) => (
              <Suggestion key={s} suggestion={s} onClick={send} disabled={busy} />
            ))}
          </Suggestions>
        )}
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputBody>
            <PromptInputTextarea
              value={input}
              onChange={(e) => setInput(e.currentTarget.value)}
              placeholder="Ask the admin agent…"
              aria-label="Message the store admin agent"
            />
          </PromptInputBody>
          <PromptInputFooter>
            <PromptInputTools>
              {messages.length > 0 && (
                <PromptInputButton onClick={reset} disabled={busy}>
                  New chat
                </PromptInputButton>
              )}
            </PromptInputTools>
            <PromptInputSubmit status={status} disabled={busy || !input.trim()} />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
