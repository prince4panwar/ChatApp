import mongoose from "mongoose";

import Conversation from "@/models/Conversation";
import User from "@/models/User";

export async function loadConversationForUser(
  conversationId: string,
  userId: string
) {
  if (!mongoose.Types.ObjectId.isValid(conversationId)) return null;

  const conversation = await Conversation.findById(conversationId);
  if (!conversation) return null;

  const isMember = conversation.participants.some(
    (participant) => String(participant) === String(userId)
  );

  return isMember ? conversation : null;
}

export function isGroupAdmin(
  conversation: { admins?: unknown[] } | null,
  userId: string
) {
  return Boolean(
    conversation?.admins?.some((admin) => String(admin) === String(userId))
  );
}

/**
 * Returns a human readable reason when the two people in a direct chat are not
 * allowed to exchange messages, otherwise null.
 */
export async function directMessageBlockReason(
  conversation: { isGroup?: boolean; participants: unknown[] },
  userId: string
): Promise<string | null> {
  if (conversation.isGroup) return null;
  if (conversation.participants.length !== 2) return null;

  const otherId = conversation.participants
    .map(String)
    .find((id) => id !== String(userId));

  if (!otherId) return null;

  const [me, other] = await Promise.all([
    User.findById(userId).select("blockedUsers"),
    User.findById(otherId).select("blockedUsers"),
  ]);

  const iBlocked = (me?.blockedUsers ?? []).some((id) => String(id) === otherId);
  const theyBlocked = (other?.blockedUsers ?? []).some(
    (id) => String(id) === String(userId)
  );

  if (iBlocked) return "You blocked this person. Unblock them to send messages.";
  if (theyBlocked) return "You can't send messages to this person.";

  return null;
}
