"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";

import type { Conversation, PublicUser } from "@/lib/types";

export type CallStatus = "calling" | "incoming" | "connecting" | "active";

export interface ActiveCall {
  status: CallStatus;
  conversationId: string;
  peer: PublicUser;
  muted: boolean;
  startedAt: number | null;
  isCaller: boolean;
}

interface IncomingPayload {
  from: string;
  fromUser?: { _id: string; name?: string; avatar?: string };
  conversationId: string;
  sdp: RTCSessionDescriptionInit;
}

interface AnswerPayload {
  from: string;
  conversationId: string;
  sdp: RTCSessionDescriptionInit;
}

interface IcePayload {
  from: string;
  conversationId: string;
  candidate: RTCIceCandidateInit;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

export function useVoiceCall({
  socket,
  me,
  onError,
  onNotice,
}: {
  socket: Socket;
  me?: PublicUser;
  onError: (message: string) => void;
  onNotice?: (message: string) => void;
}) {
  const [call, setCall] = useState<ActiveCall | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  const callRef = useRef<ActiveCall | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const incomingOfferRef = useRef<{
    conversationId: string;
    sdp: RTCSessionDescriptionInit;
  } | null>(null);

  const errorRef = useRef(onError);
  const noticeRef = useRef(onNotice);
  const meRef = useRef(me);

  useEffect(() => {
    errorRef.current = onError;
    noticeRef.current = onNotice;
    meRef.current = me;
  }, [me, onError, onNotice]);

  const setCallState = useCallback((next: ActiveCall | null) => {
    callRef.current = next;
    setCall(next);
  }, []);

  const cleanup = useCallback(() => {
    const pc = pcRef.current;

    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;

      try {
        pc.close();
      } catch {
        // The peer connection is already closed.
      }

      pcRef.current = null;
    }

    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    pendingIceRef.current = [];
    incomingOfferRef.current = null;
    setRemoteStream(null);
    setCallState(null);
  }, [setCallState]);

  const getLocalStream = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Voice calls are not supported in this browser");
    }

    return navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
  }, []);

  const createPeer = useCallback(
    (peerId: string, conversationId: string) => {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit("call:ice", {
            to: peerId,
            conversationId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        setRemoteStream(stream ?? new MediaStream([event.track]));
      };

      pc.onconnectionstatechange = () => {
        const current = callRef.current;
        if (!current) return;

        if (pc.connectionState === "connected") {
          setCallState({
            ...current,
            status: "active",
            startedAt: current.startedAt ?? Date.now(),
          });
        } else if (pc.connectionState === "failed") {
          errorRef.current("The call connection failed");
          socket.emit("call:end", {
            to: current.peer._id,
            conversationId: current.conversationId,
          });
          cleanup();
        }
      };

      const stream = localStreamRef.current;

      if (stream) {
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      }

      pcRef.current = pc;
      return pc;
    },
    [cleanup, setCallState, socket]
  );

  const flushIce = useCallback(async (pc: RTCPeerConnection) => {
    const queued = pendingIceRef.current;
    pendingIceRef.current = [];

    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        // Ignore candidate ordering errors.
      }
    }
  }, []);

  const startCall = useCallback(
    async (conversation: Conversation, peer: PublicUser) => {
      if (callRef.current) return;

      try {
        const stream = await getLocalStream();
        localStreamRef.current = stream;

        const pc = createPeer(peer._id, conversation._id);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        setCallState({
          status: "calling",
          conversationId: conversation._id,
          peer,
          muted: false,
          startedAt: null,
          isCaller: true,
        });

        socket.emit("call:offer", {
          to: peer._id,
          conversationId: conversation._id,
          sdp: pc.localDescription,
          fromName: meRef.current?.name || "",
          fromAvatar: meRef.current?.avatar || "",
        });
      } catch (error) {
        cleanup();

        if (error instanceof Error && error.name === "NotAllowedError") {
          errorRef.current("Allow microphone access to make a voice call");
        } else {
          errorRef.current("Couldn't start the call");
        }
      }
    },
    [cleanup, createPeer, getLocalStream, setCallState, socket]
  );

  const acceptCall = useCallback(async () => {
    const current = callRef.current;
    const offer = incomingOfferRef.current;

    if (!current || current.status !== "incoming" || !offer) return;

    try {
      const stream = await getLocalStream();
      localStreamRef.current = stream;

      const pc = createPeer(current.peer._id, current.conversationId);
      await pc.setRemoteDescription(offer.sdp);
      await flushIce(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      setCallState({ ...current, status: "connecting" });

      socket.emit("call:answer", {
        to: current.peer._id,
        conversationId: current.conversationId,
        sdp: pc.localDescription,
      });
    } catch (error) {
      socket.emit("call:decline", {
        to: current.peer._id,
        conversationId: current.conversationId,
      });
      cleanup();

      if (error instanceof Error && error.name === "NotAllowedError") {
        errorRef.current("Allow microphone access to answer the call");
      } else {
        errorRef.current("Couldn't answer the call");
      }
    }
  }, [cleanup, createPeer, flushIce, getLocalStream, setCallState, socket]);

  const declineCall = useCallback(() => {
    const current = callRef.current;
    if (!current) return;

    if (current.status === "incoming") {
      socket.emit("call:decline", {
        to: current.peer._id,
        conversationId: current.conversationId,
      });
    }

    cleanup();
  }, [cleanup, socket]);

  const endCall = useCallback(() => {
    const current = callRef.current;
    if (!current) return;

    socket.emit("call:end", {
      to: current.peer._id,
      conversationId: current.conversationId,
    });

    cleanup();
  }, [cleanup, socket]);

  const toggleMute = useCallback(() => {
    const current = callRef.current;
    if (!current) return;

    const nextMuted = !current.muted;

    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });

    setCallState({ ...current, muted: nextMuted });
  }, [setCallState]);

  useEffect(() => {
    const handleIncoming = (payload: IncomingPayload) => {
      if (!payload?.from || !payload.sdp) return;

      if (callRef.current) {
        socket.emit("call:decline", {
          to: payload.from,
          conversationId: payload.conversationId,
          reason: "busy",
        });
        return;
      }

      incomingOfferRef.current = {
        conversationId: payload.conversationId,
        sdp: payload.sdp,
      };

      setCallState({
        status: "incoming",
        conversationId: payload.conversationId,
        peer: {
          _id: payload.from,
          name: payload.fromUser?.name || "Someone",
          email: "",
          avatar: payload.fromUser?.avatar || "",
        },
        muted: false,
        startedAt: null,
        isCaller: false,
      });
    };

    const handleAccepted = async (payload: AnswerPayload) => {
      const current = callRef.current;
      const pc = pcRef.current;

      if (
        !current ||
        current.status !== "calling" ||
        current.peer._id !== payload.from ||
        !pc
      ) {
        return;
      }

      try {
        await pc.setRemoteDescription(payload.sdp);
        await flushIce(pc);
        setCallState({ ...current, status: "connecting" });
      } catch {
        errorRef.current("Couldn't connect the call");
        socket.emit("call:end", {
          to: current.peer._id,
          conversationId: current.conversationId,
        });
        cleanup();
      }
    };

    const handleDeclined = (payload: {
      from: string;
      reason?: string;
    }) => {
      const current = callRef.current;

      if (!current || current.isCaller === false || current.peer._id !== payload.from) {
        return;
      }

      if (current.status === "calling") {
        noticeRef.current?.(
          payload.reason === "busy" ? "They're on another call" : "Call declined"
        );
        cleanup();
      }
    };

    const handleEnded = (payload: { from: string }) => {
      const current = callRef.current;
      if (!current || current.peer._id !== payload.from) return;

      cleanup();
    };

    const handleIce = async (payload: IcePayload) => {
      const current = callRef.current;
      if (!current || current.peer._id !== payload.from || !payload.candidate) {
        return;
      }

      const pc = pcRef.current;

      if (!pc || !pc.remoteDescription) {
        pendingIceRef.current.push(payload.candidate);
        return;
      }

      try {
        await pc.addIceCandidate(payload.candidate);
      } catch {
        // Ignore candidate ordering errors.
      }
    };

    const handleUnavailable = (payload?: { reason?: string }) => {
      const current = callRef.current;
      if (!current || !current.isCaller || current.status !== "calling") return;

      errorRef.current(
        payload?.reason === "offline"
          ? "This person is offline. They must have the app open to take a call."
          : payload?.reason === "blocked"
            ? "This person can't take calls from you right now"
            : "This person can't take calls right now"
      );
      cleanup();
    };

    const handleBusy = () => {
      const current = callRef.current;
      if (!current || !current.isCaller || current.status !== "calling") return;

      errorRef.current("This person is on another call");
      cleanup();
    };

    const handleDisconnect = () => {
      if (callRef.current) cleanup();
    };

    socket.on("call:incoming", handleIncoming);
    socket.on("call:accepted", handleAccepted);
    socket.on("call:declined", handleDeclined);
    socket.on("call:ended", handleEnded);
    socket.on("call:ice", handleIce);
    socket.on("call:unavailable", handleUnavailable);
    socket.on("call:busy", handleBusy);
    socket.on("disconnect", handleDisconnect);

    return () => {
      socket.off("call:incoming", handleIncoming);
      socket.off("call:accepted", handleAccepted);
      socket.off("call:declined", handleDeclined);
      socket.off("call:ended", handleEnded);
      socket.off("call:ice", handleIce);
      socket.off("call:unavailable", handleUnavailable);
      socket.off("call:busy", handleBusy);
      socket.off("disconnect", handleDisconnect);

      cleanup();
    };
  }, [cleanup, flushIce, setCallState, socket]);

  return {
    call,
    remoteStream,
    startCall,
    acceptCall,
    declineCall,
    endCall,
    toggleMute,
  };
}
