import type { CSSProperties } from "react";

import { avatarTone, initials } from "@/lib/format";
import type { PublicUser } from "@/lib/types";

interface AvatarProps {
  user?: Partial<PublicUser> | null;
  size?: number;
  online?: boolean;
  showPresence?: boolean;
  className?: string;
  rounded?: "full" | "xl";
}

export default function Avatar({
  user,
  size = 40,
  online = false,
  showPresence = false,
  className = "",
  rounded = "full",
}: AvatarProps) {
  const tone = avatarTone(user?.name || user?._id || "relay");

  const style = {
    width: size,
    height: size,
    fontSize: Math.max(11, Math.round(size * 0.36)),
    "--av-bg": tone.backgroundColor,
    "--av-fg": tone.color,
    "--av-bg-dark": tone.darkBackgroundColor,
    "--av-fg-dark": tone.darkColor,
  } as CSSProperties;

  const radius = rounded === "full" ? "rounded-full" : "rounded-2xl";

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden ${radius} bg-[var(--av-bg)] font-semibold text-[var(--av-fg)] dark:bg-[var(--av-bg-dark)] dark:text-[var(--av-fg-dark)] ${className}`}
      style={style}
      aria-hidden={false}
    >
      {user?.avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={user.avatar}
          alt=""
          className="h-full w-full object-cover"
          loading="lazy"
        />
      ) : (
        <span aria-hidden="true">{initials(user?.name)}</span>
      )}

      {showPresence ? (
        <span
          className={`absolute bottom-0 right-2 block rounded-full border-2 border-surface ${
            online ? "bg-success" : "bg-ink-muted/50"
          } ${size >= 40 ? "h-3 w-3" : "h-2.5 w-2.5"}`}
          aria-label={online ? "Online" : "Offline"}
        />
      ) : null}
    </span>
  );
}
