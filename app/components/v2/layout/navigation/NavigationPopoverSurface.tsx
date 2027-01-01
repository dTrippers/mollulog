import type { ReactNode, Ref } from "react";
import { cn } from "~/lib/utils";

type NavigationPopoverSurfaceProps = {
  ref: Ref<HTMLDivElement>;
  id: string;
  label: string;
  position: { top: number; left: number } | null;
  children: ReactNode;
};

// The surface of the account and settings popovers. It stays hidden until `useNavigationPopover` has measured it.
export function NavigationPopoverSurface({ ref, id, label, position, children }: NavigationPopoverSurfaceProps) {
  return (
    <div
      ref={ref}
      id={id}
      role="dialog"
      aria-label={label}
      aria-hidden={!position}
      className={cn(
        "fixed z-layer-navigation-menu w-66 overflow-y-auto rounded-lg bg-v2-popover-surface p-1.5 shadow-v2-popover backdrop-blur-md",
        !position && "pointer-events-none invisible opacity-0",
      )}
      style={{
        ...(position ? { top: position.top, left: position.left } : {}),
        maxHeight: "calc(100dvh - 1.5rem)",
        overflowY: "auto",
      }}
    >
      {children}
    </div>
  );
}
