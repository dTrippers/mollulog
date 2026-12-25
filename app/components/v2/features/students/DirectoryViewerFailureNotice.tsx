import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { Button } from "../../primitives/Button";

const messages = defineMessages({
  ko: { failed: "내 기록을 불러오지 못했어요", retry: "다시 시도" },
  en: { failed: "Couldn't load your records", retry: "Try again" },
});

export function DirectoryViewerFailureNotice({ onRetry }: { onRetry: () => void }) {
  const t = messages[useSiteLanguage()];
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-v2-surface px-v2-block-p py-3">
      <p className="text-sm text-v2-fg">{t.failed}</p>
      <Button variant="text" className="px-2 text-sm" onClick={onRetry}>
        {t.retry}
      </Button>
    </div>
  );
}
