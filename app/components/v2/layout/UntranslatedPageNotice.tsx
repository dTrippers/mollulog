import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useUntranslatedPage } from "~/contexts/SiteLanguageContext";
import type { TranslatedLanguage } from "~/lib/site-language";

// Every screen exists in Korean, so only the other languages need the notice.
const NOTICES: Record<TranslatedLanguage, string> = {
  en: "This page isn't available in English yet.",
  ja: "このページはまだ日本語に対応していません。",
};

type UntranslatedPageNoticeProps = {
  // "title": under the page's title, which the shared page headers render. "content": above the content, which the root
  // renders for every page. The stylesheet hides the second one while the page has the first.
  placement: "title" | "content";
  className?: string;
};

// Says that the page is still in Korean. The readiness list decides where it shows (see `isSitePathReady`), so no route
// renders it.
export function UntranslatedPageNotice({ placement, className }: UntranslatedPageNoticeProps) {
  const page = useUntranslatedPage();
  if (!page) return null;
  return (
    <div lang={page.addressLanguage} data-untranslated-notice={placement} className={className}>
      <StatusNotice tone="neutral" boxed>
        {NOTICES[page.addressLanguage]}
      </StatusNotice>
    </div>
  );
}
