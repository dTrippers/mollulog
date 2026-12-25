import type { NavigationDot } from "~/domain/navigation-menu-badges";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";

export const navigationDotMessages = defineMessages({
  ko: { attention: "새 항목 있음", account: "확인할 내 정보 있음" },
  en: { attention: "something new", account: "something to check in your account" },
});

/** The Korean labels, for screens that only exist in Korean. */
export const NAVIGATION_DOT_LABELS: Record<NavigationDot, string> = navigationDotMessages.ko;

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
