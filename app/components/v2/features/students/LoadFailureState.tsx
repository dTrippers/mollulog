import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages } from "~/messages/students/load-failure-state";
import { Button } from "../../primitives/Button";

export function LoadFailureState({
  onRetry,
  title,
}: {
  onRetry: () => void;
  title?: string;
}) {
  const t = messages[useSiteLanguage()];
  return (
    <div className="flex justify-center py-16">
      <div role="alert" className="w-full max-w-xl rounded-lg bg-v2-surface p-v2-block-p">
        <p className="text-base leading-[1.4] font-semibold text-v2-fg">{title ?? t.studentListFailed}</p>
        <Button variant="secondary" className="mt-3" onClick={onRetry}>
          <ArrowPathIcon className="size-4" aria-hidden="true" />
          {t.retry}
        </Button>
      </div>
    </div>
  );
}
