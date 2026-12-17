"use client";

import Avatar from "@/components/Avatar";
import Menu from "@/components/Menu";
import { Icon } from "@/components/icons";
import {
  conversationTitle,
  formatLastSeen,
  otherParticipant,
} from "@/lib/format";
import type { Conversation } from "@/lib/types";

interface ChatHeaderProps {
  conversation: Conversation;
  currentUserId: string;
  online: boolean;
  typingNames: string[];
  detailsOpen: boolean;
  blocked: boolean;
  onBack: () => void;
  onToggleDetails: () => void;
  onStartCall?: () => void;
  onTogglePin: () => void;
  onToggleMute: () => void;
  onClearChat: () => void;
  onDeleteConversation: () => void;
  onLeaveGroup: () => void;
  onBlock: () => void;
}

export default function ChatHeader({
  conversation,
  currentUserId,
  online,
  typingNames,
  detailsOpen,
  blocked,
  onBack,
  onToggleDetails,
  onStartCall,
  onTogglePin,
  onToggleMute,
  onClearChat,
  onDeleteConversation,
  onLeaveGroup,
  onBlock,
}: ChatHeaderProps) {
  const other = otherParticipant(conversation, currentUserId);
  const title = conversationTitle(conversation, currentUserId);

  const status = typingNames.length
    ? `${typingNames[0]} is typing…`
    : conversation.isGroup
      ? `${conversation.participants.length} members${
          conversation.description ? ` · ${conversation.description}` : ""
        }`
      : online
        ? "Online"
        : formatLastSeen(other?.lastSeen);

  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-line bg-surface px-3 md:px-5">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to conversations"
        className="-ml-1 rounded-lg p-2 text-ink-muted transition hover:bg-surface-strong hover:text-ink md:hidden"
      >
        <Icon name="arrow-left" size={18} />
      </button>

      <button
        type="button"
        onClick={onToggleDetails}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-1 text-left transition hover:bg-surface-muted"
        aria-label="Conversation details"
      >
        <Avatar
          user={
            conversation.isGroup
              ? { name: conversation.name, _id: conversation._id, avatar: conversation.avatar }
              : other
          }
          size={40}
          online={online}
          showPresence={!conversation.isGroup}
        />

        <div className="min-w-0">
          <h1 className="truncate text-[14px] font-semibold text-ink">{title}</h1>

          <p
            className={`mt-0.5 truncate text-[12px] ${
              typingNames.length ? "text-accent" : "text-ink-muted"
            }`}
          >
            {status}
          </p>
        </div>
      </button>

      <div className="flex items-center gap-0.5">
        {!conversation.isGroup && other && !blocked && onStartCall ? (
          <button
            type="button"
            onClick={onStartCall}
            aria-label="Start voice call"
            title="Voice call"
            className="rounded-lg p-2 text-ink-muted transition hover:bg-surface-strong hover:text-ink"
          >
            <Icon name="phone" size={17} />
          </button>
        ) : null}

        <button
          type="button"
          onClick={onTogglePin}
          aria-label={conversation.pinned ? "Unpin conversation" : "Pin conversation"}
          aria-pressed={conversation.pinned}
          title={conversation.pinned ? "Unpin" : "Pin"}
          className={`hidden rounded-lg p-2 transition hover:bg-surface-strong sm:block ${
            conversation.pinned ? "text-accent" : "text-ink-muted hover:text-ink"
          }`}
        >
          <Icon name={conversation.pinned ? "pin" : "pin-off"} size={17} />
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={conversation.muted ? "Unmute conversation" : "Mute conversation"}
          aria-pressed={conversation.muted}
          title={conversation.muted ? "Unmute" : "Mute"}
          className={`hidden rounded-lg p-2 transition hover:bg-surface-strong sm:block ${
            conversation.muted ? "text-accent" : "text-ink-muted hover:text-ink"
          }`}
        >
          <Icon name={conversation.muted ? "bell-off" : "bell"} size={17} />
        </button>

        <button
          type="button"
          onClick={onToggleDetails}
          aria-label="Toggle details panel"
          aria-pressed={detailsOpen}
          title="Conversation details"
          className={`rounded-lg p-2 transition hover:bg-surface-strong ${
            detailsOpen ? "text-accent" : "text-ink-muted hover:text-ink"
          }`}
        >
          <Icon name="info" size={18} />
        </button>

        <Menu
          label="Conversation options"
          align="right"
          actions={[
            {
              label: conversation.pinned ? "Unpin conversation" : "Pin conversation",
              icon: conversation.pinned ? "pin-off" : "pin",
              onSelect: onTogglePin,
            },
            {
              label: conversation.muted ? "Unmute notifications" : "Mute notifications",
              icon: conversation.muted ? "bell" : "bell-off",
              onSelect: onToggleMute,
            },
            { label: "Clear chat", icon: "eraser", onSelect: onClearChat },
            ...(conversation.isGroup
              ? [
                  {
                    label: "Leave group",
                    icon: "logout" as const,
                    onSelect: onLeaveGroup,
                    danger: true,
                  },
                ]
              : [
                  {
                    label: blocked ? "Unblock person" : "Block person",
                    icon: "ban" as const,
                    onSelect: onBlock,
                    danger: !blocked,
                  },
                ]),
            {
              label: "Delete conversation",
              icon: "trash",
              onSelect: onDeleteConversation,
              danger: true,
            },
          ]}
        />
      </div>
    </header>
  );
}
