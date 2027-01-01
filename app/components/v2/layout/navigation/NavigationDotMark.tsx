import type { NavigationDot } from "~/domain/navigation-menu-badges";
import { cn } from "~/lib/utils";

const DOT_COLOR_CLASS: Record<NavigationDot, string> = {
  attention: "bg-v2-unread",
  account: "bg-v2-account-dot",
};

export function NavigationDotMark({ dot, className }: { dot: NavigationDot; className?: string }) {
  return (
    <span
      className={cn("size-1.5 rounded-full", DOT_COLOR_CLASS[dot], className)}
      data-navigation-dot={dot}
      aria-hidden="true"
    />
  );
}
