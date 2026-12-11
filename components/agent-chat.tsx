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
import type { ShoppingUIMessage } from "@/lib/agent";
import { formatPrice } from "@/lib/format";
import { AgentProductCard } from "./agent-product-card";
import { AgentProductList } from "./agent-product-list";
import { ToolNotice } from "./agent-tool-notice";
import { useIsClient, useResumableChat } from "./use-resumable-chat";

export function AgentChat() {
  return useIsClient() ? <Chat /> : null;
}

function Chat() {
  const [input, setInput] = useState("");
  const { messages, status, error, busy, send, reset } = useResumableChat<ShoppingUIMessage>("/api/chat", "shop-chat");

  const handleSubmit = () => {
    if (send(input)) setInput("");
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Conversation className="flex-1">
        <ConversationContent>
          {messages.length === 0 && (
            <ConversationEmptyState
              title="How can I help?"
              description="Ask about products, check what's in stock, or start a return."
            />
          )}
          {messages.map((m) =>
            m.parts.map((p, i) => {
              const key = `${m.id}-${i}`;
              switch (p.type) {
                case "text":
                  return (
                    <Message key={key} from={m.role}>
                      <MessageContent>
                        <MessageResponse>{p.text}</MessageResponse>
                      </MessageContent>
                    </Message>
                  );
                case "tool-searchProducts":
                  return <AgentProductList key={key} invocation={p} />;
                case "tool-getProductDetails":
                  return <AgentProductCard key={key} invocation={p} />;
                case "tool-getAllCategories":
                  // Only worth showing while it runs or if it fails; the reply covers the rest.
                  if (p.state === "input-streaming" || p.state === "input-available") {
                    return <ToolNotice key={key} tone="progress">Checking categories…</ToolNotice>;
                  }
                  if (p.state === "output-available" && "error" in p.output) {
                    return <ToolNotice key={key} tone="error">{p.output.error}</ToolNotice>;
                  }
                  return null;
                case "tool-returnOrder":
                  if (p.state === "input-streaming" || p.state === "input-available") {
                    return <ToolNotice key={key} tone="progress">Filing your return…</ToolNotice>;
                  }
                  if (p.state !== "output-available") {
                    return <ToolNotice key={key} tone="error">The return could not be filed.</ToolNotice>;
                  }
                  if ("error" in p.output) return <ToolNotice key={key} tone="error">{p.output.error}</ToolNotice>;
                  return (
                    <ToolNotice key={key} tone="success">
                      <span className="font-medium">Return filed for order {p.output.orderId}</span>
                      <br />
                      {p.output.itemCount} {p.output.itemCount === 1 ? "item" : "items"} ·{" "}
                      {formatPrice(p.output.total, p.output.currency)} order total · now being processed
                    </ToolNotice>
                  );
                default:
                  return null;
              }
            }),
          )}
          {status === "submitted" && <ToolNotice tone="progress">Thinking…</ToolNotice>}
          {error && <ToolNotice tone="error">Something went wrong. Please send your message again.</ToolNotice>}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="border-t p-3">
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputBody>
            <PromptInputTextarea
              value={input}
              onChange={(e) => setInput(e.currentTarget.value)}
              placeholder="Ask about products or returns"
              aria-label="Message the shopping assistant"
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
