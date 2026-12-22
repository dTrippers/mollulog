import { ShareIcon } from "@heroicons/react/24/outline";
import { useEffect, useRef, useState } from "react";
import { useLocation, useMatches } from "react-router";
import { TooltipBubble } from "~/components/v2/primitives/Tooltip";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { isPageShareHidden, resolvePageShareUrl } from "~/lib/page-share";
import { sharePage } from "~/lib/page-share.client";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../styles";

const COPY_RESULT_MESSAGES = {
  copied: "링크를 복사했어요",
  copy_failed: "링크를 복사하지 못했어요",
} as const;

const COPY_RESULT_DURATION_MS = 2000;

// Shares the page being viewed through the system share sheet, or copies its link where there is none. Routes that a
// link would not open the same way for someone else hide it through `handle.pageShare`.
export function MobilePageShareButton() {
  const matches = useMatches();
  const { search } = useLocation();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [copyResult, setCopyResult] = useState<keyof typeof COPY_RESULT_MESSAGES | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  if (isPageShareHidden(matches, new URLSearchParams(search))) {
    return null;
  }

  const showCopyResult = (result: keyof typeof COPY_RESULT_MESSAGES) => {
    setCopyResult(result);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopyResult(null), COPY_RESULT_DURATION_MS);
  };

  const share = async () => {
    const url = resolvePageShareUrl(matches, window.location.href);
    const result = await sharePage({ title: document.title, url });
    if (result === "shared") {
      trackGoogleAnalyticsEvent("share", { content_type: "page", method: "native" });
    } else if (result === "copied") {
      trackGoogleAnalyticsEvent("share", { content_type: "page", method: "copy" });
      showCopyResult(result);
    } else if (result === "copy_failed") {
      showCopyResult(result);
    }
  };

  const message = copyResult ? COPY_RESULT_MESSAGES[copyResult] : "";
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={cn(
          "inline-flex size-9 items-center justify-center rounded-md bg-transparent text-v2-fg hover:bg-v2-hover v2-interaction-transition",
          v2FocusRing,
        )}
        onClick={() => void share()}
        aria-label="공유하기"
      >
        <ShareIcon className="size-5" strokeWidth={2} aria-hidden="true" />
      </button>
      <TooltipBubble open={copyResult !== null} anchorRef={buttonRef} prefer="below" hiddenFromAssistiveTech>
        {message}
      </TooltipBubble>
      <span className="sr-only" role="status">
        {message}
      </span>
    </>
  );
}
