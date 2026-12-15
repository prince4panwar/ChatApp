"use client";

import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { Icon, type IconName } from "@/components/icons";

export interface MenuAction {
  label: string;
  icon?: IconName;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
}

interface MenuProps {
  actions: MenuAction[];
  trigger?: ReactNode;
  label?: string;
  align?: "left" | "right" | "top";
  className?: string;
  buttonClassName?: string;
}

const PANEL_WIDTH = 208;

export default function Menu({
  actions,
  trigger,
  label = "More options",
  align = "right",
  className = "",
  buttonClassName = "",
}: MenuProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });

  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointer = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;

      if (buttonRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;

      setOpen(false);
    };

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    const dismiss = () => setOpen(false);

    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("touchstart", handlePointer);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss, true);

    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("touchstart", handlePointer);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss, true);
    };
  }, [open]);

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }

    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;

    const height = Math.min(actions.length * 36 + 12, 340);

    let left = align === "left" ? rect.left : rect.right - PANEL_WIDTH;
    left = Math.max(8, Math.min(left, window.innerWidth - PANEL_WIDTH - 8));

    let top = rect.bottom + 6;

    if (top + height > window.innerHeight - 8) {
      top = Math.max(8, rect.top - height - 6);
    }

    setCoords({ top, left });
    setOpen(true);
  }

  return (
    <div className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        className={
          buttonClassName ||
          "rounded-lg p-2 text-ink-muted transition hover:bg-surface-strong hover:text-ink"
        }
      >
        {trigger || <Icon name="more" size={18} />}
      </button>

      {open
        ? createPortal(
            <div
              ref={panelRef}
              role="menu"
              aria-label={label}
              style={{
                top: coords.top,
                left: coords.left,
                width: PANEL_WIDTH,
              }}
              className="animate-pop fixed z-[80] overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-panel"
            >
              {actions.map((action) => (
                <button
                  key={action.label}
                  type="button"
                  role="menuitem"
                  disabled={action.disabled}
                  onClick={() => {
                    setOpen(false);
                    action.onSelect();
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                    action.danger
                      ? "text-danger hover:bg-danger-soft"
                      : "text-ink-soft hover:bg-surface-muted hover:text-ink"
                  }`}
                >
                  {action.icon ? <Icon name={action.icon} size={15} /> : null}
                  {action.label}
                </button>
              ))}
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
