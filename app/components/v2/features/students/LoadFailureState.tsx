import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { Button } from "../../primitives/Button";

const messages = defineMessages({
  ko: { studentListFailed: "학생 목록을 불러오지 못했어요", retry: "다시 시도" },
  en: { studentListFailed: "Couldn't load the student list", retry: "Try again" },
});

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
