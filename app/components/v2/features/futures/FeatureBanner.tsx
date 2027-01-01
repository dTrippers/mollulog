import { InformationCircleIcon } from "@heroicons/react/16/solid";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages as futuresMessages } from "~/messages/futures/futures";
import { FeatureHint } from "../feature-hint";

// Timeline feature hint. Dismissal is saved by the route.
export function FeatureBanner({
  message,
  actionLabel,
  onAction,
  onDismiss,
}: {
  message: string;
  actionLabel: string;
  onAction: () => void;
  onDismiss: () => void;
}) {
  const t = futuresMessages[useSiteLanguage()];
  return (
    <FeatureHint
      Icon={InformationCircleIcon}
      message={message}
      actionLabel={actionLabel}
      onAction={onAction}
      closeLabel={t.close}
      onClose={onDismiss}
    />
  );
}
