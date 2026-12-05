import { WindowIcon } from "@heroicons/react/24/outline";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "~/components/v2/primitives/Button";
import { cn } from "~/lib/utils";
import type { LiveGuideState } from "./live-guide";

// A small always-on-top window (Document Picture-in-Picture) with what the picker waits for and the progress, for a
// scan on one monitor where the game covers this page. It shows only what the capture and the page already report.

export const LIVE_GUIDE_WINDOW_TITLE = "아이템 인식 안내";

export const LIVE_GUIDE_COPY: Record<LiveGuideState, string> = {
  waiting: "화면 공유를 기다리고 있어요",
  next: "다음 화면까지 스크롤해 주세요",
  hold: "화면을 잠시 그대로 두면 돼요",
  captured: "캡처했어요",
  finishing: "캡처한 화면을 인식하고 있어요",
  done: "인식이 끝났어요",
};

// One color per guide state, from the design tokens (the PoC used blue for next, amber for hold, green for captured).
const GUIDE_TONE: Record<LiveGuideState, string> = {
  waiting: "bg-v2-surface text-v2-fg",
  next: "bg-v2-accent-subtle text-v2-accent",
  hold: "bg-v2-warning-subtle text-v2-warning",
  captured: "bg-v2-success-subtle text-v2-success",
  finishing: "bg-v2-surface text-v2-fg",
  done: "bg-v2-surface text-v2-fg",
};

// About two lines of the guide at its size above one progress line; the user can resize the window.
const GUIDE_WINDOW_SIZE = { width: 360, height: 168 };

type DocumentPictureInPicture = {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
};

function documentPictureInPicture(scope: unknown): DocumentPictureInPicture | null {
  const api = (scope as { documentPictureInPicture?: DocumentPictureInPicture } | undefined)?.documentPictureInPicture;
  return api && typeof api.requestWindow === "function" ? api : null;
}

/** Whether this browser can open the guide window (Document Picture-in-Picture). */
export function isLiveGuideWindowSupported(scope: unknown = typeof window === "undefined" ? undefined : window): boolean {
  return documentPictureInPicture(scope) !== null;
}

// The window shows the page's own styles: every stylesheet of the page is copied in, and the theme class follows the
// page's while the window is open.
function preparePipDocument(pip: Document): () => void {
  pip.title = LIVE_GUIDE_WINDOW_TITLE;
  for (const sheet of Array.from(document.styleSheets)) {
    const owner = sheet.ownerNode;
    if (owner instanceof HTMLLinkElement) {
      const link = pip.createElement("link");
      link.rel = "stylesheet";
      link.href = owner.href;
      pip.head.appendChild(link);
      continue;
    }
    try {
      const style = pip.createElement("style");
      style.textContent = Array.from(sheet.cssRules, (rule) => rule.cssText).join("\n");
      pip.head.appendChild(style);
    } catch {
      // A stylesheet whose rules cannot be read is skipped.
    }
  }
  const syncTheme = () => {
    pip.documentElement.className = document.documentElement.className;
  };
  syncTheme();
  const observer = new MutationObserver(syncTheme);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

/**
 * The guide window of this page. `open` opens it, or brings it to the front when it is open; it needs the user's
 * activation (a click shortly before). The window closes with the page and is not reopened by itself.
 */
export function useLiveGuideWindow() {
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const windowRef = useRef<Window | null>(null);

  const open = useCallback(async () => {
    const api = documentPictureInPicture(window);
    if (!api) return;
    if (windowRef.current) {
      windowRef.current.focus();
      return;
    }
    const opened = await api.requestWindow(GUIDE_WINDOW_SIZE);
    const stopSync = preparePipDocument(opened.document);
    windowRef.current = opened;
    setPipWindow(opened);
    opened.addEventListener("pagehide", () => {
      stopSync();
      if (windowRef.current !== opened) return;
      windowRef.current = null;
      setPipWindow(null);
    });
  }, []);

  const close = useCallback(() => windowRef.current?.close(), []);

  useEffect(() => () => windowRef.current?.close(), []);

  return { pipWindow, open, close };
}

/** The window's content: the guide line, and under it the progress line the page shows. */
export function LiveGuideContent({ state, progress }: { state: LiveGuideState; progress: string }) {
  return (
    <div
      className={cn("flex min-h-dvh flex-col justify-center gap-3 px-5 py-4 v2-interaction-transition", GUIDE_TONE[state])}
      data-guide-state={state}
    >
      <p className="text-3xl leading-tight font-bold break-keep">{LIVE_GUIDE_COPY[state]}</p>
      <p className="text-base text-v2-fg-secondary tabular-nums">{progress}</p>
    </div>
  );
}

/** Renders the guide into the open window. */
export function LiveGuidePortal({
  pipWindow,
  state,
  progress,
}: {
  pipWindow: Window | null;
  state: LiveGuideState;
  progress: string;
}) {
  if (!pipWindow) return null;
  return createPortal(<LiveGuideContent state={state} progress={progress} />, pipWindow.document.body);
}

/** "안내 창 보기": opens the guide window or brings it to the front. Rendered only where the window can open. */
export function LiveGuideWindowButton({ onOpen }: { onOpen: () => void }) {
  const [supported, setSupported] = useState(false);
  useEffect(() => setSupported(isLiveGuideWindowSupported()), []);
  if (!supported) return null;
  return (
    <Button variant="secondary" onClick={onOpen}>
      <WindowIcon className="size-4" aria-hidden="true" />
      안내 창 보기
    </Button>
  );
}
