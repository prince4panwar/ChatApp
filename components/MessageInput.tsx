"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";

import EmojiPicker from "@/components/EmojiPicker";
import { Icon } from "@/components/icons";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api";
import { formatBytes } from "@/lib/format";
import type { Attachment, Message } from "@/lib/types";

interface MessageInputProps {
  conversationTitle: string;
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  blocked?: boolean;
  replyTo: Message | null;
  editing: Message | null;
  onCancelReply: () => void;
  onCancelEdit: () => void;
  onSend: (payload: {
    text: string;
    attachments: Attachment[];
  }) => Promise<void>;
  onSubmitEdit: (text: string) => Promise<void>;
  onTyping: (typing: boolean) => void;
}

export default function MessageInput({
  conversationTitle,
  value,
  onValueChange,
  disabled = false,
  blocked = false,
  replyTo,
  editing,
  onCancelReply,
  onCancelEdit,
  onSend,
  onSubmitEdit,
  onTyping,
}: MessageInputProps) {
  const { toast } = useToast();

  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [dragging, setDragging] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const typingTimer = useRef<number | null>(null);

  useEffect(() => {
    if (replyTo || editing) textareaRef.current?.focus();
  }, [replyTo, editing]);

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;

    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 168)}px`;
  }, [value]);

  useEffect(() => {
    return () => {
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
    };
  }, []);

  function signalTyping() {
    onTyping(true);

    if (typingTimer.current) window.clearTimeout(typingTimer.current);

    typingTimer.current = window.setTimeout(() => onTyping(false), 2200);
  }

  function stopTyping() {
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    onTyping(false);
  }

  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const next = event.target.value;
    onValueChange(next);

    if (next.trim()) signalTyping();
    else stopTyping();
  }

  function insertEmoji(emoji: string) {
    const element = textareaRef.current;

    if (!element) {
      onValueChange(value + emoji);
      return;
    }

    const start = element.selectionStart ?? value.length;
    const end = element.selectionEnd ?? start;
    const next = `${value.slice(0, start)}${emoji}${value.slice(end)}`;

    onValueChange(next);

    requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(start + emoji.length, start + emoji.length);
    });

    signalTyping();
  }

  async function uploadFiles(files: File[]) {
    if (!files.length) return;

    if (attachments.length + files.length > 5) {
      toast("You can attach up to 5 files per message.", "error");
      return;
    }

    setUploading(true);

    try {
      const { attachments: uploaded } = await api.upload(files);
      setAttachments((current) => [...current, ...uploaded].slice(0, 5));
    } catch (error) {
      toast(error instanceof Error ? error.message : "Upload failed", "error");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    void uploadFiles(Array.from(event.target.files ?? []));
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(event.clipboardData?.files ?? []);

    if (files.length) {
      event.preventDefault();
      void uploadFiles(files);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void uploadFiles(Array.from(event.dataTransfer?.files ?? []));
  }

  async function submit() {
    if (disabled || blocked) return;

    if (editing) {
      const clean = value.trim();
      if (!clean) return;

      setSending(true);
      try {
        await onSubmitEdit(clean);
        stopTyping();
      } finally {
        setSending(false);
      }

      return;
    }

    const clean = value.trim();

    if ((!clean && !attachments.length) || uploading || sending) return;

    setSending(true);

    try {
      await onSend({ text: clean, attachments });
      onValueChange("");
      setAttachments([]);
      setEmojiOpen(false);
      stopTyping();
      textareaRef.current?.focus();
    } catch {
      // The parent surfaces the error toast; keep the draft for a retry.
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submit();
      return;
    }

    if (event.key === "Escape") {
      if (editing) onCancelEdit();
      if (replyTo) onCancelReply();
    }
  }

  if (blocked) {
    return (
      <div className="shrink-0 border-t border-line bg-surface px-4 py-4">
        <div className="mx-auto flex max-w-3xl items-center justify-center gap-2 rounded-xl border border-line bg-surface-muted px-4 py-3 text-[12.5px] text-ink-muted">
          <Icon name="lock" size={14} />
          Messaging is unavailable in this conversation.
        </div>
      </div>
    );
  }

  return (
    <div
      className="shrink-0 border-t border-line bg-surface px-2.5 pb-2.5 pt-2.5 md:px-5 md:pb-4"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <div className="mx-auto max-w-3xl">
        {editing ? (
          <div className="mb-2 flex items-start gap-2 rounded-lg border-l-2 border-accent bg-surface-muted px-3 py-2">
            <Icon name="edit" size={14} className="mt-0.5 text-accent" />

            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] font-semibold text-accent">
                Editing message
              </p>
              <p className="truncate text-[12px] text-ink-muted">{editing.text}</p>
            </div>

            <button
              type="button"
              onClick={onCancelEdit}
              aria-label="Cancel edit"
              className="rounded-md p-1 text-ink-muted transition hover:bg-surface-strong hover:text-ink"
            >
              <Icon name="x" size={13} />
            </button>
          </div>
        ) : replyTo ? (
          <div className="mb-2 flex items-start gap-2 rounded-lg border-l-2 border-accent bg-surface-muted px-3 py-2">
            <Icon name="reply" size={14} className="mt-0.5 text-accent" />

            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] font-semibold text-accent">
                Replying to {replyTo.senderId?.name || "message"}
              </p>
              <p className="truncate text-[12px] text-ink-muted">
                {replyTo.deleted
                  ? "This message was deleted"
                  : replyTo.text || "Attachment"}
              </p>
            </div>

            <button
              type="button"
              onClick={onCancelReply}
              aria-label="Cancel reply"
              className="rounded-md p-1 text-ink-muted transition hover:bg-surface-strong hover:text-ink"
            >
              <Icon name="x" size={13} />
            </button>
          </div>
        ) : null}

        {attachments.length || uploading ? (
          <div className="mb-2 flex flex-wrap gap-2">
            {attachments.map((attachment) => (
              <div
                key={attachment.url}
                className="group relative overflow-hidden rounded-lg border border-line bg-surface-muted"
              >
                {attachment.kind === "image" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={attachment.url}
                    alt={attachment.name}
                    className="h-16 w-16 object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-44 items-center gap-2 px-2.5">
                    <Icon name="file" size={16} className="shrink-0 text-ink-muted" />
                    <div className="min-w-0">
                      <p className="truncate text-[11.5px] font-medium text-ink">
                        {attachment.name}
                      </p>
                      <p className="text-[10.5px] text-ink-muted">
                        {formatBytes(attachment.size)}
                      </p>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setAttachments((current) =>
                      current.filter((item) => item.url !== attachment.url)
                    )
                  }
                  aria-label={`Remove ${attachment.name}`}
                  className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 text-white transition hover:bg-black/80"
                >
                  <Icon name="x" size={11} />
                </button>
              </div>
            ))}

            {uploading ? (
              <div className="skeleton h-16 w-16 rounded-lg" aria-label="Uploading" />
            ) : null}
          </div>
        ) : null}

        <div
          className={`flex items-end gap-1 rounded-2xl border bg-surface-muted p-1.5 transition ${
            dragging
              ? "border-accent bg-accent-soft ring-2 ring-accent/20"
              : "border-line focus-within:border-accent/40 focus-within:bg-surface focus-within:ring-2 focus-within:ring-accent/10"
          }`}
        >
          <input
            ref={fileRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,text/csv,application/zip,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Attach files"
          />

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={disabled || uploading || Boolean(editing)}
            aria-label="Attach a file"
            title="Attach a file"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-ink-muted transition hover:bg-surface-strong hover:text-ink disabled:opacity-40"
          >
            <Icon name="paperclip" size={18} />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setEmojiOpen((open) => !open)}
              disabled={disabled}
              aria-label="Insert emoji"
              aria-expanded={emojiOpen}
              title="Emoji"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-ink-muted transition hover:bg-surface-strong hover:text-ink disabled:opacity-40"
            >
              <Icon name="smile" size={18} />
            </button>

            {emojiOpen ? (
              <EmojiPicker
                align="left"
                onClose={() => setEmojiOpen(false)}
                onPick={insertEmoji}
              />
            ) : null}
          </div>

          <textarea
            ref={textareaRef}
            value={value}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            disabled={disabled}
            rows={1}
            placeholder={
              disabled ? "Select a conversation" : `Message ${conversationTitle}`
            }
            aria-label="Message text"
            className="scroll-slim max-h-42 min-h-9 flex-1 resize-none bg-transparent px-1.5 py-2 text-[13.5px] leading-[1.45] text-ink outline-none placeholder:text-ink-muted disabled:cursor-not-allowed"
          />

          <button
            type="button"
            onClick={() => void submit()}
            disabled={
              disabled ||
              sending ||
              uploading ||
              (!value.trim() && !attachments.length && !editing)
            }
            aria-label={editing ? "Save edited message" : "Send message"}
            title={editing ? "Save changes" : "Send"}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-white transition hover:bg-accent-hover disabled:bg-surface-strong disabled:text-ink-muted"
          >
            {sending ? (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            ) : (
              <Icon name={editing ? "check" : "send"} size={17} />
            )}
          </button>
        </div>

        <p className="mt-1.5 hidden select-none text-[10.5px] text-ink-muted sm:block">
          <kbd className="rounded border border-line bg-surface-muted px-1 py-0.5 font-sans">
            Enter
          </kbd>{" "}
          to send ·{" "}
          <kbd className="rounded border border-line bg-surface-muted px-1 py-0.5 font-sans">
            Shift + Enter
          </kbd>{" "}
          for a new line
        </p>
      </div>
    </div>
  );
}
