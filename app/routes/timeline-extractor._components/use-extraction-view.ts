import { useEffect, useEffectEvent, useState } from "react";
import { type ExtractionView, extractionRefreshPath } from "./extraction-view";

export const EXTRACTION_REFRESH_MS = 2_000;
const EXTRACTION_REFRESH_TIMEOUT_MS = 10_000;

// The page's extraction, read again while it waits or runs: one request at a time, none while the tab is hidden. A
// failed read keeps the last state and the next one tries again. `onGone` runs once, and the reading ends, when the account
// can no longer open the extraction.
export function useExtractionView(loaded: ExtractionView, onGone: () => void): ExtractionView {
  const [state, setState] = useState({ loaded, view: loaded });
  // A new load of the page replaces what the refresh has read.
  if (state.loaded !== loaded) setState({ loaded, view: loaded });
  const view = state.loaded === loaded ? state.view : loaded;
  const { uid, status } = view.extraction;
  const active = status === "queued" || status === "running";

  const handleGone = useEffectEvent(onGone);

  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let timer: number | undefined;
    let request: AbortController | null = null;
    const cancelTimer = () => {
      window.clearTimeout(timer);
      timer = undefined;
    };
    const schedule = (delay: number) => {
      if (stopped || document.hidden || request || timer !== undefined) return;
      timer = window.setTimeout(() => void refresh(), delay);
    };
    const refresh = async () => {
      timer = undefined;
      if (stopped || document.hidden || request) return;
      const controller = new AbortController();
      request = controller;
      const timeout = window.setTimeout(() => controller.abort(), EXTRACTION_REFRESH_TIMEOUT_MS);
      try {
        const response = await fetch(extractionRefreshPath(uid), { signal: controller.signal });
        if (response.status === 404 && !stopped) {
          stopped = true;
          handleGone();
        } else if (response.ok) {
          const next = (await response.json()) as ExtractionView;
          // An answer that comes late, after the page moved on, changes nothing.
          if (!stopped && next.extraction.uid === uid) setState({ loaded, view: next });
        }
      } catch {
        // The last state stays on screen.
      } finally {
        window.clearTimeout(timeout);
        request = null;
        schedule(EXTRACTION_REFRESH_MS);
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) cancelTimer();
      else schedule(0);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    schedule(EXTRACTION_REFRESH_MS);
    return () => {
      stopped = true;
      cancelTimer();
      request?.abort();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [active, loaded, uid]);

  return view;
}
