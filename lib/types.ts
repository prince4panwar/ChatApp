export interface PublicUser {
  _id: string;
  name: string;
  email: string;
  avatar?: string;
  bio?: string;
  isOnline?: boolean;
  lastSeen?: string | null;
}

export interface Attachment {
  url: string;
  name: string;
  size: number;
  mime: string;
  kind: "image" | "file";
}

export interface Reaction {
  emoji: string;
  users: string[];
}

export interface MessagePreview {
  _id: string;
  text: string;
  type: MessageType;
  deleted?: boolean;
  createdAt: string;
  senderId?: PublicUser | null;
}

export type MessageType = "text" | "image" | "file";

export interface Message {
  _id: string;
  conversationId: string;
  senderId: PublicUser;
  text: string;
  type: MessageType;
  attachments: Attachment[];
  replyTo?: MessagePreview | null;
  reactions: Reaction[];
  readBy: string[];
  deliveredTo: string[];
  editedAt?: string | null;
  deleted: boolean;
  createdAt: string;
  updatedAt?: string;
  clientId?: string;
  pending?: boolean;
  failed?: boolean;
}

export interface Conversation {
  _id: string;
  participants: PublicUser[];
  admins: string[];
  isGroup: boolean;
  name: string;
  avatar: string;
  description?: string;
  createdBy?: string | null;
  lastMessage: string;
  lastMessageSenderId?: string | null;
  lastMessageType: MessageType;
  lastMessageAt?: string | null;
  unreadCount: number;
  pinned: boolean;
  muted: boolean;
  blocked: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface ConversationDetails {
  conversation: Conversation;
  media: Message[];
  files: Message[];
  links: { url: string; messageId: string; createdAt: string }[];
}

export interface SearchResults {
  users: PublicUser[];
  conversations: Conversation[];
  messages: (Message & { conversation?: Conversation | null })[];
}

export interface TypingUser {
  userId: string;
  name: string;
  at: number;
}
