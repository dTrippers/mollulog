import { type InformationCircleIcon, XMarkIcon } from "@heroicons/react/16/solid";
import type { RefObject } from "react";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../layout/styles";

// Compact hint with one action and an optional dismiss control. It has no box and stays compact on every pointer type. The
// timeline banner and the sheet tutorial both use it, and a hint without onClose has no dismiss control. The sheet's version is
// full width, so its text takes the free space.
export function FeatureHint({
  Icon,
  message,
  actionLabel,
  onAction,
  closeLabel,
  onClose,
  closeRef,
  fullWidth = false,
}: {
  Icon: typeof InformationCircleIcon;
  message: string;
  actionLabel: string;
  onAction: () => void;
  closeLabel?: string;
  onClose?: () => void;
  closeRef?: RefObject<HTMLButtonElement | null>;
  fullWidth?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-1.5 text-xs leading-4 text-v2-fg-secondary",
        fullWidth ? "w-full" : "w-fit max-w-[40rem] [&:lang(en)]:flex-wrap",
      )}
    >
      <Icon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
      <p className={cn("min-w-0", fullWidth ? "flex-1" : "[&:lang(en)]:flex-[1_1_10rem] [&:lang(en)]:text-pretty")}>
        {message}
      </p>
      <div className={cn("ml-0.5 flex shrink-0 items-center gap-1", !fullWidth && "[&:lang(en)]:ml-auto")}>
        <button
          type="button"
          onClick={onAction}
          className={cn(
            "inline-flex h-6 cursor-pointer items-center rounded-md bg-v2-inset px-2 text-xs font-medium whitespace-nowrap text-v2-fg hover:bg-v2-filled-hover v2-interaction-transition",
            v2FocusRing,
          )}
        >
          {actionLabel}
        </button>
        {onClose ? (
          <button
            ref={closeRef}
            type="button"
            aria-label={closeLabel}
            onClick={onClose}
            className={cn(
              "inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-v2-fg-tertiary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
              v2FocusRing,
            )}
          >
            <XMarkIcon className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
