"use client";

import { useEffect, useRef, useState } from "react";

import Avatar from "@/components/Avatar";
import { Icon } from "@/components/icons";
import type { ActiveCall } from "@/lib/useVoiceCall";

interface VoiceCallOverlayProps {
  call: ActiveCall | null;
  remoteStream: MediaStream | null;
  onAccept: () => void;
  onDecline: () => void;
  onEnd: () => void;
  onToggleMute: () => void;
}

function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;

  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h}:${String(m % 60).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function VoiceCallOverlay({
  call,
  remoteStream,
  onAccept,
  onDecline,
  onEnd,
  onToggleMute,
}: VoiceCallOverlayProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [clock, setClock] = useState<{ startedAt: number; elapsed: number } | null>(
    null
  );
  const startedAt = call?.status === "active" ? call.startedAt : null;
  const incoming = call?.status === "incoming";

  // Ring with short beeps while an incoming call waits to be picked up.
  useEffect(() => {
    if (!incoming) return;

    let context: AudioContext | null = null;

    const beep = () => {
      try {
        if (!context) {
          const Ctor =
            window.AudioContext ??
            (window as unknown as { webkitAudioContext?: typeof AudioContext })
              .webkitAudioContext;

          if (!Ctor) return;
          context = new Ctor();
        }

        if (context.state === "suspended") void context.resume();

        const ctx = context;
        const now = ctx.currentTime;

        [0, 0.22].forEach((offset, index) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = "sine";
          osc.frequency.value = index === 0 ? 660 : 880;
          gain.gain.setValueAtTime(0.0001, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.12, now + offset + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.18);

          osc.connect(gain).connect(ctx.destination);
          osc.start(now + offset);
          osc.stop(now + offset + 0.2);
        });
      } catch {
        // The ringtone is optional.
      }
    };

    beep();
    const timer = window.setInterval(beep, 1800);

    return () => {
      window.clearInterval(timer);
      if (context) void context.close();
    };
  }, [incoming]);

  useEffect(() => {
    const element = audioRef.current;
    if (!element) return;

    element.srcObject = remoteStream;

    if (remoteStream) {
      element.play().catch(() => {
        // Autoplay can be blocked until the user interacts.
      });
    }
  }, [remoteStream]);

  useEffect(() => {
    if (!startedAt) return;

    const id = window.setInterval(() => {
      setClock({
        startedAt,
        elapsed: Math.max(0, Math.floor((Date.now() - startedAt) / 1000)),
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [startedAt]);

  if (!call) return null;

  const elapsed =
    clock && call.status === "active" && clock.startedAt === call.startedAt
      ? clock.elapsed
      : 0;

  const statusText =
    call.status === "incoming"
      ? "Incoming voice call"
      : call.status === "calling"
        ? "Calling…"
        : call.status === "connecting"
          ? "Connecting…"
          : formatDuration(elapsed);

  const audio = <audio ref={audioRef} autoPlay playsInline className="hidden" />;

  if (call.status === "incoming") {
    return (
      <div
        className="animate-fade fixed inset-0 z-[95] flex items-center justify-center bg-black/55 p-5"
        role="dialog"
        aria-modal="true"
        aria-label={`Incoming voice call from ${call.peer.name}`}
      >
        {audio}

        <div className="w-full max-w-[320px] rounded-2xl border border-line bg-surface p-6 text-center shadow-panel">
          <div className="mx-auto w-fit">
            <Avatar user={call.peer} size={64} />
          </div>

          <h2 className="mt-4 text-[16px] font-semibold text-ink">
            {call.peer.name}
          </h2>

          <p className="mt-1 text-[13px] text-ink-muted">{statusText}</p>

          <div className="mt-6 flex items-start justify-center gap-8">
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={onDecline}
                aria-label="Decline call"
                className="grid h-12 w-12 place-items-center rounded-full bg-danger text-white transition hover:opacity-90"
              >
                <Icon name="phone-off" size={20} />
              </button>
              <span className="text-[11.5px] font-medium text-ink-muted">Decline</span>
            </div>

            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={onAccept}
                aria-label="Accept call"
                className="grid h-12 w-12 animate-pulse place-items-center rounded-full bg-emerald-500 text-white transition hover:opacity-90"
              >
                <Icon name="phone" size={20} />
              </button>
              <span className="text-[11.5px] font-medium text-ink-muted">Accept</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed bottom-4 right-4 z-[95] w-[calc(100%-2rem)] max-w-[300px]"
      role="dialog"
      aria-label={`Voice call with ${call.peer.name}`}
    >
      {audio}

      <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3.5 shadow-panel">
        <Avatar user={call.peer} size={40} />

        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-semibold text-ink">
            {call.peer.name}
          </p>
          <p className="mt-0.5 text-[12px] text-ink-muted">
            {call.muted ? "Muted · " : ""}
            {statusText}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={call.muted ? "Unmute microphone" : "Mute microphone"}
          aria-pressed={call.muted}
          title={call.muted ? "Unmute" : "Mute"}
          className={`grid h-9 w-9 place-items-center rounded-full border transition ${
            call.muted
              ? "border-line bg-surface-strong text-ink"
              : "border-line bg-surface-muted text-ink-soft hover:text-ink"
          }`}
        >
          <Icon name={call.muted ? "mic-off" : "mic"} size={16} />
        </button>

        <button
          type="button"
          onClick={onEnd}
          aria-label="End call"
          title="End call"
          className="grid h-9 w-9 place-items-center rounded-full bg-danger text-white transition hover:opacity-90"
        >
          <Icon name="phone-off" size={16} />
        </button>
      </div>
    </div>
  );
}
