import { useEffect, useRef } from "react";

export type LeaveReason = "pagehide" | "unmount";

/**
 * Calls `listener` when the page is hidden, by closing it, leaving it, or switching to another tab or app, and returns
 * the function that stops it. Closing a page calls it twice. A phone browser ended from the app switcher sends no
 * `pagehide`, so the switch away, after which the page may also come back, is the last event it is sure to get.
 */
function onPageHidden(listener: () => void): () => void {
  const onVisibilityChange = () => {
    if (document.visibilityState === "hidden") listener();
  };
  window.addEventListener("pagehide", listener);
  document.addEventListener("visibilitychange", onVisibilityChange);
  return () => {
    window.removeEventListener("pagehide", listener);
    document.removeEventListener("visibilitychange", onVisibilityChange);
  };
}

/** Calls `flush` when the page is hidden and when the component unmounts, with the closure of the latest render. */
export function useFlushOnLeave(flush: (reason: LeaveReason) => void): void {
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => {
    const stop = onPageHidden(() => flushRef.current("pagehide"));
    return () => {
      stop();
      flushRef.current("unmount");
    };
  }, []);
}

/** Posts a save that still arrives while the page is going away. Browsers cap all such bodies at 64 KiB together. */
export function sendOnLeave(url: string, body: unknown): void {
  try {
    void fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Nothing more can be done while the page is leaving.
  }
}

/** Calls `send` once `running` has settled, so the server gets the two in order; at once if the page hides first. */
export function sendAfter(running: Promise<unknown>, send: () => void): void {
  let sent = false;
  const sendOnce = () => {
    if (sent) return;
    sent = true;
    stop();
    send();
  };
  const stop = onPageHidden(sendOnce);
  void running.then(sendOnce, sendOnce);
}
