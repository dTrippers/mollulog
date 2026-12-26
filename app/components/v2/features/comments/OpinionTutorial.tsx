import { EyeSlashIcon } from "@heroicons/react/16/solid";
import type { RefObject } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages as commentMessages } from "~/messages/comments/comment";
import { FeatureHint } from "../feature-hint";

// Explains the opinion-hiding setting once per visit. 설정 보기 opens the filter panel, and the close control dismisses it.
// The notice is the feature hint at full sheet width.
export function OpinionTutorial({
  onOpenSettings,
  onDismiss,
  dismissRef,
}: {
  onOpenSettings: () => void;
  onDismiss: () => void;
  dismissRef?: RefObject<HTMLButtonElement | null>;
}) {
  const t = commentMessages[useSiteLanguage()];
  return (
    <FeatureHint
      Icon={EyeSlashIcon}
      message={t.tutorialMessage}
      actionLabel={t.tutorialAction}
      onAction={onOpenSettings}
      closeLabel={t.tutorialClose}
      onClose={onDismiss}
      closeRef={dismissRef}
      fullWidth
    />
  );
}
