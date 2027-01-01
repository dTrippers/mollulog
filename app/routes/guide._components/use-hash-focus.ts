import { useEffect } from "react";
import { useLocation } from "react-router";
import { getContentScrollEntryKey, isContentScrollRestored } from "~/lib/content-scroll-restoration";

// A section's hash in the address, from a link elsewhere or a shared one, lands on that section: the page moves there at
// once and focus goes to the section's heading (the element matching `headingSelector` inside it), as a jump inside the
// page does. The app scrolls inside its own content area, so the browser's own jump to a fragment is not relied on.
// Coming back to the page keeps the place it was left at instead.
export function useHashFocus(headingSelector: string) {
  const location = useLocation();
  // biome-ignore lint/correctness/useExhaustiveDependencies: a changed hash is the trigger
  useEffect(() => {
    if (!location.hash) return;
    // Root's layout effect, which restores the offset, has run before this effect.
    if (isContentScrollRestored(getContentScrollEntryKey(location))) return;
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!target) return;
    target.scrollIntoView({ behavior: "auto", block: "start" });
    target.querySelector<HTMLElement>(headingSelector)?.focus({ preventScroll: true });
  }, [location.hash]);
}
