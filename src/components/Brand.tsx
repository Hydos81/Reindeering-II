import { EVENT_NAME } from "@/lib/config";
import { cn } from "@/lib/format";
import Image from "next/image";

/**
 * The project logo used across guest and staff screens.
 * Uses the actual key visual image instead of Lucide icons.
 */
export function Brand({
  compact = false,
  light = false,
  className,
}: {
  compact?: boolean;
  light?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span
        className={cn(
          "relative grid size-11 shrink-0 place-items-center rounded-2xl border shadow-sm",
          light
            ? "border-white/20 bg-white/10 text-gold-soft"
            : "border-terracotta/20 bg-gradient-to-br from-cream-deep to-gold-soft/60 text-terracotta",
        )}
      >
        {/* Logo image - using the actual key visual with proper size matching container */}
        <Image
          src="/icon-512.png"
          alt="Reindeering II logo"
          className={cn(
            "w-full h-full rounded-full object-contain", // Fit properly in container
            light ? "border-white/10" : "border-white/70",
            "object-cover", // Keep for the inner icon area
          )}
        />
        <span
          className={cn(
            "absolute inset-1 rounded-xl border",
            light ? "border-white/10" : "border-white/70",
          )}
        />
      </span>

      <span className="min-w-0">
        <span
          className={cn(
            "block truncate font-display text-lg font-semibold leading-tight tracking-tight",
            light ? "text-cream" : "text-ink",
          )}
        >
          {EVENT_NAME}
        </span>
        {!compact && (
          <span
            className={cn(
              "mt-0.5 block text-[10px] font-bold uppercase tracking-[0.2em]",
              light ? "text-cream/60" : "text-muted",
            )}
          >
            Âm nhạc · Cà phê · Giao thời
          </span>
        )}
      </span>
    </div>
  );
}