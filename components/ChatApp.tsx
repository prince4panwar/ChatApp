"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import ChatHeader from "@/components/ChatHeader";
import ChatSidebar from "@/components/ChatSidebar";
import ConfirmDialog from "@/components/ConfirmDialog";
import DetailsPanel from "@/components/DetailsPanel";
import MessageInput from "@/components/MessageInput";
import MessageList from "@/components/MessageList";
import NewChatDialog from "@/components/NewChatDialog";
import ProfileDialog from "@/components/ProfileDialog";
import VoiceCallOverlay from "@/components/VoiceCallOverlay";
import { Icon } from "@/components/icons";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api";
import { conversationTitle, otherParticipant } from "@/lib/format";
import { getSocket } from "@/lib/socket";
import { useVoiceCall } from "@/lib/useVoiceCall";
import type {
  Attachment,
  Conversation,
  ConversationDetails,
  Message,
  PublicUser,
  Reaction,
  TypingUser,
} from "@/lib/types";

type MobileView = "list" | "chat";

type Confirmation = {
  type: "delete" | "clear" | "leave" | "block";
  conversation: Conversation;
};

function sortConversations(list: Conversation[]) {
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;

    return (
      new Date(b.lastMessageAt ?? 0).getTime() -
      new Date(a.lastMessageAt ?? 0).getTime()
    );
  });
}

function byCreatedAt(a: Message, b: Message) {
  return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
}

function mergeMessage(list: Message[], incoming: Message) {
  const index = list.findIndex(
    (message) =>
      message._id === incoming._id ||
      (incoming.clientId && message.clientId === incoming.clientId)
  );

  if (index >= 0) {
    const next = [...list];
    next[index] = { ...incoming, pending: false, failed: false };
    return next;
  }

  return [...list, incoming].sort(byCreatedAt);
}

export default function ChatApp({ initialUser }: { initialUser: PublicUser }) {
  const router = useRouter();
  const { toast } = useToast();
  const socket = getSocket();

  const [me, setMe] = useState(initialUser);

  const voiceCall = useVoiceCall({
    socket,
    me,
    onError: (message) => toast(message, "error"),
    onNotice: (message) => toast(message, "info"),
  });
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(true);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [blocked, setBlocked] = useState(false);

  const [online, setOnline] = useState<Set<string>>(new Set());
  const [typingByConversation, setTypingByConversation] = useState<
    Record<string, TypingUser[]>
  >({});
  const [connected, setConnected] = useState(false);

  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [draft, setDraft] = useState("");
  const [draftBeforeEdit, setDraftBeforeEdit] = useState("");

  const [mobileView, setMobileView] = useState<MobileView>("list");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [details, setDetails] = useState<ConversationDetails | null>(null);

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [lightbox, setLightbox] = useState<Attachment | null>(null);

  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const [confirming, setConfirming] = useState(false);

  const activeIdRef = useRef<string | null>(null);
  const meRef = useRef(me);
  const conversationsRef = useRef(conversations);
  const messagesRef = useRef(messages);
  const replyToRef = useRef<Message | null>(null);
  const typingTimers = useRef<Record<string, number>>({});

  useEffect(() => {
    meRef.current = me;
  }, [me]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    replyToRef.current = replyTo;
  }, [replyTo]);

  const activeConversation = useMemo(
    () => conversations.find((conversation) => conversation._id === activeId) ?? null,
    [conversations, activeId]
  );

  // ==========================================
  // Data loading
  // ==========================================

  const refreshConversations = useCallback(
    async (silent = false) => {
      try {
        const { conversations: data } = await api.conversations();
        setConversations(sortConversations(data));
      } catch {
        if (!silent) toast("Couldn't refresh conversations", "error");
      } finally {
        setLoadingConversations(false);
      }
    },
    [toast]
  );

  const refreshDetails = useCallback(async (conversationId: string) => {
    try {
      const data = await api.conversation(conversationId);
      setDetails(data);
    } catch {
      setDetails(null);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    api
      .conversations()
      .then(({ conversations: data }) => {
        if (!cancelled) setConversations(sortConversations(data));
      })
      .catch(() => {
        if (!cancelled) toast("Couldn't load conversations", "error");
      })
      .finally(() => {
        if (!cancelled) setLoadingConversations(false);
      });

    return () => {
      cancelled = true;
    };
  }, [toast]);

  const markRead = useCallback(async (conversationId: string) => {
    setConversations((current) =>
      current.map((conversation) =>
        conversation._id === conversationId
          ? { ...conversation, unreadCount: 0 }
          : conversation
      )
    );

    try {
      await api.markRead(conversationId);
    } catch {
      // Reading state retries on the next open.
    }
  }, []);

  const upsertConversation = useCallback((conversation: Conversation) => {
    setConversations((current) =>
      sortConversations(
        current.some((item) => item._id === conversation._id)
          ? current.map((item) =>
              item._id === conversation._id ? { ...item, ...conversation } : item
            )
          : [conversation, ...current]
      )
    );
  }, []);

  const openConversation = useCallback(
    async (conversation: Conversation) => {
      setActiveId(conversation._id);
      activeIdRef.current = conversation._id;
      setMobileView("chat");
      setDetailsOpen(false);
      setDetails(null);
      setReplyTo(null);
      setEditing(null);
      setDraft("");
      setDraftBeforeEdit("");
      setMessages([]);
      setHasMore(false);
      setBlocked(conversation.blocked);
      setLoadingMessages(true);
      setLoadingOlder(false);

      socket.emit("conversation:join", { conversationId: conversation._id });

      try {
        const response = await api.messages(conversation._id);

        if (activeIdRef.current !== conversation._id) return;

        setMessages(response.messages);
        setHasMore(response.hasMore);
        setBlocked(response.blocked);

        void markRead(conversation._id);
      } catch {
        toast("Couldn't load this conversation", "error");
      } finally {
        setLoadingMessages(false);
      }
    },
    [markRead, socket, toast]
  );

  const selectConversation = useCallback(
    (conversation: Conversation) => {
      upsertConversation(conversation);
      void openConversation(conversation);
    },
    [openConversation, upsertConversation]
  );

  const closeConversation = useCallback(() => {
    if (activeIdRef.current) {
      socket.emit("conversation:leave", { conversationId: activeIdRef.current });
    }

    setActiveId(null);
    activeIdRef.current = null;
    setMessages([]);
    setDetailsOpen(false);
    setDetails(null);
    setEditing(null);
    setReplyTo(null);
    setDraft("");
    setDraftBeforeEdit("");
    setMobileView("list");
  }, [socket]);

  const loadOlder = useCallback(async () => {
    const conversationId = activeIdRef.current;
    const oldest = messagesRef.current[0];

    if (!conversationId || !oldest || loadingOlder) return;

    setLoadingOlder(true);

    try {
      const response = await api.messages(conversationId, oldest.createdAt);

      setMessages((current) => {
        const existing = new Set(current.map((message) => message._id));
        const older = response.messages.filter(
          (message) => !existing.has(message._id)
        );

        return [...older, ...current];
      });
      setHasMore(response.hasMore);
    } catch {
      toast("Couldn't load earlier messages", "error");
    } finally {
      setLoadingOlder(false);
    }
  }, [loadingOlder, toast]);

  // ==========================================
  // Realtime
  // ==========================================

  useEffect(() => {
    socket.connect();

    const handleConnect = () => {
      setConnected(true);
      void refreshConversations(true);

      const conversationId = activeIdRef.current;

      if (!conversationId) return;

      api
        .messages(conversationId)
        .then((response) => {
          setMessages((current) => {
            const map = new Map(current.map((message) => [message._id, message]));
            response.messages.forEach((message) => map.set(message._id, message));

            return [...map.values()].sort(byCreatedAt);
          });
          setHasMore(response.hasMore);
        })
        .catch(() => {});
    };

    const handleDisconnect = () => setConnected(false);
    const handleConnectError = () => setConnected(false);

    const handlePresenceList = (ids: string[]) => setOnline(new Set(ids));

    const handlePresence = (payload: {
      userId: string;
      isOnline: boolean;
    }) => {
      setOnline((current) => {
        const next = new Set(current);

        if (payload.isOnline) next.add(payload.userId);
        else next.delete(payload.userId);

        return next;
      });
    };

    const handleMessageNew = (message: Message) => {
      const active = activeIdRef.current;
      const isMine = message.senderId?._id === meRef.current._id;
      const known = conversationsRef.current.some(
        (conversation) => conversation._id === message.conversationId
      );

      if (!known) void refreshConversations(true);

      setConversations((current) =>
        sortConversations(
          current.map((conversation) => {
            if (conversation._id !== message.conversationId) return conversation;

            const preview = message.deleted
              ? ""
              : message.text ||
                (message.type === "image" ? "Photo" : "Attachment");

            const viewing =
              active === message.conversationId &&
              document.visibilityState === "visible";

            return {
              ...conversation,
              lastMessage: preview,
              lastMessageAt: message.createdAt,
              lastMessageSenderId: message.senderId?._id ?? null,
              lastMessageType: message.type,
              unreadCount: isMine
                ? conversation.unreadCount
                : viewing
                  ? 0
                  : conversation.unreadCount + 1,
            };
          })
        )
      );

      if (!isMine && message.conversationId !== active) {
        const conversation = conversationsRef.current.find(
          (item) => item._id === message.conversationId
        );

        if (!conversation?.muted) {
          const sender = message.senderId?.name || "Someone";
          const preview =
            message.text ||
            (message.type === "image" ? "sent a photo" : "sent a file");

          toast(`${sender}: ${preview}`, "info");
        }
      }

      if (message.conversationId !== active) return;

      setMessages((current) => mergeMessage(current, message));

      if (!isMine) {
        socket.emit("message:delivered", {
          conversationId: message.conversationId,
          messageIds: [message._id],
        });

        if (document.visibilityState === "visible") {
          void markRead(message.conversationId);
        }
      }
    };

    const handleMessageUpdate = (message: Message) => {
      if (message.conversationId !== activeIdRef.current) return;
      setMessages((current) => mergeMessage(current, message));
    };

    const handleReceiptRead = (payload: {
      conversationId: string;
      userId: string;
    }) => {
      if (
        payload.conversationId !== activeIdRef.current ||
        payload.userId === meRef.current._id
      ) {
        return;
      }

      setMessages((current) =>
        current.map((message) => {
          if (
            message.senderId?._id !== meRef.current._id ||
            message.readBy.includes(payload.userId)
          ) {
            return message;
          }

          return {
            ...message,
            readBy: [...message.readBy, payload.userId],
            deliveredTo: message.deliveredTo.includes(payload.userId)
              ? message.deliveredTo
              : [...message.deliveredTo, payload.userId],
          };
        })
      );
    };

    const handleReceiptDelivered = (payload: {
      conversationId: string;
      userId: string;
      messageIds: string[];
    }) => {
      if (
        payload.conversationId !== activeIdRef.current ||
        payload.userId === meRef.current._id
      ) {
        return;
      }

      const ids = new Set(payload.messageIds);

      setMessages((current) =>
        current.map((message) =>
          ids.has(message._id) && !message.deliveredTo.includes(payload.userId)
            ? { ...message, deliveredTo: [...message.deliveredTo, payload.userId] }
            : message
        )
      );
    };

    const handleTyping = (payload: {
      conversationId: string;
      userId: string;
      name: string;
      typing: boolean;
    }) => {
      if (payload.userId === meRef.current._id) return;

      const key = `${payload.conversationId}:${payload.userId}`;

      if (typingTimers.current[key]) {
        window.clearTimeout(typingTimers.current[key]);
        delete typingTimers.current[key];
      }

      setTypingByConversation((current) => {
        const others = (current[payload.conversationId] ?? []).filter(
          (user) => user.userId !== payload.userId
        );

        return {
          ...current,
          [payload.conversationId]: payload.typing
            ? [...others, { userId: payload.userId, name: payload.name, at: Date.now() }]
            : others,
        };
      });

      if (payload.typing) {
        typingTimers.current[key] = window.setTimeout(() => {
          setTypingByConversation((current) => ({
            ...current,
            [payload.conversationId]: (current[payload.conversationId] ?? []).filter(
              (user) => user.userId !== payload.userId
            ),
          }));

          delete typingTimers.current[key];
        }, 4500);
      }
    };

    const handleConversationRefresh = () => {
      void refreshConversations(true);

      if (activeIdRef.current) void refreshDetails(activeIdRef.current);
    };

    const handleConversationNew = () => {
      void refreshConversations(true);
    };

    const handleConversationGone = (payload: { conversationId: string }) => {
      setConversations((current) =>
        current.filter((conversation) => conversation._id !== payload.conversationId)
      );

      if (activeIdRef.current === payload.conversationId) closeConversation();
    };

    const handleAuthRequired = () => {
      router.replace("/login");
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);
    socket.on("presence:list", handlePresenceList);
    socket.on("presence:update", handlePresence);
    socket.on("message:new", handleMessageNew);
    socket.on("message:update", handleMessageUpdate);
    socket.on("receipt:read", handleReceiptRead);
    socket.on("receipt:delivered", handleReceiptDelivered);
    socket.on("typing", handleTyping);
    socket.on("conversation:refresh", handleConversationRefresh);
    socket.on("conversation:new", handleConversationNew);
    socket.on("conversation:deleted", handleConversationGone);
    socket.on("conversation:removed", handleConversationGone);
    socket.on("auth:required", handleAuthRequired);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectError);
      socket.off("presence:list", handlePresenceList);
      socket.off("presence:update", handlePresence);
      socket.off("message:new", handleMessageNew);
      socket.off("message:update", handleMessageUpdate);
      socket.off("receipt:read", handleReceiptRead);
      socket.off("receipt:delivered", handleReceiptDelivered);
      socket.off("typing", handleTyping);
      socket.off("conversation:refresh", handleConversationRefresh);
      socket.off("conversation:new", handleConversationNew);
      socket.off("conversation:deleted", handleConversationGone);
      socket.off("conversation:removed", handleConversationGone);
      socket.off("auth:required", handleAuthRequired);

      Object.values(typingTimers.current).forEach((timer) =>
        window.clearTimeout(timer)
      );
      typingTimers.current = {};

      socket.disconnect();
    };
  }, [
    closeConversation,
    markRead,
    refreshConversations,
    refreshDetails,
    router,
    socket,
    toast,
  ]);

  // Mark conversation read again when the tab regains focus.
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && activeIdRef.current) {
        void markRead(activeIdRef.current);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () =>
      document.removeEventListener("visibilitychange", handleVisibility);
  }, [markRead]);

  // Unread badge in the document title.
  useEffect(() => {
    const total = conversations.reduce(
      (sum, conversation) =>
        sum + (conversation.muted ? 0 : conversation.unreadCount),
      0
    );

    document.title = total ? `(${total}) Relay` : "Relay — Messaging";
  }, [conversations]);

  // ==========================================
  // Details panel data
  // ==========================================

  useEffect(() => {
    if (!detailsOpen || !activeId) return;

    let cancelled = false;

    api
      .conversation(activeId)
      .then((data) => {
        if (!cancelled) setDetails(data);
      })
      .catch(() => {
        if (!cancelled) toast("Couldn't load conversation details", "error");
      });

    return () => {
      cancelled = true;
    };
  }, [detailsOpen, activeId, toast]);

  // ==========================================
  // Message actions
  // ==========================================

  const sendMessage = useCallback(
    async ({
      text,
      attachments,
    }: {
      text: string;
      attachments: Attachment[];
    }) => {
      const conversationId = activeIdRef.current;
      if (!conversationId) return;

      const clientId = `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const type = attachments.length
        ? attachments.every((attachment) => attachment.kind === "image")
          ? "image"
          : "file"
        : "text";

      const reply = replyToRef.current;

      const optimistic: Message = {
        _id: clientId,
        conversationId,
        senderId: meRef.current,
        text,
        type,
        attachments,
        replyTo: reply
          ? {
              _id: reply._id,
              text: reply.text,
              type: reply.type,
              deleted: reply.deleted,
              createdAt: reply.createdAt,
              senderId: reply.senderId,
            }
          : null,
        reactions: [],
        readBy: [meRef.current._id],
        deliveredTo: [meRef.current._id],
        deleted: false,
        createdAt: new Date().toISOString(),
        clientId,
        pending: true,
      };

      setMessages((current) => [...current, optimistic]);
      setReplyTo(null);
      replyToRef.current = null;

      try {
        const { message } = await api.sendMessage({
          conversationId,
          text,
          attachments,
          replyTo: reply?._id ?? null,
          clientId,
        });

        setMessages((current) => mergeMessage(current, message));

        setConversations((current) =>
          sortConversations(
            current.map((conversation) =>
              conversation._id === conversationId
                ? {
                    ...conversation,
                    lastMessage: text || (type === "image" ? "Photo" : "Attachment"),
                    lastMessageAt: message.createdAt,
                    lastMessageSenderId: meRef.current._id,
                    lastMessageType: type,
                  }
                : conversation
            )
          )
        );
      } catch (error) {
        setMessages((current) =>
          current.map((message) =>
            message._id === clientId
              ? { ...message, pending: false, failed: true }
              : message
          )
        );

        toast(
          error instanceof Error ? error.message : "Message failed to send",
          "error"
        );
      }
    },
    [toast]
  );

  const retryMessage = useCallback(
    async (message: Message) => {
      setMessages((current) =>
        current.map((item) =>
          item._id === message._id ? { ...item, pending: true, failed: false } : item
        )
      );

      try {
        const { message: saved } = await api.sendMessage({
          conversationId: message.conversationId,
          text: message.text,
          attachments: message.attachments,
          replyTo: message.replyTo?._id ?? null,
          clientId: message.clientId,
        });

        setMessages((current) =>
          mergeMessage(
            current.filter((item) => item._id !== message._id),
            saved
          )
        );
      } catch {
        setMessages((current) =>
          current.map((item) =>
            item._id === message._id
              ? { ...item, pending: false, failed: true }
              : item
          )
        );

        toast("Still couldn't send that message", "error");
      }
    },
    [toast]
  );

  const submitEdit = useCallback(
    async (text: string) => {
      const target = editing;
      if (!target) return;

      setEditing(null);
      setDraft("");
      setDraftBeforeEdit("");
      setMessages((current) =>
        current.map((message) =>
          message._id === target._id
            ? { ...message, text, editedAt: new Date().toISOString() }
            : message
        )
      );

      try {
        const { message } = await api.editMessage(target._id, text);
        setMessages((current) => mergeMessage(current, message));
      } catch (error) {
        setMessages((current) =>
          current.map((message) =>
            message._id === target._id ? target : message
          )
        );

        toast(
          error instanceof Error ? error.message : "Couldn't edit the message",
          "error"
        );
      }
    },
    [editing, toast]
  );

  const toggleReaction = useCallback(
    async (message: Message, emoji: string) => {
      setMessages((current) =>
        current.map((item) => {
          if (item._id !== message._id) return item;

          const reactions: Reaction[] = (item.reactions ?? []).map((reaction) => ({
            emoji: reaction.emoji,
            users: [...reaction.users],
          }));

          const existing = reactions.find((reaction) => reaction.emoji === emoji);

          if (existing) {
            existing.users = existing.users.includes(meRef.current._id)
              ? existing.users.filter((id) => id !== meRef.current._id)
              : [...existing.users, meRef.current._id];
          } else {
            reactions.push({ emoji, users: [meRef.current._id] });
          }

          return {
            ...item,
            reactions: reactions.filter((reaction) => reaction.users.length > 0),
          };
        })
      );

      try {
        const { message: updated } = await api.reactToMessage(message._id, emoji);
        setMessages((current) => mergeMessage(current, updated));
      } catch {
        setMessages((current) =>
          current.map((item) => (item._id === message._id ? message : item))
        );

        toast("Couldn't update the reaction", "error");
      }
    },
    [toast]
  );

  const deleteMessage = useCallback(
    async (message: Message) => {
      try {
        const { message: updated } = await api.deleteMessage(message._id);
        setMessages((current) => mergeMessage(current, updated));
        toast("Message deleted", "success");
      } catch (error) {
        toast(
          error instanceof Error ? error.message : "Couldn't delete the message",
          "error"
        );
      }
    },
    [toast]
  );

  const copyMessage = useCallback(
    async (message: Message) => {
      try {
        await navigator.clipboard.writeText(message.text);
        toast("Copied to clipboard", "success");
      } catch {
        toast("Couldn't copy the message", "error");
      }
    },
    [toast]
  );

  const startEdit = useCallback(
    (message: Message) => {
      setReplyTo(null);
      setDraftBeforeEdit(draft);
      setDraft(message.text);
      setEditing(message);
    },
    [draft]
  );

  const cancelEdit = useCallback(() => {
    setEditing(null);
    setDraft(draftBeforeEdit);
    setDraftBeforeEdit("");
  }, [draftBeforeEdit]);

  const emitTyping = useCallback(
    (typing: boolean) => {
      const conversationId = activeIdRef.current;
      if (!conversationId) return;

      socket.emit(typing ? "typing:start" : "typing:stop", { conversationId });
    },
    [socket]
  );

  // ==========================================
  // Conversation actions
  // ==========================================

  const togglePin = useCallback(
    async (conversation: Conversation) => {
      setConversations((current) =>
        sortConversations(
          current.map((item) =>
            item._id === conversation._id
              ? { ...item, pinned: !item.pinned }
              : item
          )
        )
      );

      try {
        await api.updateConversation(conversation._id, { action: "pin" });
      } catch {
        toast("Couldn't update pin", "error");
        void refreshConversations(true);
      }
    },
    [refreshConversations, toast]
  );

  const toggleMute = useCallback(
    async (conversation: Conversation) => {
      setConversations((current) =>
        current.map((item) =>
          item._id === conversation._id ? { ...item, muted: !item.muted } : item
        )
      );

      try {
        await api.updateConversation(conversation._id, { action: "mute" });
      } catch {
        toast("Couldn't update notifications", "error");
        void refreshConversations(true);
      }
    },
    [refreshConversations, toast]
  );

  const runConfirm = useCallback(async () => {
    if (!confirm) return;

    const { type, conversation } = confirm;
    setConfirming(true);

    try {
      if (type === "delete") {
        await api.deleteConversation(
          conversation._id,
          conversation.isGroup &&
            conversation.admins.includes(meRef.current._id)
        );

        setConversations((current) =>
          current.filter((item) => item._id !== conversation._id)
        );

        if (activeIdRef.current === conversation._id) closeConversation();

        toast("Conversation deleted", "success");
      } else if (type === "clear") {
        await api.updateConversation(conversation._id, { action: "clear" });

        if (activeIdRef.current === conversation._id) setMessages([]);

        setConversations((current) =>
          current.map((item) =>
            item._id === conversation._id
              ? { ...item, lastMessage: "", unreadCount: 0 }
              : item
          )
        );

        toast("Chat history cleared", "success");
      } else if (type === "leave") {
        await api.updateConversation(conversation._id, { action: "leave" });

        setConversations((current) =>
          current.filter((item) => item._id !== conversation._id)
        );

        if (activeIdRef.current === conversation._id) closeConversation();

        toast("You left the group", "success");
      } else if (type === "block") {
        const other = otherParticipant(conversation, meRef.current._id);

        if (other) {
          const { blocked: nowBlocked } = await api.toggleBlock(other._id);

          setBlocked(nowBlocked);
          setConversations((current) =>
            current.map((item) =>
              item._id === conversation._id
                ? { ...item, blocked: nowBlocked }
                : item
            )
          );

          toast(nowBlocked ? "Person blocked" : "Person unblocked", "success");
        }
      }
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "That action couldn't be completed",
        "error"
      );
    } finally {
      setConfirming(false);
      setConfirm(null);
    }
  }, [closeConversation, confirm, toast]);

  const requestBlockToggle = useCallback(() => {
    if (!activeConversation) return;
    setConfirm({ type: "block", conversation: activeConversation });
  }, [activeConversation]);

  const startWithUser = useCallback(
    async (user: PublicUser) => {
      try {
        const { conversation } = await api.createConversation([user._id]);
        upsertConversation(conversation);
        await openConversation(conversation);
      } catch (error) {
        toast(
          error instanceof Error ? error.message : "Couldn't start a conversation",
          "error"
        );
      }
    },
    [openConversation, toast, upsertConversation]
  );

  const renameGroup = useCallback(
    async (name: string) => {
      if (!activeConversation) return;

      try {
        await api.updateConversation(activeConversation._id, {
          action: "rename",
          name,
        });

        setConversations((current) =>
          current.map((item) =>
            item._id === activeConversation._id ? { ...item, name } : item
          )
        );
        setDetails((current) =>
          current
            ? { ...current, conversation: { ...current.conversation, name } }
            : current
        );

        toast("Group renamed", "success");
      } catch (error) {
        toast(
          error instanceof Error ? error.message : "Couldn't rename the group",
          "error"
        );
      }
    },
    [activeConversation, toast]
  );

  const removeMember = useCallback(
    async (userId: string) => {
      if (!activeConversation) return;

      try {
        await api.updateConversation(activeConversation._id, {
          action: "removeMember",
          userId,
        });

        await refreshDetails(activeConversation._id);
        await refreshConversations(true);
        toast("Member removed", "success");
      } catch (error) {
        toast(
          error instanceof Error ? error.message : "Couldn't remove that member",
          "error"
        );
      }
    },
    [activeConversation, refreshConversations, refreshDetails, toast]
  );

  const handleLogout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Signing out locally still ends the session view.
    }

    socket.disconnect();
    router.replace("/login");
    router.refresh();
  }, [router, socket]);

  const typingNames = useMemo(() => {
    if (!activeId) return [];

    // Stale entries are removed by the socket timers, so no clock read here.
    return (typingByConversation[activeId] ?? []).map((user) => user.name);
  }, [activeId, typingByConversation]);

  const confirmCopy = useMemo(() => {
    if (!confirm) {
      return { title: "", description: "", label: "Confirm" };
    }

    const title = confirm.conversation.isGroup
      ? confirm.conversation.name || "group chat"
      : otherParticipant(confirm.conversation, me._id)?.name || "this person";

    if (confirm.type === "delete") {
      return {
        title: "Delete conversation?",
        description: `This removes the conversation with ${title} from your inbox on this account.`,
        label: "Delete",
      };
    }

    if (confirm.type === "clear") {
      return {
        title: "Clear chat history?",
        description:
          "All messages in this conversation will be cleared for you. Others keep their copy.",
        label: "Clear chat",
      };
    }

    if (confirm.type === "leave") {
      return {
        title: "Leave group?",
        description: `You'll stop receiving messages from ${title}.`,
        label: "Leave group",
      };
    }

    return {
      title: blocked ? "Unblock this person?" : "Block this person?",
      description: blocked
        ? `You'll be able to exchange messages with ${title} again.`
        : `${title} won't be able to message you, and you won't message them.`,
      label: blocked ? "Unblock" : "Block",
    };
  }, [blocked, confirm, me._id]);

  return (
    <main className="flex h-[100dvh] w-full overflow-hidden bg-canvas text-ink">
      <aside
        className={`h-full w-full shrink-0 border-r border-line bg-surface md:w-[300px] lg:w-[336px] xl:w-[356px] ${
          mobileView === "chat" ? "hidden md:block" : "block"
        }`}
      >
        <ChatSidebar
          me={me}
          conversations={conversations}
          loading={loadingConversations}
          activeId={activeId}
          online={online}
          typingByConversation={typingByConversation}
          connected={connected}
          onSelect={selectConversation}
          onNewChat={() => setNewChatOpen(true)}
          onStartWithUser={(user) => void startWithUser(user)}
          onOpenProfile={() => setProfileOpen(true)}
          onLogout={() => void handleLogout()}
          onTogglePin={(conversation) => void togglePin(conversation)}
          onToggleMute={(conversation) => void toggleMute(conversation)}
          onDeleteConversation={(conversation) =>
            setConfirm({ type: "delete", conversation })
          }
        />
      </aside>

      <section
        className={`h-full min-w-0 flex-1 flex-col ${
          mobileView === "chat" ? "flex" : "hidden md:flex"
        }`}
      >
        {activeConversation ? (
          <>
            <ChatHeader
              conversation={activeConversation}
              currentUserId={me._id}
              online={
                activeConversation.isGroup
                  ? activeConversation.participants.some(
                      (participant) =>
                        participant._id !== me._id && online.has(participant._id)
                    )
                  : Boolean(
                      otherParticipant(activeConversation, me._id) &&
                        online.has(otherParticipant(activeConversation, me._id)!._id)
                    )
              }
              typingNames={typingNames}
              detailsOpen={detailsOpen}
              blocked={blocked}
              onBack={() => setMobileView("list")}
              onToggleDetails={() => setDetailsOpen((open) => !open)}
              onStartCall={
                !activeConversation.isGroup
                  ? () => {
                      const other = otherParticipant(activeConversation, me._id);
                      if (other) void voiceCall.startCall(activeConversation, other);
                    }
                  : undefined
              }
              onTogglePin={() => void togglePin(activeConversation)}
              onToggleMute={() => void toggleMute(activeConversation)}
              onClearChat={() => setConfirm({ type: "clear", conversation: activeConversation })}
              onDeleteConversation={() =>
                setConfirm({ type: "delete", conversation: activeConversation })
              }
              onLeaveGroup={() =>
                setConfirm({ type: "leave", conversation: activeConversation })
              }
              onBlock={requestBlockToggle}
            />

            {!connected ? (
              <div className="flex shrink-0 items-center justify-center gap-2 border-b border-line bg-warning/10 px-3 py-1.5 text-[11.5px] font-medium text-warning">
                <Icon name="wifi-off" size={13} />
                Reconnecting — new messages will sync when you&apos;re back online.
              </div>
            ) : null}

            <MessageList
              conversation={activeConversation}
              messages={messages}
              currentUserId={me._id}
              typingNames={typingNames}
              loading={loadingMessages}
              loadingOlder={loadingOlder}
              hasMore={hasMore}
              blocked={blocked}
              onLoadOlder={() => void loadOlder()}
              onReply={(message) => {
                setEditing(null);
                setReplyTo(message);
              }}
              onEdit={startEdit}
              onDelete={(message) => void deleteMessage(message)}
              onReact={(message, emoji) => void toggleReaction(message, emoji)}
              onRetry={(message) => void retryMessage(message)}
              onOpenImage={setLightbox}
              onCopy={(message) => void copyMessage(message)}
            />

            <MessageInput
              key={activeConversation._id}
              conversationTitle={conversationTitle(activeConversation, me._id)}
              value={draft}
              onValueChange={setDraft}
              blocked={blocked}
              replyTo={replyTo}
              editing={editing}
              onCancelReply={() => setReplyTo(null)}
              onCancelEdit={cancelEdit}
              onSend={sendMessage}
              onSubmitEdit={submitEdit}
              onTyping={emitTyping}
            />
          </>
        ) : (
          <div className="chat-surface flex h-full flex-col items-center justify-center px-6 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-2xl border border-line bg-surface text-accent shadow-panel">
              <Icon name="message" size={24} />
            </span>

            <h2 className="mt-4 text-[17px] font-semibold text-ink">
              Your messages
            </h2>

            <p className="mt-1.5 max-w-xs text-[13px] leading-relaxed text-ink-muted">
              Select a conversation from the sidebar, or start a new one to begin
              messaging.
            </p>

            <button
              type="button"
              onClick={() => setNewChatOpen(true)}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-accent-hover"
            >
              <Icon name="plus" size={15} />
              New conversation
            </button>
          </div>
        )}
      </section>

      {detailsOpen && activeConversation ? (
        <aside className="fixed inset-0 z-40 h-full w-full bg-surface xl:static xl:z-auto xl:w-[324px] xl:shrink-0 xl:border-l xl:border-line">
          <DetailsPanel
            key={activeConversation._id}
            conversation={activeConversation}
            details={details}
            loading={!details || details.conversation._id !== activeConversation._id}
            currentUserId={me._id}
            online={online}
            blocked={blocked}
            isAdmin={
              activeConversation.isGroup &&
              activeConversation.admins.includes(me._id)
            }
            onClose={() => setDetailsOpen(false)}
            onTogglePin={() => void togglePin(activeConversation)}
            onToggleMute={() => void toggleMute(activeConversation)}
            onBlock={requestBlockToggle}
            onClearChat={() =>
              setConfirm({ type: "clear", conversation: activeConversation })
            }
            onDeleteConversation={() =>
              setConfirm({ type: "delete", conversation: activeConversation })
            }
            onLeaveGroup={() =>
              setConfirm({ type: "leave", conversation: activeConversation })
            }
            onRename={renameGroup}
            onAddMembers={() => setMembersOpen(true)}
            onRemoveMember={(userId) => void removeMember(userId)}
            onOpenImage={setLightbox}
          />
        </aside>
      ) : null}

      <NewChatDialog
        key={`new-chat-${newChatOpen}`}
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        onCreated={(conversation) => {
          upsertConversation(conversation);
          void openConversation(conversation);
        }}
      />

      <NewChatDialog
        key={`members-${membersOpen}-${activeId ?? "none"}`}
        open={membersOpen}
        mode="members"
        conversation={activeConversation}
        onClose={() => setMembersOpen(false)}
        onCreated={() => {}}
        onMembersAdded={() => {
          if (activeConversation) void refreshDetails(activeConversation._id);
          void refreshConversations(true);
        }}
      />

      <ProfileDialog
        key={`profile-${profileOpen}`}
        open={profileOpen}
        me={me}
        onClose={() => setProfileOpen(false)}
        onUpdated={(user) => {
          setMe(user);
          void refreshConversations(true);
        }}
      />

      <VoiceCallOverlay
        call={voiceCall.call}
        remoteStream={voiceCall.remoteStream}
        onAccept={() => void voiceCall.acceptCall()}
        onDecline={voiceCall.declineCall}
        onEnd={voiceCall.endCall}
        onToggleMute={voiceCall.toggleMute}
      />

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirmCopy.title}
        description={confirmCopy.description}
        confirmLabel={confirmCopy.label}
        loading={confirming}
        onConfirm={() => void runConfirm()}
        onClose={() => setConfirm(null)}
      />

      {lightbox ? (
        <div
          className="animate-fade fixed inset-0 z-[90] flex items-center justify-center bg-black/85 p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Image preview: ${lightbox.name}`}
          onClick={() => setLightbox(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightbox.url}
            alt={lightbox.name}
            className="max-h-full max-w-full rounded-xl object-contain"
          />

          <div className="absolute right-4 top-4 flex gap-2">
            <a
              href={lightbox.url}
              download={lightbox.name}
              onClick={(event) => event.stopPropagation()}
              className="rounded-lg bg-white/10 p-2 text-white transition hover:bg-white/20"
              aria-label="Download image"
            >
              <Icon name="download" size={18} />
            </a>

            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label="Close image preview"
              className="rounded-lg bg-white/10 p-2 text-white transition hover:bg-white/20"
            >
              <Icon name="x" size={18} />
            </button>
          </div>
        </div>
      ) : null}
    </main>
  );
}
