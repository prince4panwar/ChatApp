"use client";

import { useState } from "react";

import Avatar from "@/components/Avatar";
import Menu from "@/components/Menu";
import { Icon } from "@/components/icons";
import { formatBytes, formatTime } from "@/lib/format";
import type { Attachment, Conversation, Message } from "@/lib/types";

const QUICK_REACTIONS = ["👍", "❤️", "😂"];

interface MessageBubbleProps {
  message: Message;
  conversation: Conversation;
  currentUserId: string;
  showAvatar: boolean;
  showSender: boolean;
  onReply: (message: Message) => void;
  onEdit: (message: Message) => void;
  onDelete: (message: Message) => void;
  onReact: (message: Message, emoji: string) => void;
  onRetry: (message: Message) => void;
  onOpenImage: (attachment: Attachment) => void;
  onCopy: (message: Message) => void;
}

export default function MessageBubble({
  message,
  conversation,
  currentUserId,
  showAvatar,
  showSender,
  onReply,
  onEdit,
  onDelete,
  onReact,
  onRetry,
  onOpenImage,
  onCopy,
}: MessageBubbleProps) {
  const [actionsOpen, setActionsOpen] = useState(false);

  const isMine = message.senderId?._id === currentUserId;
  const others = conversation.participants.filter(
    (participant) => participant._id !== currentUserId
  );

  const readByOthers = others.filter((participant) =>
    message.readBy?.includes(participant._id)
  ).length;

  const deliveredToOthers = others.filter((participant) =>
    message.deliveredTo?.includes(participant._id)
  ).length;

  const receipt =
    others.length > 0 && readByOthers === others.length
      ? "read"
      : others.length > 0 && deliveredToOthers >= others.length
        ? "delivered"
        : "sent";

  const canDelete =
    isMine ||
    (conversation.isGroup && conversation.admins.includes(currentUserId));

  const images = (message.attachments ?? []).filter(
    (attachment) => attachment.kind === "image"
  );
  const files = (message.attachments ?? []).filter(
    (attachment) => attachment.kind !== "image"
  );

  const time = formatTime(message.createdAt);

  return (
    <div
      className={`group flex w-full gap-2 ${isMine ? "justify-end" : "justify-start"} ${
        message.pending ? "opacity-80" : ""
      }`}
    >
      {!isMine && conversation.isGroup ? (
        <div className="w-7 shrink-0 self-end">
          {showAvatar ? (
            <Avatar user={message.senderId} size={28} />
          ) : null}
        </div>
      ) : null}

      <div className="relative max-w-[min(82%,560px)] sm:max-w-[min(72%,560px)]">
        <div
          className={`relative rounded-2xl px-3.5 py-2 text-[13.5px] leading-[1.55] ${
            isMine
              ? "rounded-br-[6px] bg-bubble-out text-white shadow-sm"
              : "rounded-bl-[6px] border border-line bg-bubble-in text-ink shadow-sm"
          }`}
        >
          {showSender && !isMine ? (
            <p className="mb-1 text-[12px] font-semibold text-accent">
              {message.senderId?.name || "Unknown"}
            </p>
          ) : null}

          {message.replyTo ? (
            <div
              className={`mb-1.5 overflow-hidden rounded-lg border-l-2 px-2 py-1.5 ${
                isMine
                  ? "border-white/45 bg-white/10"
                  : "border-accent/50 bg-surface-muted"
              }`}
            >
              <p
                className={`text-[11px] font-semibold ${
                  isMine ? "text-white/90" : "text-accent"
                }`}
              >
                {message.replyTo.senderId?.name || "Message"}
              </p>

              <p
                className={`truncate text-[11.5px] ${
                  isMine ? "text-white/70" : "text-ink-muted"
                }`}
              >
                {message.replyTo.deleted
                  ? "This message was deleted"
                  : message.replyTo.text ||
                    (message.replyTo.type === "image" ? "Photo" : "Attachment")}
              </p>
            </div>
          ) : null}

          {message.deleted ? (
            <p
              className={`flex items-center gap-1.5 text-[12.5px] italic ${
                isMine ? "text-white/75" : "text-ink-muted"
              }`}
            >
              <Icon name="ban" size={13} />
              This message was deleted
            </p>
          ) : (
            <>
              {images.length ? (
                <div
                  className={`mb-1 grid gap-1 ${
                    images.length === 1 ? "grid-cols-1" : "grid-cols-2"
                  }`}
                >
                  {images.map((image) => (
                    <button
                      key={image.url}
                      type="button"
                      onClick={() => onOpenImage(image)}
                      className="overflow-hidden rounded-lg bg-black/10"
                      aria-label={`Open image ${image.name}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={image.url}
                        alt={image.name}
                        loading="lazy"
                        className={`w-full object-cover transition hover:opacity-95 ${
                          images.length === 1 ? "max-h-72" : "h-32"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              ) : null}

              {files.map((file) => (
                <a
                  key={file.url}
                  href={file.url}
                  target="_blank"
                  rel="noreferrer"
                  download={file.name}
                  className={`mb-1 flex items-center gap-2 rounded-lg border px-2.5 py-2 transition ${
                    isMine
                      ? "border-white/20 bg-white/10 hover:bg-white/15"
                      : "border-line bg-surface-muted hover:bg-surface-strong"
                  }`}
                >
                  <Icon name="file" size={16} className="shrink-0 opacity-80" />

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-medium">
                      {file.name}
                    </span>
                    <span className="block text-[10.5px] opacity-60">
                      {formatBytes(file.size)}
                    </span>
                  </span>

                  <Icon name="download" size={14} className="shrink-0 opacity-60" />
                </a>
              ))}

              {message.text ? (
                <p className="whitespace-pre-wrap break-words">{message.text}</p>
              ) : null}
            </>
          )}

          <div
            className={`mt-0.5 flex items-center justify-end gap-1.5 text-[10.5px] ${
              isMine ? "text-white/60" : "text-ink-muted"
            }`}
          >
            {message.editedAt && !message.deleted ? <span>edited</span> : null}

            <span className="tabular-nums">{time}</span>

            {isMine ? (
              message.pending ? (
                <span
                  className="h-2.5 w-2.5 animate-spin rounded-full border border-white/40 border-t-white"
                  aria-label="Sending"
                />
              ) : message.failed ? (
                <button
                  type="button"
                  onClick={() => onRetry(message)}
                  className="rounded font-medium text-white underline decoration-white/50 underline-offset-2"
                >
                  Retry
                </button>
              ) : (
                <span
                  className="inline-flex items-center"
                  title={
                    receipt === "read"
                      ? "Read"
                      : receipt === "delivered"
                        ? "Delivered"
                        : "Sent"
                  }
                >
                  <Icon
                    name={receipt === "sent" ? "check" : "check-check"}
                    size={13}
                    className={receipt === "read" ? "text-white" : "text-white/55"}
                  />
                </span>
              )
            ) : null}
          </div>
        </div>

        {message.reactions?.length ? (
          <div
            className={`mt-1 flex flex-wrap gap-1 ${
              isMine ? "justify-end" : "justify-start"
            }`}
          >
            {message.reactions.map((reaction) => {
              const active = reaction.users.includes(currentUserId);

              return (
                <button
                  key={reaction.emoji}
                  type="button"
                  onClick={() => onReact(message, reaction.emoji)}
                  aria-pressed={active}
                  aria-label={`${reaction.emoji} reaction, ${reaction.users.length}`}
                  className={`flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] transition ${
                    active
                      ? "border-accent/40 bg-accent-soft text-accent"
                      : "border-line bg-surface text-ink-soft hover:bg-surface-muted"
                  }`}
                >
                  <span>{reaction.emoji}</span>
                  <span className="tabular-nums">{reaction.users.length}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        {!message.pending && !message.failed ? (
          <>
            <div
              className={`absolute -top-3 z-20 flex items-center gap-0.5 rounded-lg border border-line bg-surface px-1 py-0.5 shadow-panel transition-opacity ${
                isMine ? "right-1" : "left-1"
              } ${
                actionsOpen
                  ? "pointer-events-auto opacity-100"
                  : "pointer-events-none opacity-0 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100"
              }`}
            >
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    setActionsOpen(false);
                    onReact(message, emoji);
                  }}
                  aria-label={`React with ${emoji}`}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[13px] transition hover:bg-surface-strong"
                >
                  {emoji}
                </button>
              ))}

              <span className="mx-0.5 h-4 w-px bg-line" aria-hidden="true" />

              <button
                type="button"
                onClick={() => {
                  setActionsOpen(false);
                  onReply(message);
                }}
                aria-label="Reply"
                title="Reply"
                className="flex h-6 w-6 items-center justify-center rounded-md text-ink-muted transition hover:bg-surface-strong hover:text-ink"
              >
                <Icon name="reply" size={13} />
              </button>

              <Menu
                align={isMine ? "right" : "left"}
                label="Message actions"
                buttonClassName="flex h-6 w-6 items-center justify-center rounded-md text-ink-muted transition hover:bg-surface-strong hover:text-ink"
                trigger={<Icon name="more" size={13} />}
                actions={[
                  ...(isMine && !message.deleted
                    ? [
                        {
                          label: "Edit message",
                          icon: "edit" as const,
                          onSelect: () => onEdit(message),
                        },
                      ]
                    : []),
                  {
                    label: "Copy text",
                    icon: "copy" as const,
                    onSelect: () => onCopy(message),
                    disabled: !message.text,
                  },
                  ...(canDelete
                    ? [
                        {
                          label: "Delete message",
                          icon: "trash" as const,
                          danger: true,
                          onSelect: () => onDelete(message),
                        },
                      ]
                    : []),
                ]}
              />
            </div>

            <button
              type="button"
              onClick={() => setActionsOpen((open) => !open)}
              aria-label="Message actions"
              className={`absolute -top-2 z-10 hidden h-5 w-5 items-center justify-center rounded-full border border-line bg-surface text-ink-muted shadow-sm [@media(hover:none)]:flex ${
                isMine ? "-left-1" : "-right-1"
              }`}
            >
              <Icon name="more" size={11} />
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
