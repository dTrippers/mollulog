import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { Button } from "../../primitives/Button";

const messages = defineMessages({
  ko: { title: "기록을 불러오지 못했어요", retry: "다시 시도" },
  en: { title: "Couldn't load your records.", retry: "Try again" },
});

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
