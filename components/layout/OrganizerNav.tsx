"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BadgeCheck, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

const links = [
  { href: "/organizer/profile", label: "Profile", icon: UserRound },
  { href: "/organizer/verification", label: "Verification", icon: BadgeCheck },
];

/** Shared organizer settings navigation; attendee navigation is untouched (T5.4). */
export function OrganizerNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Organizer settings" className="flex flex-wrap gap-2">
      {links.map((link) => {
        const active = pathname === link.href;
        const Icon = link.icon;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "border-primary/50 bg-primary/15 text-foreground"
                : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon aria-hidden="true" className="size-4" />
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
