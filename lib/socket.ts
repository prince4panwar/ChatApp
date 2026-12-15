"use client";

import { io, type Socket } from "socket.io-client";

let instance: Socket | null = null;

export function getSocket(): Socket {
  if (!instance) {
    instance = io({
      autoConnect: false,
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
      reconnectionDelayMax: 5000,
    });
  }

  return instance;
}
