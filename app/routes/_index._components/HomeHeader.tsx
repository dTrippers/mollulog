import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { CalendarDaysIcon, CheckCircleIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages as navigation } from "~/messages/layout/navigation-menu";
import { messages } from "~/messages/home/home-header";

// The page title and the link to the full schedule sit above both the main column and the aside.
export function HomeHeader() {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    <header className="flex items-start justify-between gap-4">
      <h1 className="min-w-0 text-xl font-bold text-v2-fg md:text-2xl">{t.title}</h1>
      <Link
        to="/futures"
        aria-label={t.schedule}
        className="inline-flex min-h-v2-row-min shrink-0 items-center gap-1.5 text-sm font-medium text-v2-fg-secondary hover:text-v2-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
      >
        <CalendarDaysIcon aria-hidden="true" className="size-4" />
        {language === "en" ? (
          <>
            <span className="max-[23rem]:hidden">{t.schedule}</span>
            <span className="min-[23rem]:hidden">{navigation.en.menus.futures.mobileName}</span>
          </>
        ) : (
          t.schedule
        )}
        <ChevronRightIcon aria-hidden="true" className="size-4" />
      </Link>
    </header>
  );
}

// Shown under the header after leaving the service. The copy is the approved 탈퇴 안내: a check, the title, and the body on
// a second line, on a subtle success background.
export function HomeAccountLeftNotice() {
  const t = messages[useSiteLanguage()];
  return (
    <div role="status" className="flex items-start gap-3 rounded-lg bg-v2-success-subtle px-v2-block-p py-2.5">
      <CheckCircleIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-v2-success" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-sm font-semibold text-v2-fg">{t.leftTitle}</p>
        <p className="text-sm text-v2-fg-secondary">{t.leftBody}</p>
      </div>
    </div>
  );
}
