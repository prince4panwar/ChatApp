"use client";

import { useEffect, useRef, useState } from "react";

const GROUPS: { label: string; emojis: string[] }[] = [
  {
    label: "Smileys",
    emojis: [
      "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🙂", "🙃", "😉",
      "😊", "😇", "🥰", "😍", "🤩", "😘", "😗", "😚", "😙", "🥲",
      "😋", "😛", "😜", "🤪", "😝", "🤑", "🤗", "🤭", "🤫", "🤔",
      "🫡", "😐", "😑", "😶", "🫠", "😏", "😒", "🙄", "😬", "😮‍💨",
      "😴", "🤤", "😪", "😵", "🤐", "🥴", "🤢", "🤮", "🥶", "🥵",
      "😎", "🤓", "🧐", "😕", "😟", "🙁", "😮", "😯", "😲", "😳",
    ],
  },
  {
    label: "Gestures",
    emojis: [
      "👋", "🤚", "🖐️", "✋", "🖖", "👌", "🤌", "🤏", "✌️", "🤞",
      "🫰", "🤟", "🤘", "🤙", "👈", "👉", "👆", "👇", "☝️", "👍",
      "👎", "✊", "👊", "🤛", "🤜", "👏", "🙌", "🫶", "👐", "🤲",
      "🙏", "💪", "🫵", "🤝", "✍️", "🤳", "💅", "👀", "🧠", "🫂",
    ],
  },
  {
    label: "Hearts",
    emojis: [
      "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔",
      "❣️", "💕", "💞", "💓", "💗", "💖", "💘", "💝", "💟", "♥️",
      "💯", "💢", "💥", "💫", "💦", "💨", "🕳️", "💬", "💭", "🔥",
    ],
  },
  {
    label: "Objects",
    emojis: [
      "🎉", "🎊", "🎁", "🎈", "✨", "⭐", "🌟", "⚡", "☀️", "🌙",
      "🌈", "☕", "🍕", "🍔", "🍟", "🍰", "🍩", "🍫", "🍎", "🥂",
      "🎵", "🎧", "🎮", "📷", "💻", "📱", "📚", "✏️", "📌", "✅",
    ],
  },
];

interface EmojiPickerProps {
  onPick: (emoji: string) => void;
  onClose: () => void;
  align?: "left" | "right";
}

export default function EmojiPicker({
  onPick,
  onClose,
  align = "right",
}: EmojiPickerProps) {
  const [group, setGroup] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handlePointer = (event: MouseEvent | TouchEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) onClose();
    };

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("touchstart", handlePointer);
    document.addEventListener("keydown", handleKey);

    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("touchstart", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label="Choose an emoji"
      className={`animate-pop absolute bottom-full z-40 mb-2 w-[292px] overflow-hidden rounded-xl border border-line bg-surface shadow-panel ${
        align === "left" ? "left-0" : "right-0"
      }`}
    >
      <div className="flex gap-1 border-b border-line px-2 py-2">
        {GROUPS.map((item, index) => (
          <button
            key={item.label}
            type="button"
            onClick={() => setGroup(index)}
            className={`flex-1 rounded-md px-1 py-1 text-[11px] font-medium transition ${
              group === index
                ? "bg-accent-soft text-accent"
                : "text-ink-muted hover:bg-surface-muted hover:text-ink"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="scroll-slim grid max-h-56 grid-cols-8 gap-0.5 overflow-y-auto p-2">
        {GROUPS[group].emojis.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onPick(emoji)}
            className="flex h-8 w-8 items-center justify-center rounded-md text-lg transition hover:bg-surface-strong"
            aria-label={`Insert ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
