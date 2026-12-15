interface Emitter {
  to: (room: string) => { emit: (event: string, payload: unknown) => void };
}

function getIO(): Emitter | null {
  const holder = globalThis as unknown as { __io?: Emitter };
  return holder.__io ?? null;
}

export const conversationRoom = (id: string) => `conversation:${id}`;
export const userRoom = (id: string) => `user:${id}`;

export function emitToRoom(room: string, event: string, payload: unknown) {
  const io = getIO();
  if (!io) return;

  try {
    io.to(room).emit(event, payload);
  } catch (error) {
    console.error("REALTIME EMIT ERROR:", error);
  }
}

export function emitToConversation(
  conversationId: string | { toString(): string },
  event: string,
  payload: unknown
) {
  emitToRoom(conversationRoom(String(conversationId)), event, payload);
}

export function emitToUsers(
  userIds: Array<string | { toString(): string }>,
  event: string,
  payload: unknown
) {
  for (const id of new Set(userIds.map(String))) {
    emitToRoom(userRoom(id), event, payload);
  }
}
