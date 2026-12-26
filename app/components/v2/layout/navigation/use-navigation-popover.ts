import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useLocation } from "react-router";

// Where the popover opens: above the sidebar footer, to the right of the rail, or under the mobile header at its right
// edge.
export type NavigationPopoverPlacement = "expanded" | "rail" | "mobile";

type PopoverPosition = { top: number; left: number };

const VIEWPORT_PADDING = 12;
const TRIGGER_GAP = 8;
// The width of `w-66`, which every popover of this hook uses.
const POPOVER_WIDTH = 264;

type NavigationPopoverOptions = {
  placement: NavigationPopoverPlacement;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};

// Opening, placing and closing of the account and settings popovers. An outside press, Escape, focus leaving the
// popover, and a navigation close it. `position` is null until the trigger is measured, so the first frame stays hidden.
export function useNavigationPopover({ placement, isOpen, onOpenChange }: NavigationPopoverOptions) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<PopoverPosition | null>(null);
  const idPrefix = useId().replaceAll(":", "");
  const location = useLocation();
  const locationKey = `${location.pathname}\n${location.search}\n${location.hash}`;
  const previousLocationKeyRef = useRef(locationKey);

  const close = useCallback(
    (returnFocus = false) => {
      onOpenChange(false);
      if (returnFocus) triggerRef.current?.focus();
    },
    [onOpenChange],
  );

  useEffect(() => {
    if (!isOpen) {
      setPosition(null);
      return;
    }
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const height = Math.min(popoverRef.current?.offsetHeight ?? 240, window.innerHeight - VIEWPORT_PADDING * 2);
      const maxLeft = Math.max(VIEWPORT_PADDING, window.innerWidth - POPOVER_WIDTH - VIEWPORT_PADDING);
      const maxTop = Math.max(VIEWPORT_PADDING, window.innerHeight - height - VIEWPORT_PADDING);
      const left = { expanded: VIEWPORT_PADDING, rail: rect.right + TRIGGER_GAP, mobile: maxLeft }[placement];
      const top = placement === "mobile" ? rect.bottom + TRIGGER_GAP : rect.top - height - TRIGGER_GAP;
      setPosition({
        top: Math.min(maxTop, Math.max(VIEWPORT_PADDING, top)),
        left: Math.min(maxLeft, Math.max(VIEWPORT_PADDING, left)),
      });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [isOpen, placement]);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      close(true);
    };
    const closeOnFocusOut = (event: FocusEvent) => {
      const root = rootRef.current;
      if (!root?.contains(event.target as Node)) return;
      if (event.relatedTarget && root.contains(event.relatedTarget as Node)) return;
      close();
    };
    window.addEventListener("mousedown", closeOnOutsideClick);
    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("focusout", closeOnFocusOut);
    return () => {
      window.removeEventListener("mousedown", closeOnOutsideClick);
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("focusout", closeOnFocusOut);
    };
  }, [close, isOpen]);

  useEffect(() => {
    if (previousLocationKeyRef.current === locationKey) return;
    previousLocationKeyRef.current = locationKey;
    close();
  }, [close, locationKey]);

  return { rootRef, triggerRef, popoverRef, position, idPrefix };
}
