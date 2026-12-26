import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages } from "~/messages/students/directory-viewer-failure-notice";
import { Button } from "../../primitives/Button";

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
