import { Link, useLocation, useRouteError } from "react-router";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { Button } from "~/components/v2/primitives/Button";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { normalizeRouteError } from "~/lib/route-error";
import { messages as contactMessages } from "~/messages/contact/contact";

export function ContactRouteError() {
  const error = useRouteError();
  const location = useLocation();
  const language = useSiteLanguage();
  const text = contactMessages[language];
  const normalized = normalizeRouteError(error, language);
  // The loader's own message is Korean, so the English page says it for the one failure a visitor can act on.
  const message = language !== "ko" && normalized.code === "feedback.not_found" ? text.notFound : normalized.message;
  const isContactIndex = location.pathname === "/contact" || location.pathname === "/contact/";
  const destination = isContactIndex ? "/" : "/contact";
  const linkLabel = isContactIndex ? text.home : text.backToContact;

  return (
    <V2Page width="reading">
      <PageHeader title={normalized.title} />
      <PageMain>
        <section className="rounded-lg bg-v2-surface p-v2-block-p">
          <StatusNotice tone="danger">{message}</StatusNotice>
          <div className="mt-v2-group-gap flex flex-wrap items-center gap-2">
            <Link
              to={destination}
              className={`${v2FocusRing} inline-flex min-h-v2-control-min items-center rounded-md text-sm font-medium text-v2-fg underline underline-offset-4 hover:text-v2-fg-secondary v2-interaction-transition`}
            >
              {linkLabel}
            </Link>
            <Button variant="secondary" onClick={() => window.location.reload()}>
              {text.refresh}
            </Button>
          </div>
        </section>
      </PageMain>
    </V2Page>
  );
}
