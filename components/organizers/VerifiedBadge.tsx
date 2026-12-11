import { BadgeCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Visible text plus a programmatic name; never colour alone (FR-009, NFR-009). */
export function VerifiedBadge({ className }: { className?: string }) {
  return (
    <Badge
      variant="secondary"
      role="img"
      aria-label="Verified organizer"
      title="Verified organizer: reviewed and approved by the platform team"
      className={cn(
        "gap-1 border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
        className,
      )}
    >
      <BadgeCheck aria-hidden="true" className="size-3.5" />
      <span>Verified organizer</span>
    </Badge>
  );
}
