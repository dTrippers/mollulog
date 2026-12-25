import { ArrowPathIcon, CheckIcon, XMarkIcon } from "@heroicons/react/16/solid";
import { useEffect, useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../layout/styles";

const messages = defineMessages({
  ko: { saving: "저장 중...", failed: "저장하지 못했어요", retry: "다시 시도", close: "닫기", saved: "저장됨" },
  en: { saving: "Saving...", failed: "Couldn't save", retry: "Try again", close: "Close", saved: "Saved" },
});

// Autosave status in the bottom-right corner. Saving and saved show briefly; a failure stays until it is dismissed or
// retried, and the edited values stay on screen meanwhile.
export function SaveToast({
  saving,
  saved = false,
  failed,
  onRetry,
  aboveActionBar = false,
}: {
  saving: boolean;
  saved?: boolean;
  failed: boolean;
  onRetry?: () => void;
  // Stacked layouts float an action or result bar at the bottom; the toast sits above it.
  aboveActionBar?: boolean;
}) {
  const t = messages[useSiteLanguage()];
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    if (!failed || saving) setDismissed(false);
  }, [failed, saving]);
  const showFailure = !saving && failed && !dismissed;
  const showSaved = !saving && !showFailure && saved;
  if (!saving && !showFailure && !showSaved) return null;

  return (
    <div
      role={showFailure ? "alert" : "status"}
      className={cn(
        "fixed right-4 z-layer-toast inline-flex items-center gap-2 v2-floating-inverse rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap shadow-lg backdrop-blur-md md:right-8 lg:bottom-4",
        aboveActionBar ? "bottom-[calc(var(--mobile-bottom-offset)+5.5rem)]" : "bottom-[var(--mobile-bottom-offset)]",
      )}
    >
      {saving ? (
        <>
          <ArrowPathIcon className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {t.saving}
        </>
      ) : showFailure ? (
        <>
          {t.failed}
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className={cn("cursor-pointer rounded-sm font-semibold underline underline-offset-2", v2FocusRing)}
            >
              {t.retry}
            </button>
          ) : null}
          <button
            type="button"
            aria-label={t.close}
            onClick={() => setDismissed(true)}
            className={cn(
              "inline-flex cursor-pointer rounded-sm opacity-60 hover:opacity-100 v2-interaction-transition",
              v2FocusRing,
            )}
          >
            <XMarkIcon className="size-4" aria-hidden="true" />
          </button>
        </>
      ) : (
        <>
          <CheckIcon className="size-4" aria-hidden="true" />
          {t.saved}
        </>
      )}
    </div>
  );
}
