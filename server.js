const { createServer } = require("http");
const next = require("next");
const { Server } = require("socket.io");
const crypto = require("crypto");
const mongoose = require("mongoose");

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME || "127.0.0.1";
const configuredPort = Number(process.env.PORT);
const port = Number.isFinite(configuredPort) && configuredPort > 0 ? configuredPort : 3000;

const SESSION_COOKIE = "chat_session";

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

// ==========================================
// Session helpers (mirrors lib/auth.ts)
// ==========================================

function sessionSecret() {
  return process.env.SESSION_SECRET || "relay-development-session-secret";
}

function parseCookies(header = "") {
  const cookies = {};

  header.split(";").forEach((part) => {
    const index = part.indexOf("=");
    if (index < 0) return;

    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();

    if (key) cookies[key] = decodeURIComponent(value);
  });

  return cookies;
}

function verifyToken(token) {
  if (!token) return null;

  const [payload, signature] = String(token).split(".");
  if (!payload || !signature) return null;

  const expected = crypto
    .createHmac("sha256", sessionSecret())
    .update(payload)
    .digest("base64url");

  const a = Buffer.from(signature);
  const b = Buffer.from(expected);

  if (a.length !== b.length) return null;
  if (!crypto.timingSafeEqual(a, b)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!data.sub) return null;
    if (data.exp && Date.now() > data.exp) return null;
    return data.sub;
  } catch {
    return null;
  }
}

// ==========================================
// Database (shared mongoose singleton)
// ==========================================

let connectPromise = null;

async function getDb() {
  if (mongoose.connection.readyState === 1) return mongoose.connection.db;
  if (!process.env.MONGODB_URI) return null;

  if (!connectPromise) {
    connectPromise = mongoose
      .connect(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 15000,
        connectTimeoutMS: 15000,
        family: 4,
      })
      .then((instance) => instance.connection.db)
      .catch((error) => {
        connectPromise = null;
        console.error("SOCKET DB ERROR:", error.message);
        return null;
      });
  }

  return connectPromise;
}

// ==========================================
// Presence
// ==========================================

const connections = new Map();

// Active or ringing calls: userId -> peer userId
const activeCalls = new Map();
const callTimers = new Map();
const CALL_RING_TIMEOUT_MS = 45000;

function clearCallTimer(userId) {
  const timer = callTimers.get(userId);

  if (timer) {
    clearTimeout(timer);
    callTimers.delete(userId);
  }
}

function removeActiveCall(userId, peerId) {
  activeCalls.delete(userId);
  activeCalls.delete(peerId);
  clearCallTimer(userId);
  clearCallTimer(peerId);
}

function onlineUserIds() {
  return [...connections.keys()];
}

function addConnection(userId, socketId) {
  const set = connections.get(userId) || new Set();
  set.add(socketId);
  connections.set(userId, set);
  return set.size === 1;
}

function removeConnection(userId, socketId) {
  const set = connections.get(userId);
  if (!set) return true;

  set.delete(socketId);

  if (set.size === 0) {
    connections.delete(userId);
    return true;
  }

  return false;
}

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    handle(req, res);
  });

  const io = new Server(httpServer, {
    path: "/socket.io",
    cors: { origin: true, credentials: true },
    maxHttpBufferSize: 1e6,
  });

  globalThis.__io = io;

  io.on("connection", async (socket) => {
    const cookies = parseCookies(socket.request.headers.cookie || "");
    const userId = verifyToken(cookies[SESSION_COOKIE]);

    socket.data.userId = userId || null;
    socket.data.userName = "";
    socket.data.rooms = new Set();

    if (!userId) {
      socket.emit("auth:required");
      return;
    }

    socket.join(`user:${userId}`);

    const db = await getDb();

    if (db) {
      try {
        const user = await db
          .collection("users")
          .findOne(
            { _id: new mongoose.Types.ObjectId(userId) },
            { projection: { name: 1 } }
          );

        socket.data.userName = user?.name || "Someone";

        const conversations = await db
          .collection("conversations")
          .find(
            { participants: new mongoose.Types.ObjectId(userId) },
            { projection: { _id: 1 } }
          )
          .toArray();

        for (const conversation of conversations) {
          const room = `conversation:${conversation._id}`;
          socket.join(room);
          socket.data.rooms.add(room);
        }

        await db
          .collection("users")
          .updateOne(
            { _id: new mongoose.Types.ObjectId(userId) },
            { $set: { isOnline: true, lastSeen: new Date() } }
          );
      } catch (error) {
        console.error("SOCKET CONNECT ERROR:", error.message);
      }
    }

    const becameOnline = addConnection(userId, socket.id);

    socket.emit("presence:list", onlineUserIds());

    if (becameOnline) {
      io.emit("presence:update", {
        userId,
        isOnline: true,
        lastSeen: new Date().toISOString(),
      });
    }

    async function isParticipant(conversationId) {
      if (!conversationId) return false;
      if (!mongoose.Types.ObjectId.isValid(String(conversationId))) return false;

      const room = `conversation:${conversationId}`;
      if (socket.data.rooms.has(room)) return true;

      const database = await getDb();
      if (!database) return false;

      const found = await database.collection("conversations").findOne(
        {
          _id: new mongoose.Types.ObjectId(String(conversationId)),
          participants: new mongoose.Types.ObjectId(userId),
        },
        { projection: { _id: 1 } }
      );

      if (found) socket.data.rooms.add(room);

      return Boolean(found);
    }

    socket.on("conversation:join", async ({ conversationId } = {}) => {
      if (!(await isParticipant(conversationId))) return;
      socket.join(`conversation:${conversationId}`);
      socket.data.rooms.add(`conversation:${conversationId}`);
    });

    socket.on("conversation:leave", ({ conversationId } = {}) => {
      if (!conversationId) return;
      socket.leave(`conversation:${conversationId}`);
      socket.data.rooms.delete(`conversation:${conversationId}`);
    });

    socket.on("typing:start", async ({ conversationId } = {}) => {
      if (!(await isParticipant(conversationId))) return;

      socket.to(`conversation:${conversationId}`).emit("typing", {
        conversationId,
        userId,
        name: socket.data.userName,
        typing: true,
      });
    });

    socket.on("typing:stop", async ({ conversationId } = {}) => {
      if (!(await isParticipant(conversationId))) return;

      socket.to(`conversation:${conversationId}`).emit("typing", {
        conversationId,
        userId,
        name: socket.data.userName,
        typing: false,
      });
    });

    async function participantsOf(conversationId) {
      const database = await getDb();
      if (!database) return [];

      const conversation = await database.collection("conversations").findOne(
        { _id: new mongoose.Types.ObjectId(String(conversationId)) },
        { projection: { participants: 1 } }
      );

      return (conversation?.participants ?? []).map(String);
    }

    socket.on(
      "message:delivered",
      async ({ conversationId, messageIds } = {}) => {
        if (!Array.isArray(messageIds) || !messageIds.length) return;
        if (!(await isParticipant(conversationId))) return;

        const ids = messageIds
          .filter((id) => mongoose.Types.ObjectId.isValid(String(id)))
          .slice(0, 100)
          .map((id) => new mongoose.Types.ObjectId(String(id)));

        if (!ids.length) return;

        const database = await getDb();
        if (!database) return;

        await database.collection("messages").updateMany(
          {
            _id: { $in: ids },
            conversationId: new mongoose.Types.ObjectId(String(conversationId)),
            deliveredTo: { $ne: new mongoose.Types.ObjectId(userId) },
          },
          { $addToSet: { deliveredTo: new mongoose.Types.ObjectId(userId) } }
        );

        const participants = await participantsOf(conversationId);

        for (const participantId of participants) {
          if (participantId === userId) continue;

          io.to(`user:${participantId}`).emit("receipt:delivered", {
            conversationId,
            userId,
            messageIds: ids.map(String),
          });
        }
      }
    );

    // ==========================================
    // Voice call signaling (WebRTC)
    // ==========================================

    function callTarget(payload) {
      const to = payload?.to ? String(payload.to) : "";
      if (!to || to === userId) return null;
      if (!mongoose.Types.ObjectId.isValid(to)) return null;
      return to;
    }

    async function canCall(peerId) {
      // The other person must have the app open in a logged-in tab.
      const targetRoom = io.sockets.adapter.rooms.get(`user:${peerId}`);
      if (!targetRoom || targetRoom.size === 0) return "offline";

      if (!mongoose.Types.ObjectId.isValid(userId)) return "ok";
      if (!mongoose.Types.ObjectId.isValid(peerId)) return "ok";

      // Do not let a slow or missing database block call signaling.
      const database = await Promise.race([
        getDb(),
        new Promise((resolve) => setTimeout(() => resolve(null), 2500)),
      ]);

      if (!database) return "ok";

      try {
        const fromId = new mongoose.Types.ObjectId(userId);
        const toId = new mongoose.Types.ObjectId(peerId);

        const [conversation, fromUser, toUser] = await Promise.all([
          database.collection("conversations").findOne(
            {
              isGroup: { $ne: true },
              participants: { $all: [fromId, toId], $size: 2 },
            },
            { projection: { _id: 1 } }
          ),
          database
            .collection("users")
            .findOne({ _id: fromId }, { projection: { blockedUsers: 1 } }),
          database
            .collection("users")
            .findOne({ _id: toId }, { projection: { blockedUsers: 1 } }),
        ]);

        const blockedByFrom = (fromUser?.blockedUsers ?? []).some(
          (id) => String(id) === peerId
        );
        const blockedByTo = (toUser?.blockedUsers ?? []).some(
          (id) => String(id) === userId
        );

        if (blockedByFrom || blockedByTo) return "blocked";
        if (!conversation) return "no_chat";

        return "ok";
      } catch (error) {
        console.error("CALL CHECK ERROR:", error.message);
        return "ok";
      }
    }

    socket.on(
      "call:offer",
      async ({ to, conversationId, sdp, fromName, fromAvatar } = {}) => {
        const target = callTarget({ to });
        if (!target || !sdp) return;

        try {
          const allowed = await canCall(target);

          if (allowed !== "ok") {
            socket.emit("call:unavailable", {
              conversationId,
              reason: allowed,
            });
            return;
          }
        } catch (error) {
          console.error("CALL OFFER ERROR:", error.message);
          socket.emit("call:unavailable", { conversationId });
          return;
        }

        if (activeCalls.has(userId) || activeCalls.has(target)) {
          socket.emit("call:busy", { conversationId });
          return;
        }

        activeCalls.set(userId, target);
        activeCalls.set(target, userId);

        const ringTimer = setTimeout(() => {
          if (
            activeCalls.get(userId) === target &&
            activeCalls.get(target) === userId
          ) {
            removeActiveCall(userId, target);
            io.to(`user:${userId}`).emit("call:ended", { from: target });
            io.to(`user:${target}`).emit("call:ended", { from: userId });
          }
        }, CALL_RING_TIMEOUT_MS);

        if (typeof ringTimer.unref === "function") ringTimer.unref();
        callTimers.set(userId, ringTimer);

        io.to(`user:${target}`).emit("call:incoming", {
          from: userId,
          fromUser: {
            _id: userId,
            name:
              socket.data.userName && socket.data.userName !== "Someone"
                ? socket.data.userName
                : String(fromName || "Someone"),
            avatar: String(fromAvatar || ""),
          },
          conversationId,
          sdp,
        });
      }
    );

    socket.on("call:answer", ({ to, conversationId, sdp } = {}) => {
      const target = callTarget({ to });
      if (!target || !sdp) return;

      clearCallTimer(target);

      io.to(`user:${target}`).emit("call:accepted", {
        from: userId,
        conversationId,
        sdp,
      });
    });

    socket.on("call:decline", ({ to, conversationId, reason } = {}) => {
      const target = callTarget({ to });
      if (!target) return;

      if (activeCalls.get(userId) === target) {
        removeActiveCall(userId, target);
      }

      io.to(`user:${target}`).emit("call:declined", {
        from: userId,
        conversationId,
        reason: reason || "declined",
      });
    });

    socket.on("call:ice", ({ to, conversationId, candidate } = {}) => {
      const target = callTarget({ to });
      if (!target || !candidate) return;

      io.to(`user:${target}`).emit("call:ice", {
        from: userId,
        conversationId,
        candidate,
      });
    });

    socket.on("call:end", ({ to, conversationId } = {}) => {
      const target = callTarget({ to });
      if (!target) return;

      if (activeCalls.get(userId) === target) {
        removeActiveCall(userId, target);
      }

      io.to(`user:${target}`).emit("call:ended", {
        from: userId,
        conversationId,
      });
    });

    socket.on("disconnect", async () => {
      const callPeer = activeCalls.get(userId);

      if (callPeer) {
        removeActiveCall(userId, callPeer);
        io.to(`user:${callPeer}`).emit("call:ended", { from: userId });
      }

      const wentOffline = removeConnection(userId, socket.id);
      if (!wentOffline) return;

      const lastSeen = new Date();

      try {
        const database = await getDb();
        if (database) {
          await database
            .collection("users")
            .updateOne(
              { _id: new mongoose.Types.ObjectId(userId) },
              { $set: { isOnline: false, lastSeen } }
            );
        }
      } catch (error) {
        console.error("SOCKET DISCONNECT DB ERROR:", error.message);
      }

      io.emit("presence:update", {
        userId,
        isOnline: false,
        lastSeen: lastSeen.toISOString(),
      });
    });
  });

  httpServer.listen(port, hostname, () => {
    console.log(`> Relay ready on http://${hostname}:${port}`);
  });
});
