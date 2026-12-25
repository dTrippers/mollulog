import { ExclamationTriangleIcon, ShareIcon } from "@heroicons/react/16/solid";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { Button, v2ButtonClassName } from "~/components/v2/primitives/Button";
import { Popover } from "~/components/v2/primitives/Popover";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { copyTextToClipboard } from "~/lib/clipboard.client";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { studentsMessages } from "./students-messages";

export type ShareStudentGrowthResult = "shared" | "copied" | "cancelled";

function isShareCancelled(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

export async function shareStudentGrowthUrl(url: string): Promise<ShareStudentGrowthResult> {
  // What is shared is the same on both sites, so the title does not follow the language of the page.
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: "학생 성장 상태", url });
      return "shared";
    } catch (error) {
      if (isShareCancelled(error)) {
        return "cancelled";
      }
    }
  }

  await copyTextToClipboard(url);
  return "copied";
}

// Why a link would not show the growth: a private profile cannot be opened, and a private growth view opens as the
// summary. Pressing the button then explains the setting instead of sharing.
export type ShareStudentGrowthBlock = "profile_private" | "growth_private";

type ShareStudentGrowthButtonProps = {
  url: string;
  blockedBy: ShareStudentGrowthBlock | null;
  disabled?: boolean;
  onResult: (result: ShareStudentGrowthResult | "error") => void;
};

export default function ShareStudentGrowthButton({
  url,
  blockedBy,
  disabled = false,
  onResult,
}: ShareStudentGrowthButtonProps) {
  const language = useSiteLanguage();
  const t = studentsMessages[language];
  const blockMessages: Record<ShareStudentGrowthBlock, { title: string; description: string }> = {
    profile_private: { title: t.profilePrivateTitle, description: t.profilePrivateDescription },
    growth_private: { title: t.growthPrivateTitle, description: t.growthPrivateDescription },
  };
  const [sharing, setSharing] = useState(false);
  const [warningOpen, setWarningOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const handleShare = async () => {
    if (disabled || sharing) return;
    if (blockedBy) {
      setWarningOpen((open) => !open);
      return;
    }
    setSharing(true);
    try {
      const result = await shareStudentGrowthUrl(url);
      onResult(result);
      if (result === "shared") trackGoogleAnalyticsEvent("share", { content_type: "student_growth", method: "native" });
      if (result === "copied") trackGoogleAnalyticsEvent("share", { content_type: "student_growth", method: "copy" });
    } catch {
      onResult("error");
    } finally {
      setSharing(false);
    }
  };

  return (
    <>
      <Button
        ref={triggerRef}
        disabled={disabled || sharing}
        aria-haspopup={blockedBy ? "dialog" : undefined}
        aria-expanded={blockedBy ? warningOpen : undefined}
        onClick={handleShare}
      >
        <ShareIcon className="size-4" aria-hidden="true" />
        {sharing ? t.preparingShare : t.share}
      </Button>
      <Popover
        open={warningOpen && blockedBy !== null}
        label={blockedBy ? blockMessages[blockedBy].title : ""}
        lang={language}
        onClose={() => setWarningOpen(false)}
        returnFocusRef={triggerRef}
        className="w-72"
      >
        <div className="space-y-2">
          <div className="flex items-start gap-2">
            <ExclamationTriangleIcon className="mt-0.5 size-4 shrink-0 text-v2-warning" aria-hidden="true" />
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-v2-fg">{blockedBy ? blockMessages[blockedBy].title : null}</p>
              <p className="mt-0.5 text-v2-fg-secondary">{blockedBy ? blockMessages[blockedBy].description : null}</p>
            </div>
          </div>
          <Link to="/edit" className={v2ButtonClassName({ variant: "secondary", size: "sm" })}>
            {t.editProfile}
          </Link>
        </div>
      </Popover>
    </>
  );
}

export type { ShareStudentGrowthButtonProps };
