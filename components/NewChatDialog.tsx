"use client";

import { useEffect, useState } from "react";

import Avatar from "@/components/Avatar";
import Modal from "@/components/Modal";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";
import type { Conversation, PublicUser } from "@/lib/types";

type UserOption = PublicUser & { blocked?: boolean; blockedMe?: boolean };

interface NewChatDialogProps {
  open: boolean;
  mode?: "chat" | "members";
  conversation?: Conversation | null;
  onClose: () => void;
  onCreated: (conversation: Conversation) => void;
  onMembersAdded?: () => void;
}

export default function NewChatDialog({
  open,
  mode = "chat",
  conversation,
  onClose,
  onCreated,
  onMembersAdded,
}: NewChatDialogProps) {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<UserOption[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const existingIds = conversation?.participants.map((p) => p._id) ?? [];
  const isMembersMode = mode === "members" && Boolean(conversation);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    const timer = window.setTimeout(async () => {
      try {
        const data = await api.users(query.trim());
        if (!cancelled) setUsers(data.users);
      } catch {
        if (!cancelled) setUsers([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, query ? 240 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  const available = users.filter(
    (user) => !existingIds.includes(user._id)
  );

  function toggle(userId: string) {
    setSelected((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId]
    );
  }

  async function handleSubmit() {
    setError("");

    if (!selected.length) {
      setError("Select at least one person.");
      return;
    }

    if (!isMembersMode && selected.length > 1 && !name.trim()) {
      setError("Give your group a name.");
      return;
    }

    setSubmitting(true);

    try {
      if (isMembersMode && conversation) {
        await api.updateConversation(conversation._id, {
          action: "addMembers",
          userIds: selected,
        });
        onMembersAdded?.();
      } else {
        const { conversation: created } = await api.createConversation(
          selected,
          selected.length > 1 ? name.trim() : undefined
        );
        onCreated(created);
      }

      onClose();
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "Something went wrong"
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isMembersMode ? "Add members" : "New conversation"}
      description={
        isMembersMode
          ? "Invite people to this group."
          : "Pick one person for a direct chat, or several to start a group."
      }
      size="md"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line px-3.5 py-2 text-[13px] font-medium text-ink-soft transition hover:bg-surface-muted"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting || !selected.length}
            className="rounded-lg bg-accent px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-accent-hover disabled:opacity-50"
          >
            {submitting
              ? "Please wait…"
              : isMembersMode
                ? `Add ${selected.length || ""}`.trim()
                : selected.length > 1
                  ? "Create group"
                  : "Start chat"}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {selected.length > 1 && !isMembersMode ? (
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Group name"
            maxLength={80}
            aria-label="Group name"
            className="w-full rounded-xl border border-line bg-surface-muted px-3 py-2 text-[13px] text-ink outline-none transition placeholder:text-ink-muted focus:border-accent focus:bg-surface"
          />
        ) : null}

        {selected.length ? (
          <div className="flex flex-wrap gap-1.5">
            {selected.map((userId) => {
              const user = users.find((candidate) => candidate._id === userId);

              return (
                <button
                  key={userId}
                  type="button"
                  onClick={() => toggle(userId)}
                  className="flex items-center gap-1.5 rounded-full border border-line bg-surface-muted py-1 pl-1 pr-2 text-[11.5px] font-medium text-ink-soft transition hover:bg-surface-strong"
                >
                  <Avatar user={user} size={20} />
                  {user?.name ?? "Selected"}
                  <Icon name="x" size={11} />
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="relative">
          <Icon
            name="search"
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
          />

          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search people by name or email"
            aria-label="Search people"
            className="w-full rounded-xl border border-line bg-surface-muted py-2 pl-8.5 pr-3 text-[13px] text-ink outline-none transition placeholder:text-ink-muted focus:border-accent focus:bg-surface"
          />
        </div>

        <div className="scroll-slim -mx-1 max-h-64 overflow-y-auto px-1">
          {loading && !available.length ? (
            <div className="space-y-1.5 py-1">
              {[0, 1, 2].map((index) => (
                <div key={index} className="skeleton h-11 rounded-lg" />
              ))}
            </div>
          ) : available.length ? (
            available.map((user) => {
              const isSelected = selected.includes(user._id);

              return (
                <button
                  key={user._id}
                  type="button"
                  onClick={() => toggle(user._id)}
                  aria-pressed={isSelected}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition ${
                    isSelected ? "bg-accent-soft" : "hover:bg-surface-muted"
                  }`}
                >
                  <Avatar
                    user={user}
                    size={32}
                    online={Boolean(user.isOnline)}
                    showPresence
                  />

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-medium text-ink">
                      {user.name}
                    </span>
                    <span className="block truncate text-[11px] text-ink-muted">
                      {user.email}
                    </span>
                  </span>

                  <span
                    className={`grid h-4.5 w-4.5 place-items-center rounded-md border ${
                      isSelected
                        ? "border-accent bg-accent text-white"
                        : "border-line-strong text-transparent"
                    }`}
                  >
                    <Icon name="check" size={11} />
                  </span>
                </button>
              );
            })
          ) : (
            <p className="py-6 text-center text-[12.5px] text-ink-muted">
              {loading ? "Searching…" : "No people found."}
            </p>
          )}
        </div>

        {error ? (
          <p
            className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-[12px] text-danger"
            role="alert"
          >
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
