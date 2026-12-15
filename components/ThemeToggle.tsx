"use client";

import { Icon } from "@/components/icons";
import { useTheme } from "@/lib/theme";

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const { toggle } = useTheme();

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Toggle color theme"
      title="Toggle color theme"
      className={
        className ||
        "rounded-lg p-2 text-ink-muted transition hover:bg-surface-strong hover:text-ink"
      }
    >
      <Icon name="moon" size={17} className="dark:hidden" />
      <Icon name="sun" size={17} className="hidden dark:block" />
    </button>
  );
}
