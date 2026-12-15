import type { Conversation, PublicUser } from "@/lib/types";

export function formatTime(value?: string | null) {
  if (!value) return "";

  return new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDayLabel(value: string) {
  const date = new Date(value);
  const now = new Date();

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDate = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  );

  const diff = Math.round(
    (startOfToday.getTime() - startOfDate.getTime()) / 86400000
  );

  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff < 7 && diff > 0) {
    return date.toLocaleDateString([], { weekday: "long" });
  }

  return date.toLocaleDateString([], {
    day: "numeric",
    month: "short",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

export function formatListTime(value?: string | null) {
  if (!value) return "";

  const date = new Date(value);
  const now = new Date();

  const sameDay = date.toDateString() === now.toDateString();

  if (sameDay) return formatTime(value);

  const diff = (now.getTime() - date.getTime()) / 86400000;

  if (diff < 7) {
    return date.toLocaleDateString([], { weekday: "short" });
  }

  return date.toLocaleDateString([], { day: "2-digit", month: "2-digit" });
}

export function formatLastSeen(value?: string | null) {
  if (!value) return "Offline";

  const date = new Date(value);
  const diff = (Date.now() - date.getTime()) / 1000;

  if (diff < 60) return "Last seen just now";

  if (diff < 3600) {
    const minutes = Math.round(diff / 60);
    return `Last seen ${minutes} min ago`;
  }

  if (date.toDateString() === new Date().toDateString()) {
    return `Last seen today at ${formatTime(value)}`;
  }

  return `Last seen ${formatDayLabel(value)} at ${formatTime(value)}`;
}

export function formatBytes(bytes: number) {
  if (!bytes) return "0 KB";

  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );

  const value = bytes / Math.pow(1024, index);

  return `${value >= 10 || index === 0 ? Math.round(value) : value.toFixed(1)} ${
    units[index]
  }`;
}

export function initials(name?: string) {
  if (!name) return "?";

  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

export function avatarTone(seed?: string) {
  let hash = 0;
  const value = seed || "relay";

  for (let index = 0; index < value.length; index += 1) {
    hash = value.charCodeAt(index) + ((hash << 5) - hash);
  }

  const hue = Math.abs(hash) % 360;

  return {
    backgroundColor: `hsl(${hue} 55% 92%)`,
    color: `hsl(${hue} 45% 32%)`,
    darkBackgroundColor: `hsl(${hue} 35% 24%)`,
    darkColor: `hsl(${hue} 60% 82%)`,
  };
}

export function otherParticipant(
  conversation: Conversation,
  currentUserId: string
): PublicUser | undefined {
  return conversation.participants.find(
    (participant) => participant._id !== currentUserId
  );
}

export function conversationTitle(
  conversation: Conversation,
  currentUserId: string
) {
  if (conversation.isGroup) {
    return conversation.name || "Group chat";
  }

  return (
    otherParticipant(conversation, currentUserId)?.name || "Unknown person"
  );
}

export function conversationSubtitle(
  conversation: Conversation,
  currentUserId: string
) {
  const other = otherParticipant(conversation, currentUserId);
  return other?.bio || "";
}

export function previewText(
  conversation: Conversation,
  currentUserId: string
) {
  if (!conversation.lastMessage) return "No messages yet";

  const prefix =
    conversation.lastMessageSenderId === currentUserId ? "You: " : "";

  return `${prefix}${conversation.lastMessage}`;
}

export function groupByDay(messages: { createdAt: string; _id: string }[]) {
  const groups: { label: string; items: typeof messages }[] = [];

  for (const message of messages) {
    const label = formatDayLabel(message.createdAt);
    const last = groups[groups.length - 1];

    if (last && last.label === label) {
      last.items.push(message);
    } else {
      groups.push({ label, items: [message] });
    }
  }

  return groups;
}
