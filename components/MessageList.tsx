"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

import Avatar from "@/components/Avatar";
import MessageBubble from "@/components/MessageBubble";
import { Icon } from "@/components/icons";
import {
  conversationTitle,
  formatDayLabel,
  otherParticipant,
} from "@/lib/format";
import type { Attachment, Conversation, Message } from "@/lib/types";

interface MessageListProps {
  conversation: Conversation;
  messages: Message[];
  currentUserId: string;
  typingNames: string[];
  loading: boolean;
  loadingOlder: boolean;
  hasMore: boolean;
  blocked: boolean;
  onLoadOlder: () => void;
  onReply: (message: Message) => void;
  onEdit: (message: Message) => void;
  onDelete: (message: Message) => void;
  onReact: (message: Message, emoji: string) => void;
  onRetry: (message: Message) => void;
  onOpenImage: (attachment: Attachment) => void;
  onCopy: (message: Message) => void;
}

export default function MessageList({
  conversation,
  messages,
  currentUserId,
  typingNames,
  loading,
  loadingOlder,
  hasMore,
  blocked,
  onLoadOlder,
  onReply,
  onEdit,
  onDelete,
  onReact,
  onRetry,
  onOpenImage,
  onCopy,
}: MessageListProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const conversationRef = useRef(conversation._id);
  const stickRef = useRef(true);
  const anchorRef = useRef({ scrollHeight: 0, scrollTop: 0, firstId: "" });

  const [atBottom, setAtBottom] = useState(true);

  const threshold = 140;

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const element = containerRef.current;
    if (!element) return;

    element.scrollTo({ top: element.scrollHeight, behavior });
    stickRef.current = true;
    setAtBottom(true);
  }, []);

  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const switched = conversationRef.current !== conversation._id;

    if (switched) {
      conversationRef.current = conversation._id;
      anchorRef.current = { scrollHeight: 0, scrollTop: 0, firstId: "" };
      element.scrollTop = element.scrollHeight;
      stickRef.current = true;
      setAtBottom(true);
      return;
    }

    const anchor = anchorRef.current;

    if (
      anchor.firstId &&
      messages[0] &&
      messages[0]._id !== anchor.firstId
    ) {
      const delta = element.scrollHeight - anchor.scrollHeight;
      element.scrollTop = anchor.scrollTop + delta;
      anchorRef.current = { scrollHeight: 0, scrollTop: 0, firstId: "" };
      return;
    }

    if (stickRef.current) {
      element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
    }
  }, [messages, conversation._id]);

  function handleScroll() {
    const element = containerRef.current;
    if (!element) return;

    const distance =
      element.scrollHeight - element.scrollTop - element.clientHeight;

    stickRef.current = distance < threshold;
    setAtBottom(distance < threshold);

    if (
      element.scrollTop < 60 &&
      hasMore &&
      !loadingOlder &&
      messages.length
    ) {
      anchorRef.current = {
        scrollHeight: element.scrollHeight,
        scrollTop: element.scrollTop,
        firstId: messages[0]._id,
      };
      onLoadOlder();
    }
  }

  const groups: { label: string; items: Message[] }[] = [];

  for (const message of messages) {
    const label = formatDayLabel(message.createdAt);
    const last = groups[groups.length - 1];

    if (last && last.label === label) last.items.push(message);
    else groups.push({ label, items: [message] });
  }

  const other = otherParticipant(conversation, currentUserId);
  const title = conversationTitle(conversation, currentUserId);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="scroll-slim chat-surface min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-6"
        role="log"
        aria-label="Message history"
      >
        {loading ? (
          <div className="mx-auto flex max-w-3xl flex-col gap-3">
            {[
              { mine: false, width: "w-40" },
              { mine: false, width: "w-56" },
              { mine: true, width: "w-48" },
              { mine: false, width: "w-32" },
              { mine: true, width: "w-64" },
            ].map((item, index) => (
              <div
                key={index}
                className={`flex ${item.mine ? "justify-end" : "justify-start"}`}
              >
                <div className={`skeleton h-10 ${item.width} rounded-2xl`} />
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <Avatar
              user={
                conversation.isGroup
                  ? { name: conversation.name, _id: conversation._id }
                  : other
              }
              size={64}
            />

            <h2 className="mt-3.5 text-[16px] font-semibold text-ink">
              {title}
            </h2>

            <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-ink-muted">
              {conversation.isGroup
                ? "This is the beginning of the group. Say hello to everyone."
                : `This is the beginning of your conversation with ${title}.`}
            </p>
          </div>
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-1">
            {hasMore ? (
              <div className="flex justify-center pb-2">
                <button
                  type="button"
                  onClick={() => {
                    const element = containerRef.current;
                    if (!element || loadingOlder) return;

                    anchorRef.current = {
                      scrollHeight: element.scrollHeight,
                      scrollTop: element.scrollTop,
                      firstId: messages[0]._id,
                    };
                    onLoadOlder();
                  }}
                  disabled={loadingOlder}
                  className="rounded-full border border-line bg-surface px-3 py-1.5 text-[11.5px] font-medium text-ink-soft transition hover:bg-surface-muted disabled:opacity-60"
                >
                  {loadingOlder ? "Loading earlier messages…" : "Load earlier messages"}
                </button>
              </div>
            ) : null}

            {groups.map((group) => (
              <div key={`${group.label}-${group.items[0]._id}`}>
                <div className="flex justify-center py-3">
                  <span className="rounded-full border border-line bg-surface/90 px-2.5 py-0.5 text-[10.5px] font-medium text-ink-muted backdrop-blur">
                    {group.label}
                  </span>
                </div>

                <div className="flex flex-col gap-1.5">
                  {group.items.map((message, index) => {
                    const previous = group.items[index - 1];
                    const gap = previous
                      ? new Date(message.createdAt).getTime() -
                        new Date(previous.createdAt).getTime()
                      : Infinity;

                    const showHeader =
                      !previous ||
                      previous.senderId?._id !== message.senderId?._id ||
                      gap > 5 * 60 * 1000;

                    return (
                      <div key={message._id} className="animate-message">
                        <MessageBubble
                          message={message}
                          conversation={conversation}
                          currentUserId={currentUserId}
                          showAvatar={showHeader}
                          showSender={showHeader}
                          onReply={onReply}
                          onEdit={onEdit}
                          onDelete={onDelete}
                          onReact={onReact}
                          onRetry={onRetry}
                          onOpenImage={onOpenImage}
                          onCopy={onCopy}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            {typingNames.length ? (
              <div className="mt-2 flex items-center gap-2">
                {conversation.isGroup ? (
                  <div className="w-7 shrink-0" />
                ) : null}

                <div className="flex items-center gap-1 rounded-2xl rounded-bl-[6px] border border-line bg-bubble-in px-3 py-2.5 shadow-sm">
                  <span className="typing-dot h-1.5 w-1.5 rounded-full bg-ink-muted" />
                  <span
                    className="typing-dot h-1.5 w-1.5 rounded-full bg-ink-muted"
                    style={{ animationDelay: "0.15s" }}
                  />
                  <span
                    className="typing-dot h-1.5 w-1.5 rounded-full bg-ink-muted"
                    style={{ animationDelay: "0.3s" }}
                  />
                </div>

                <span className="text-[11.5px] text-ink-muted">
                  {conversation.isGroup
                    ? `${typingNames.slice(0, 2).join(", ")} ${
                        typingNames.length > 1 ? "are" : "is"
                      } typing…`
                    : "typing…"}
                </span>
              </div>
            ) : null}

            {blocked ? (
              <div className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-[12px] text-ink-muted">
                <Icon name="lock" size={13} />
                You can&apos;t reply in this conversation.
              </div>
            ) : null}
          </div>
        )}
      </div>

      {!atBottom && messages.length ? (
        <button
          type="button"
          onClick={() => scrollToBottom()}
          aria-label="Scroll to latest messages"
          className="animate-pop absolute bottom-4 right-4 z-20 grid h-9 w-9 place-items-center rounded-full border border-line bg-surface text-ink-soft shadow-panel transition hover:text-ink"
        >
          <Icon name="arrow-down" size={16} />
        </button>
      ) : null}
    </div>
  );
}
