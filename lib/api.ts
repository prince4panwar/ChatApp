import type {
  Attachment,
  Conversation,
  ConversationDetails,
  Message,
  PublicUser,
  SearchResults,
} from "@/lib/types";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    credentials: "same-origin",
    ...init,
    headers:
      init?.body instanceof FormData
        ? init?.headers
        : { "Content-Type": "application/json", ...(init?.headers || {}) },
  });

  let payload: unknown = null;

  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message =
      (payload as { message?: string } | null)?.message ||
      "Something went wrong. Please try again.";

    throw new ApiError(message, response.status);
  }

  return payload as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ user: PublicUser }>("/api/users/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  register: (name: string, email: string, password: string) =>
    request<{ user: PublicUser }>("/api/users/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    }),

  logout: () => request<{ message: string }>("/api/users/logout", { method: "POST" }),

  me: () => request<{ user: PublicUser }>("/api/users/me"),

  updateProfile: (updates: { name?: string; bio?: string; avatar?: string }) =>
    request<{ user: PublicUser }>("/api/users/me", {
      method: "PATCH",
      body: JSON.stringify(updates),
    }),

  users: (query = "") =>
    request<{
      users: (PublicUser & { blocked?: boolean; blockedMe?: boolean })[];
    }>(`/api/users${query ? `?q=${encodeURIComponent(query)}` : ""}`),

  toggleBlock: (userId: string) =>
    request<{ blocked: boolean }>(`/api/users/${userId}/block`, { method: "POST" }),

  conversations: () =>
    request<{ conversations: Conversation[] }>("/api/conversations"),

  conversation: (id: string) =>
    request<ConversationDetails>(`/api/conversations/${id}`),

  createConversation: (participants: string[], name?: string) =>
    request<{ conversation: Conversation }>("/api/conversations", {
      method: "POST",
      body: JSON.stringify({ participants, name }),
    }),

  updateConversation: (
    id: string,
    body:
      | { action: "pin" | "mute" | "clear" | "leave" }
      | { action: "rename"; name: string }
      | { action: "addMembers"; userIds: string[] }
      | { action: "removeMember"; userId: string }
  ) =>
    request<{ conversation?: Conversation; left?: boolean; cleared?: boolean }>(
      `/api/conversations/${id}`,
      { method: "PATCH", body: JSON.stringify(body) }
    ),

  deleteConversation: (id: string, forEveryone = false) =>
    request<{ deleted: boolean }>(
      `/api/conversations/${id}${forEveryone ? "?forEveryone=1" : ""}`,
      { method: "DELETE" }
    ),

  markRead: (id: string) =>
    request<{ read: boolean }>(`/api/conversations/${id}/read`, { method: "POST" }),

  messages: (conversationId: string, before?: string) =>
    request<{ messages: Message[]; hasMore: boolean; blocked: boolean }>(
      `/api/messages?conversationId=${conversationId}${
        before ? `&before=${encodeURIComponent(before)}` : ""
      }`
    ),

  sendMessage: (payload: {
    conversationId: string;
    text?: string;
    attachments?: Attachment[];
    replyTo?: string | null;
    clientId?: string;
  }) =>
    request<{ message: Message }>("/api/messages", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  editMessage: (id: string, text: string) =>
    request<{ message: Message }>(`/api/messages/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ text }),
    }),

  reactToMessage: (id: string, emoji: string) =>
    request<{ message: Message }>(`/api/messages/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ reaction: emoji }),
    }),

  deleteMessage: (id: string) =>
    request<{ message: Message }>(`/api/messages/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ action: "delete" }),
    }),

  search: (query: string) =>
    request<SearchResults>(`/api/search?q=${encodeURIComponent(query)}`),

  upload: async (files: File[]) => {
    const form = new FormData();
    files.forEach((file) => form.append("files", file));

    return request<{ attachments: Attachment[] }>("/api/upload", {
      method: "POST",
      body: form,
    });
  },
};
