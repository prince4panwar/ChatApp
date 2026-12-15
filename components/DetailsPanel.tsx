"use client";

import { useState } from "react";

import Avatar from "@/components/Avatar";
import Menu from "@/components/Menu";
import { Icon } from "@/components/icons";
import {
  conversationTitle,
  formatBytes,
  formatDayLabel,
  otherParticipant,
} from "@/lib/format";
import type {
  Attachment,
  Conversation,
  ConversationDetails,
} from "@/lib/types";

interface DetailsPanelProps {
  conversation: Conversation;
  details: ConversationDetails | null;
  loading: boolean;
  currentUserId: string;
  online: Set<string>;
  blocked: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onTogglePin: () => void;
  onToggleMute: () => void;
  onBlock: () => void;
  onClearChat: () => void;
  onDeleteConversation: () => void;
  onLeaveGroup: () => void;
  onRename: (name: string) => Promise<void>;
  onAddMembers: () => void;
  onRemoveMember: (userId: string) => void;
  onOpenImage: (attachment: Attachment) => void;
}

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="border-b border-line px-4 py-4">
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function DetailsPanel({
  conversation,
  details,
  loading,
  currentUserId,
  online,
  blocked,
  isAdmin,
  onClose,
  onTogglePin,
  onToggleMute,
  onBlock,
  onClearChat,
  onDeleteConversation,
  onLeaveGroup,
  onRename,
  onAddMembers,
  onRemoveMember,
  onOpenImage,
}: DetailsPanelProps) {
  const other = otherParticipant(conversation, currentUserId);
  const title = conversationTitle(conversation, currentUserId);

  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(conversation.name);
  const [savingName, setSavingName] = useState(false);

  const media =
    details?.media
      .flatMap((message) =>
        message.attachments.filter((attachment) => attachment.kind === "image")
      )
      .slice(0, 9) ?? [];

  const files =
    details?.files
      .flatMap((message) =>
        message.attachments
          .filter((attachment) => attachment.kind !== "image")
          .map((attachment) => ({
            ...attachment,
            createdAt: message.createdAt,
          }))
      )
      .slice(0, 12) ?? [];

  const links = details?.links ?? [];

  async function saveName() {
    const next = nameDraft.trim();

    if (!next || next === conversation.name) {
      setRenaming(false);
      return;
    }

    setSavingName(true);
    try {
      await onRename(next);
      setRenaming(false);
    } finally {
      setSavingName(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
        <h2 className="text-[14px] font-semibold text-ink">Details</h2>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="rounded-lg p-2 text-ink-muted transition hover:bg-surface-strong hover:text-ink"
        >
          <Icon name="x" size={17} />
        </button>
      </header>

      <div className="scroll-slim min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col items-center border-b border-line px-5 py-6 text-center">
          <Avatar
            user={
              conversation.isGroup
                ? {
                    name: conversation.name,
                    _id: conversation._id,
                    avatar: conversation.avatar,
                  }
                : other
            }
            size={72}
            online={other ? online.has(other._id) : false}
            showPresence={!conversation.isGroup}
          />

          {renaming ? (
            <div className="mt-3 flex w-full max-w-[240px] items-center gap-1.5">
              <input
                value={nameDraft}
                onChange={(event) => setNameDraft(event.target.value)}
                maxLength={80}
                aria-label="Group name"
                className="min-w-0 flex-1 rounded-lg border border-line bg-surface-muted px-2.5 py-1.5 text-[13px] outline-none focus:border-accent"
                autoFocus
                onKeyDown={(event) => {
                  if (event.key === "Enter") void saveName();
                  if (event.key === "Escape") setRenaming(false);
                }}
              />

              <button
                type="button"
                onClick={() => void saveName()}
                disabled={savingName}
                aria-label="Save group name"
                className="rounded-lg bg-accent p-2 text-white disabled:opacity-60"
              >
                <Icon name="check" size={13} />
              </button>
            </div>
          ) : (
            <h3 className="mt-3 flex items-center gap-1.5 text-[15px] font-semibold text-ink">
              {title}

              {conversation.isGroup && isAdmin ? (
                <button
                  type="button"
                  onClick={() => setRenaming(true)}
                  aria-label="Rename group"
                  className="rounded p-1 text-ink-muted transition hover:bg-surface-strong hover:text-ink"
                >
                  <Icon name="edit" size={12} />
                </button>
              ) : null}
            </h3>
          )}

          <p className="mt-1 text-[12.5px] text-ink-muted">
            {conversation.isGroup
              ? `${conversation.participants.length} members`
              : other
                ? online.has(other._id)
                  ? "Online"
                  : other.email
                : ""}
          </p>

          {conversation.isGroup && conversation.createdBy === currentUserId ? (
            <span className="mt-2 rounded-full border border-line px-2 py-0.5 text-[10.5px] font-medium text-ink-muted">
              You created this group
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-3 gap-1 border-b border-line px-3 py-3">
          {[
            {
              label: conversation.pinned ? "Unpin" : "Pin",
              icon: conversation.pinned ? ("pin-off" as const) : ("pin" as const),
              active: conversation.pinned,
              onClick: onTogglePin,
            },
            {
              label: conversation.muted ? "Unmute" : "Mute",
              icon: conversation.muted ? ("bell" as const) : ("bell-off" as const),
              active: conversation.muted,
              onClick: onToggleMute,
            },
            ...(conversation.isGroup
              ? [
                  {
                    label: "Members",
                    icon: "users" as const,
                    active: false,
                    onClick: onAddMembers,
                  },
                ]
              : [
                  {
                    label: blocked ? "Unblock" : "Block",
                    icon: "ban" as const,
                    active: blocked,
                    onClick: onBlock,
                  },
                ]),
          ].map((action) => (
            <button
              key={action.label}
              type="button"
              onClick={action.onClick}
              className={`flex flex-col items-center gap-1.5 rounded-lg px-1 py-2 text-[11px] font-medium transition hover:bg-surface-muted ${
                action.active ? "text-accent" : "text-ink-soft"
              }`}
            >
              <span className="grid h-8 w-8 place-items-center rounded-full border border-line bg-surface-muted">
                <Icon name={action.icon} size={15} />
              </span>
              {action.label}
            </button>
          ))}
        </div>

        {conversation.isGroup ? (
          <Section
            title="Members"
            action={
              isAdmin ? (
                <button
                  type="button"
                  onClick={onAddMembers}
                  className="flex items-center gap-1 text-[11.5px] font-medium text-accent hover:underline"
                >
                  <Icon name="user-plus" size={12} />
                  Add
                </button>
              ) : null
            }
          >
            <ul className="space-y-1">
              {conversation.participants.map((participant) => (
                <li
                  key={participant._id}
                  className="flex items-center gap-2.5 rounded-lg px-1 py-1.5"
                >
                  <Avatar
                    user={participant}
                    size={32}
                    online={online.has(participant._id)}
                    showPresence
                  />

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-medium text-ink">
                      {participant.name}
                      {participant._id === currentUserId ? " (you)" : ""}
                    </p>
                    <p className="truncate text-[11px] text-ink-muted">
                      {conversation.admins.includes(participant._id)
                        ? "Admin"
                        : online.has(participant._id)
                          ? "Online"
                          : participant.email}
                    </p>
                  </div>

                  {isAdmin && participant._id !== currentUserId ? (
                    <Menu
                      label={`Actions for ${participant.name}`}
                      actions={[
                        {
                          label: "Remove from group",
                          icon: "trash",
                          danger: true,
                          onSelect: () => onRemoveMember(participant._id),
                        },
                      ]}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        <Section title="Shared media">
          {loading ? (
            <div className="grid grid-cols-3 gap-1">
              {[0, 1, 2].map((index) => (
                <div key={index} className="skeleton aspect-square rounded-lg" />
              ))}
            </div>
          ) : media.length ? (
            <div className="grid grid-cols-3 gap-1">
              {media.map((attachment) => (
                <button
                  key={attachment.url}
                  type="button"
                  onClick={() => onOpenImage(attachment)}
                  className="aspect-square overflow-hidden rounded-lg bg-surface-muted"
                  aria-label={`Open ${attachment.name}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={attachment.url}
                    alt={attachment.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition hover:opacity-90"
                  />
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[12px] text-ink-muted">No photos shared yet.</p>
          )}
        </Section>

        <Section title="Files">
          {loading ? (
            <div className="skeleton h-12 rounded-lg" />
          ) : files.length ? (
            <ul className="space-y-1">
              {files.map((file) => (
                <li key={`${file.url}-${file.createdAt}`}>
                  <a
                    href={file.url}
                    target="_blank"
                    rel="noreferrer"
                    download={file.name}
                    className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition hover:bg-surface-muted"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-surface-muted text-ink-muted">
                      <Icon name="file" size={14} />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-medium text-ink">
                        {file.name}
                      </span>
                      <span className="block text-[10.5px] text-ink-muted">
                        {formatBytes(file.size)} · {formatDayLabel(file.createdAt)}
                      </span>
                    </span>

                    <Icon
                      name="download"
                      size={14}
                      className="shrink-0 text-ink-muted"
                    />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[12px] text-ink-muted">No files shared yet.</p>
          )}
        </Section>

        <Section title="Links">
          {loading ? (
            <div className="skeleton h-10 rounded-lg" />
          ) : links.length ? (
            <ul className="space-y-1.5">
              {links.slice(0, 8).map((link) => (
                <li key={`${link.url}-${link.messageId}`}>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block truncate rounded-lg border border-line bg-surface-muted px-2.5 py-1.5 text-[11.5px] text-accent hover:underline"
                  >
                    {link.url}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[12px] text-ink-muted">No links shared yet.</p>
          )}
        </Section>

        <div className="space-y-1 px-3 py-3">
          <button
            type="button"
            onClick={onClearChat}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-ink-soft transition hover:bg-surface-muted"
          >
            <Icon name="eraser" size={15} />
            Clear chat history
          </button>

          {conversation.isGroup ? (
            <button
              type="button"
              onClick={onLeaveGroup}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-danger transition hover:bg-danger-soft"
            >
              <Icon name="logout" size={15} />
              Leave group
            </button>
          ) : null}

          <button
            type="button"
            onClick={onDeleteConversation}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-danger transition hover:bg-danger-soft"
          >
            <Icon name="trash" size={15} />
            Delete conversation
          </button>
        </div>
      </div>
    </div>
  );
}
