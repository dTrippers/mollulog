import { XMarkIcon } from "@heroicons/react/16/solid";
import type { ReactNode } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../layout/styles";

const messages = defineMessages({
  ko: { filter: "조건", remove: (label: string) => `${label} 해제` },
  en: { filter: "filter", remove: (label: string) => `Remove ${label}` },
});

export function RemovableChip({
  label,
  ariaLabel,
  onRemove,
  className,
}: {
  label: ReactNode;
  ariaLabel?: string;
  onRemove: () => void;
  className?: string;
}) {
  const t = messages[useSiteLanguage()];
  return (
    <button
      type="button"
      data-removable-chip
      aria-label={ariaLabel ?? t.remove(typeof label === "string" ? label : t.filter)}
      onClick={onRemove}
      className={cn("group inline-flex min-h-8 cursor-pointer items-center justify-center rounded-full px-0 text-xs text-v2-fg-secondary sm:min-h-7", v2FocusRing, className)}
    >
      <span className="inline-flex min-h-8 items-center gap-1 rounded-full bg-v2-inset px-3 text-xs group-hover:bg-v2-filled-hover group-active:bg-v2-filled-hover sm:min-h-7 v2-interaction-transition">
        <span className="max-w-56 truncate">{label}</span>
        <XMarkIcon className="size-3.5 shrink-0" aria-hidden="true" />
      </span>
    </button>
  );
}
