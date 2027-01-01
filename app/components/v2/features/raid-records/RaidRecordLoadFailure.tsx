import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages } from "~/messages/raid-records/raid-record-load-failure";
import { Button } from "../../primitives/Button";

export function RaidRecordLoadFailure({
  onRetry,
  retrying = false,
  title,
}: {
  onRetry: () => void;
  retrying?: boolean;
  title?: string;
}) {
  const text = messages[useSiteLanguage()];
  return (
    <div role="alert" className="rounded-lg bg-v2-surface px-v2-block-p py-10 text-center">
      <p className="text-base font-semibold text-v2-fg">{title ?? text.title}</p>
      <Button className="mt-3" onClick={onRetry} disabled={retrying}>
        <ArrowPathIcon className="size-4" aria-hidden="true" />
        {text.retry}
      </Button>
    </div>
  );
}
