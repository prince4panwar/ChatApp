"use client";

import { useEffect, useMemo, useState } from "react";

import Avatar from "@/components/Avatar";
import Brand from "@/components/Brand";
import Menu from "@/components/Menu";
import ThemeToggle from "@/components/ThemeToggle";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import {
  conversationTitle,
  formatListTime,
  otherParticipant,
  previewText,
} from "@/lib/format";
import type {
  Conversation,
  PublicUser,
  SearchResults,
  TypingUser,
} from "@/lib/types";

type Filter = "all" | "unread" | "groups";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "groups", label: "Groups" },
];

interface ChatSidebarProps {
  me: PublicUser;
  conversations: Conversation[];
  loading: boolean;
  activeId: string | null;
  online: Set<string>;
  typingByConversation: Record<string, TypingUser[]>;
  connected: boolean;
  onSelect: (conversation: Conversation) => void;
  onNewChat: () => void;
  onStartWithUser: (user: PublicUser) => void;
  onOpenProfile: () => void;
  onLogout: () => void;
  onTogglePin: (conversation: Conversation) => void;
  onToggleMute: (conversation: Conversation) => void;
  onDeleteConversation: (conversation: Conversation) => void;
}

export default function ChatSidebar({
  me,
  conversations,
  loading,
  activeId,
  online,
  typingByConversation,
  connected,
  onSelect,
  onNewChat,
  onStartWithUser,
  onOpenProfile,
  onLogout,
  onTogglePin,
  onToggleMute,
  onDeleteConversation,
}: ChatSidebarProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const term = query.trim();

    // Results are only rendered while there is a query, so clearing the field
    // simply hides them without extra state churn.
    if (!term) return;

    let cancelled = false;

    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      setSearching(true);

      try {
        const data = await api.search(term);
        if (!cancelled) setResults(data);
      } catch {
        if (!cancelled) setResults({ users: [], conversations: [], messages: [] });
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const filtered = useMemo(() => {
    if (filter === "unread") {
      return conversations.filter((conversation) => conversation.unreadCount > 0);
    }

    if (filter === "groups") {
      return conversations.filter((conversation) => conversation.isGroup);
    }

    return conversations;
  }, [conversations, filter]);

  const pinned = filtered.filter((conversation) => conversation.pinned);
  const others = filtered.filter((conversation) => !conversation.pinned);

  const isSearching = query.trim().length > 0;

  function renderConversation(conversation: Conversation) {
    const other = otherParticipant(conversation, me._id);
    const title = conversationTitle(conversation, me._id);
    const typing = typingByConversation[conversation._id] ?? [];
    const unread = conversation.unreadCount;
    const isOnline = other ? online.has(other._id) : false;

    return (
      <div key={conversation._id} className="group relative">
        <button
          type="button"
          onClick={() => onSelect(conversation)}
          className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${
            activeId === conversation._id
              ? "bg-accent-soft"
              : "hover:bg-surface-muted"
          }`}
        >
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
            size={44}
            online={isOnline}
            showPresence={!conversation.isGroup}
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3
                className={`truncate text-[13.5px] text-ink ${
                  unread ? "font-semibold" : "font-medium"
                }`}
              >
                {title}
              </h3>

              <span className="ml-auto shrink-0 text-[11px] tabular-nums text-ink-muted">
                {formatListTime(conversation.lastMessageAt)}
              </span>
            </div>

            <div className="mt-0.5 flex items-center gap-1.5">
              {conversation.muted ? (
                <Icon name="bell-off" size={11} className="shrink-0 text-ink-muted" />
              ) : null}

              {conversation.pinned ? (
                <Icon name="pin" size={11} className="shrink-0 text-ink-muted" />
              ) : null}

              <p
                className={`min-w-0 flex-1 truncate pr-1 text-[12.5px] ${
                  typing.length
                    ? "text-accent"
                    : unread
                      ? "text-ink-soft"
                      : "text-ink-muted"
                }`}
              >
                {typing.length
                  ? conversation.isGroup
                    ? `${typing[0].name} is typing…`
                    : "typing…"
                  : previewText(conversation, me._id)}
              </p>

              {unread > 0 ? (
                <span className="grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full bg-accent px-1 text-[10.5px] font-semibold text-white">
                  {unread > 99 ? "99+" : unread}
                </span>
              ) : null}
            </div>
          </div>
        </button>

        <div className="absolute right-2 top-2 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
          <Menu
            label={`Actions for ${title}`}
            align="right"
            buttonClassName="rounded-md bg-surface/90 p-1 text-ink-muted shadow-sm transition hover:text-ink"
            trigger={<Icon name="more" size={15} />}
            actions={[
              {
                label: conversation.pinned ? "Unpin" : "Pin to top",
                icon: conversation.pinned ? "pin-off" : "pin",
                onSelect: () => onTogglePin(conversation),
              },
              {
                label: conversation.muted ? "Unmute" : "Mute",
                icon: conversation.muted ? "bell" : "bell-off",
                onSelect: () => onToggleMute(conversation),
              },
              {
                label: "Delete conversation",
                icon: "trash",
                danger: true,
                onSelect: () => onDeleteConversation(conversation),
              },
            ]}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <div className="shrink-0 px-3 pb-2 pt-3.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <Brand />
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                connected ? "bg-success" : "bg-warning"
              }`}
              title={connected ? "Connected" : "Reconnecting…"}
              aria-label={connected ? "Connected" : "Reconnecting"}
            />
          </div>

          <div className="flex items-center gap-0.5">
            <ThemeToggle />
            <button
              type="button"
              onClick={onNewChat}
              aria-label="New conversation"
              title="New conversation"
              className="rounded-lg bg-accent p-2 text-white transition hover:bg-accent-hover"
            >
              <Icon name="plus" size={17} />
            </button>
          </div>
        </div>

        <div className="relative mt-3.5">
          <Icon
            name="search"
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
          />

          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search people and messages"
            aria-label="Search conversations and messages"
            className="w-full rounded-xl border border-line bg-surface-muted py-2.5 pl-9 pr-8 text-[13px] text-ink outline-none transition placeholder:text-ink-muted focus:border-accent/40 focus:bg-surface focus:ring-2 focus:ring-accent/10"
          />

          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-muted transition hover:bg-surface-strong hover:text-ink"
            >
              <Icon name="x" size={13} />
            </button>
          ) : null}
        </div>

        <div className="mt-2.5 flex gap-1 rounded-lg bg-surface-muted p-1">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              aria-pressed={filter === item.id}
              className={`flex-1 rounded-md px-2 py-1.5 text-[12px] font-medium transition ${
                filter === item.id
                  ? "bg-surface text-ink shadow-sm"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="scroll-slim min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {isSearching ? (
          <div className="space-y-4 px-1 pt-2">
            {searching && !results ? (
              <div className="space-y-2">
                {[0, 1, 2].map((index) => (
                  <div key={index} className="skeleton h-14 rounded-xl" />
                ))}
              </div>
            ) : null}

            {results?.users.length ? (
              <section>
                <h4 className="px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  People
                </h4>

                {results.users.map((user) => (
                  <button
                    key={user._id}
                    type="button"
                    onClick={() => {
                      onStartWithUser(user);
                      setQuery("");
                    }}
                    className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition hover:bg-surface-muted"
                  >
                    <Avatar user={user} size={32} />

                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-ink">
                        {user.name}
                      </p>
                      <p className="truncate text-[11.5px] text-ink-muted">
                        {user.email}
                      </p>
                    </div>
                  </button>
                ))}
              </section>
            ) : null}

            {results?.conversations.length ? (
              <section>
                <h4 className="px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Conversations
                </h4>

                {results.conversations.map((conversation) => (
                  <button
                    key={conversation._id}
                    type="button"
                    onClick={() => {
                      onSelect(conversation);
                      setQuery("");
                    }}
                    className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition hover:bg-surface-muted"
                  >
                    <Avatar
                      user={
                        conversation.isGroup
                          ? { name: conversation.name, _id: conversation._id }
                          : otherParticipant(conversation, me._id)
                      }
                      size={32}
                    />

                    <span className="truncate text-[13px] font-medium text-ink">
                      {conversationTitle(conversation, me._id)}
                    </span>
                  </button>
                ))}
              </section>
            ) : null}

            {results?.messages.length ? (
              <section>
                <h4 className="px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Messages
                </h4>

                {results.messages.map((message) => (
                  <button
                    key={message._id}
                    type="button"
                    onClick={() => {
                      if (message.conversation) onSelect(message.conversation);
                      setQuery("");
                    }}
                    className="flex w-full flex-col gap-0.5 rounded-lg px-2 py-2 text-left transition hover:bg-surface-muted"
                  >
                    <span className="truncate text-[11.5px] font-medium text-ink-muted">
                      {message.conversation
                        ? conversationTitle(message.conversation, me._id)
                        : "Conversation"}
                    </span>
                    <span className="line-clamp-2 text-[12.5px] text-ink-soft">
                      {message.text}
                    </span>
                  </button>
                ))}
              </section>
            ) : null}

            {!searching && results && !results.users.length && !results.conversations.length && !results.messages.length ? (
              <p className="px-2 pt-6 text-center text-[12.5px] text-ink-muted">
                No matches for “{query.trim()}”
              </p>
            ) : null}
          </div>
        ) : loading ? (
          <div className="space-y-1.5 pt-1">
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <div key={index} className="flex items-center gap-3 px-2 py-2.5">
                <div className="skeleton h-11 w-11 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton h-3 w-1/2 rounded" />
                  <div className="skeleton h-2.5 w-3/4 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center px-6 pt-14 text-center">
            <span className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface-muted text-ink-muted">
              <Icon name="message" size={18} />
            </span>

            <p className="mt-3 text-[13.5px] font-medium text-ink">
              {filter === "unread"
                ? "You're all caught up"
                : filter === "groups"
                  ? "No group chats yet"
                  : "No conversations yet"}
            </p>

            <p className="mt-1 max-w-[220px] text-[12.5px] leading-relaxed text-ink-muted">
              {filter === "unread"
                ? "New messages will appear here."
                : "Start a conversation with someone from your workspace."}
            </p>

            {filter === "all" ? (
              <button
                type="button"
                onClick={onNewChat}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-[12.5px] font-semibold text-white transition hover:bg-accent-hover"
              >
                <Icon name="plus" size={14} />
                New conversation
              </button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-0.5 pt-1">
            {pinned.length ? (
              <>
                <p className="px-2.5 pb-1 pt-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                  Pinned
                </p>
                {pinned.map(renderConversation)}
                {others.length ? (
                  <p className="px-2.5 pb-1 pt-2.5 text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                    All conversations
                  </p>
                ) : null}
              </>
            ) : null}

            {others.map(renderConversation)}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-line p-2">
        <div className="flex items-center gap-2 rounded-xl px-1.5 py-1.5 transition hover:bg-surface-muted">
          <button
            type="button"
            onClick={onOpenProfile}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left"
            aria-label="Open your profile"
          >
            <Avatar user={me} size={36} online showPresence />

            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-ink">
                {me.name}
              </p>
              <p className="truncate text-[11.5px] text-ink-muted">
                {me.bio || me.email}
              </p>
            </div>
          </button>

          <Menu
            label="Your account"
            align="top"
            actions={[
              { label: "Edit profile", icon: "user", onSelect: onOpenProfile },
              { label: "Sign out", icon: "logout", onSelect: onLogout, danger: true },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
