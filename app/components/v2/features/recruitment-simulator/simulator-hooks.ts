import { type RefObject, useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";

// Layout effects run before the browser paints. Server render has no layout, so it uses a plain effect.
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Whether the media query matches. The server render and the hydration read `serverValue`, and the browser's own answer
 * follows right after.
 */
export function useMediaQuery(query: string, serverValue: boolean): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

/** The width of the element in pixels: `fallback` until the browser has measured it, then every change of its size. */
export function useElementWidth<T extends HTMLElement | SVGElement>(
  ref: RefObject<T | null>,
  fallback: number,
): number {
  const [width, setWidth] = useState(fallback);
  useIsomorphicLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWidth(Math.round(element.getBoundingClientRect().width) || fallback);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, fallback]);
  return width;
}

/**
 * The `top` a sticky column needs: 1rem below the page toolbar, or, when the column is taller than the room under the
 * toolbar, far enough up that its bottom stays in view.
 */
export function useStickyTop(ref: RefObject<HTMLElement | null>, enabled: boolean, margin = 16): string {
  const below = `calc(var(--v2-toolbar-sticky-height, 0px) + ${margin}px)`;
  const [top, setTop] = useState(below);
  useIsomorphicLayoutEffect(() => {
    const element = ref.current;
    if (!enabled || !element) return;
    const place = () => {
      const toolbar = Number.parseFloat(getComputedStyle(element).getPropertyValue("--v2-toolbar-sticky-height")) || 0;
      const fits = element.offsetHeight + toolbar + margin * 2 <= window.innerHeight;
      setTop(fits ? below : `${window.innerHeight - element.offsetHeight - margin}px`);
    };
    place();
    window.addEventListener("resize", place);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    observer?.observe(element);
    return () => {
      window.removeEventListener("resize", place);
      observer?.disconnect();
    };
  }, [ref, enabled, margin, below]);
  return top;
}

function getScroller(element: HTMLElement): HTMLElement | null {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const { overflowY } = getComputedStyle(parent);
    if (overflowY === "auto" || overflowY === "scroll") return parent;
  }
  return null;
}

/**
 * The height that makes the column reach down to the bottom of the window, so the bar that closes it (sticky, `mt-auto`)
 * rests at the bottom of the window from the first screen on, and not under a short column in the middle of the page. A
 * column that is longer than that is left alone. The bar's own `bottom` offset is the gap it keeps from the window.
 */
export function useFillViewportHeight(columnRef: RefObject<HTMLElement | null>, barRef: RefObject<HTMLElement | null>) {
  const [minHeight, setMinHeight] = useState<number | undefined>(undefined);
  const measure = useCallback(() => {
    const column = columnRef.current;
    const bar = barRef.current;
    if (!column || !bar) return;
    const gap = Number.parseFloat(getComputedStyle(bar).bottom) || 0;
    const scroller = getScroller(column);
    const viewportBottom = scroller ? scroller.getBoundingClientRect().top + scroller.clientHeight : window.innerHeight;
    const scrolled = scroller ? scroller.scrollTop : window.scrollY;
    const next = Math.max(0, Math.round(viewportBottom - (column.getBoundingClientRect().top + scrolled) - gap));
    setMinHeight((previous) => (previous === next ? previous : next));
  }, [columnRef, barRef]);
  // Runs after every render: what is above the column (a notice, the header) can change its top without a resize.
  useIsomorphicLayoutEffect(measure);
  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);
  return minHeight;
}
