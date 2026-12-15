/* eslint-disable @typescript-eslint/no-explicit-any */
import type {
  Attachment,
  Conversation,
  Message,
  MessagePreview,
  PublicUser,
} from "@/lib/types";

const iso = (value: unknown) =>
  value ? new Date(value as string | Date).toISOString() : null;

export function toPublicUser(value: any): PublicUser | null {
  if (!value) return null;

  if (typeof value === "string") {
    return { _id: value, name: "Unknown", email: "" };
  }

  return {
    _id: String(value._id),
    name: value.name || "Unknown",
    email: value.email || "",
    avatar: value.avatar || "",
    bio: value.bio || "",
    isOnline: Boolean(value.isOnline),
    lastSeen: iso(value.lastSeen),
  };
}

export function toAttachment(value: any): Attachment {
  return {
    url: String(value?.url || ""),
    name: String(value?.name || "attachment"),
    size: Number(value?.size || 0),
    mime: String(value?.mime || "application/octet-stream"),
    kind: value?.kind === "image" ? "image" : "file",
  };
}

function toPreview(value: any): MessagePreview | null {
  if (!value) return null;

  const sender = toPublicUser(value.senderId);

  return {
    _id: String(value._id ?? value),
    text: value.text ? String(value.text) : "",
    type: (value.type || "text") as MessagePreview["type"],
    deleted: Boolean(value.deleted),
    createdAt: iso(value.createdAt) || new Date().toISOString(),
    senderId: sender,
  };
}

export function serializeMessage(value: any): Message {
  return {
    _id: String(value._id),
    conversationId: String(value.conversationId),
    senderId:
      toPublicUser(value.senderId) || { _id: "unknown", name: "Unknown", email: "" },
    text: value.deleted ? "" : String(value.text ?? ""),
    type: (value.type || "text") as Message["type"],
    attachments: Array.isArray(value.attachments)
      ? value.attachments.map(toAttachment)
      : [],
    replyTo: toPreview(value.replyTo),
    reactions: Array.isArray(value.reactions)
      ? value.reactions
          .filter((reaction: any) => reaction?.emoji && reaction?.users?.length)
          .map((reaction: any) => ({
            emoji: String(reaction.emoji),
            users: (reaction.users || []).map(String),
          }))
      : [],
    readBy: Array.isArray(value.readBy) ? value.readBy.map(String) : [],
    deliveredTo: Array.isArray(value.deliveredTo) ? value.deliveredTo.map(String) : [],
    editedAt: iso(value.editedAt),
    deleted: Boolean(value.deleted),
    clientId: value.clientId ? String(value.clientId) : undefined,
    createdAt: iso(value.createdAt) || new Date().toISOString(),
    updatedAt: iso(value.updatedAt) || undefined,
  };
}

export function clearedAtFor(conversation: any, userId: string): Date | null {
  const map = conversation?.clearedAt;
  if (!map) return null;

  const value =
    typeof map.get === "function" ? map.get(String(userId)) : map[String(userId)];

  return value ? new Date(value) : null;
}

export function serializeConversation(
  value: any,
  currentUserId: string,
  options: { unreadCount?: number; blocked?: boolean } = {}
): Conversation {
  const participants = Array.isArray(value.participants)
    ? value.participants.map(toPublicUser).filter((user: PublicUser | null): user is PublicUser => Boolean(user))
    : [];

  const has = (list: any) =>
    Array.isArray(list) && list.some((id) => String(id) === String(currentUserId));

  return {
    _id: String(value._id),
    participants,
    admins: Array.isArray(value.admins) ? value.admins.map(String) : [],
    isGroup: Boolean(value.isGroup) || participants.length > 2,
    name: value.name || "",
    avatar: value.avatar || "",
    description: value.description || "",
    createdBy: value.createdBy ? String(value.createdBy) : null,
    lastMessage: value.lastMessage || "",
    lastMessageSenderId: value.lastMessageSenderId
      ? String(value.lastMessageSenderId)
      : null,
    lastMessageType: (value.lastMessageType || "text") as Conversation["lastMessageType"],
    lastMessageAt: iso(value.lastMessageAt),
    unreadCount: options.unreadCount ?? 0,
    pinned: has(value.pinnedBy),
    muted: has(value.mutedBy),
    blocked: Boolean(options.blocked),
    createdAt: iso(value.createdAt) || new Date().toISOString(),
    updatedAt: iso(value.updatedAt) || undefined,
  };
}

export function messagePreviewText(message: {
  text?: string;
  type?: string;
  attachments?: unknown[];
  deleted?: boolean;
}) {
  if (message.deleted) return "This message was deleted";
  if (message.type === "image") return message.text?.trim() || "Photo";
  if (message.type === "file") return message.text?.trim() || "Attachment";
  return message.text?.trim() || "Message";
}

export function linkify(text: string) {
  const matches = text.match(/https?:\/\/[^\s]+/gi);
  return matches ? matches.map((match) => match.replace(/[.,;:)]+$/, "")) : [];
}
