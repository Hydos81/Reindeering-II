import { Pencil } from "lucide-react";
import { cn } from "@/lib/format";

type ItemNoteProps = {
  note: string;
  className?: string;
  size?: "sm" | "md";
};

/**
 * Consistent, hard-to-miss display for a guest's per-drink note.
 * Used in admin, staff and guest status views so notes always read the same way.
 */
export function ItemNote({ note, className, size = "sm" }: ItemNoteProps) {
  const compact = size === "sm";

  return (
    <div
      className={cn(
        "flex items-start gap-1.5 rounded-lg border border-gold/60 bg-gold-soft/60 font-medium leading-snug text-coffee",
        compact ? "px-2 py-1 text-xs" : "px-2.5 py-1.5 text-sm",
        className,
      )}
    >
      <Pencil
        aria-hidden="true"
        className={cn("shrink-0", compact ? "mt-0.5 size-3" : "mt-0.5 size-3.5")}
      />
      <p className="min-w-0 break-words">
        <span className="sr-only">Ghi chú: </span>
        {note}
      </p>
    </div>
  );
}
