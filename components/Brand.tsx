import { Icon } from "@/components/icons";

export default function Brand({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-white shadow-sm">
        <Icon name="message" size={18} />
      </span>

      {compact ? null : (
        <span className="text-[15px] font-semibold tracking-tight text-ink">
          Relay
        </span>
      )}
    </div>
  );
}
