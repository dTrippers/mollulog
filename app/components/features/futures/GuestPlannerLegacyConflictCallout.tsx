import { ExclamationCircleIcon } from "@heroicons/react/20/solid";
import { Button, Callout } from "~/components/primitives";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages } from "~/messages/planner-import/guest-planner-legacy-conflict-callout";

export default function GuestPlannerLegacyConflictCallout({ to, className }: { to?: string; className?: string }) {
  const t = messages[useSiteLanguage()];
  return (
    <Callout
      tone="warning"
      Icon={ExclamationCircleIcon}
      title={t.title}
      description={t.description}
      className={className}
    >
      {to && (
        <div className="mt-2">
          <Button text={t.review} to={to} size="sm" variant="primary" />
        </div>
      )}
    </Callout>
  );
}
