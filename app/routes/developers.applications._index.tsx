import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { Squares2X2Icon } from "@heroicons/react/24/outline";
import type { HeadersFunction, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, Link, useLoaderData } from "react-router";
import { PageMain } from "~/components/v2/layout/PageMain";
import { getV2LinkTransitionProps } from "~/components/v2/layout/screen-transition";
import { v2ButtonClassName } from "~/components/v2/primitives/Button";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { getOAuthAccessTokenLifetimeSeconds } from "~/domain/mollulog-api-guide";
import { getDeveloperScopeSummary, resolveApiDocumentUrls } from "~/domain/mollulog-api-spec";
import { getApiScopeText } from "~/locales/api-scope-messages";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { sanitizeErrorForLogging } from "~/lib/privacy-scrub";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { messages as applicationMessages } from "~/messages/developers/application";
import { getOAuthApplications } from "~/models/mollulog-oauth";
import { OAuthGuide } from "./developers._components/OAuthGuide";
import { requireOAuthAppManager } from "./developers._components/requireOAuthAppManager";

export const meta: MetaFunction = ({ matches }) => {
  const language = metaSiteLanguage(matches);
  return [{ title: `${applicationMessages[language].listTitle} | ${SITE_NAMES[language]}` }];
};

const privateHeaders = { "Cache-Control": "private, no-store" };
export const headers: HeadersFunction = ({ parentHeaders }) => {
  const responseHeaders = new Headers(parentHeaders);
  responseHeaders.set("Cache-Control", privateHeaders["Cache-Control"]);
  return responseHeaders;
};

// The signed-in person's own OAuth applications.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { env, ctx } = context.cloudflare;
  const access = await requireOAuthAppManager(env, request, ctx);
  if (access instanceof Response) return access;

  const oauth = {
    authorizeUrl: `${env.HOST.replace(/\/+$/, "")}/oauth/authorize`,
    tokenUrl: `${resolveApiDocumentUrls(env.API_HOST, request.url).origin}/oauth/token`,
    expiresIn: getOAuthAccessTokenLifetimeSeconds(new Date()),
  };
  try {
    const applications = await getOAuthApplications(env, access, { ctx });
    return data(
      {
        applications: applications.map(({ uid, name, scopes }) => ({ uid, name, scopes })),
        loadError: false,
        oauth,
      },
      { headers: privateHeaders },
    );
  } catch (error) {
    console.error("[developers/applications] failed to load OAuth applications", sanitizeErrorForLogging(error));
    return data({ applications: [], loadError: true, oauth }, { headers: privateHeaders });
  }
}

export default function DeveloperApplications() {
  const { applications, loadError, oauth } = useLoaderData<typeof loader>();
  const language = useSiteLanguage();
  const t = applicationMessages[language];

  return (
    <PageMain>
      <div className="@container space-y-v2-block-gap">
        <header className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold">{t.heading}</h2>
          <Link
            to="/developers/applications/new"
            className={v2ButtonClassName({ variant: "primary", className: "disabled:bg-v2-inset" })}
            {...getV2LinkTransitionProps("crossfade")}
          >
            {t.newApplication}
          </Link>
        </header>
        {loadError ? (
          <p role="alert" className="text-sm text-v2-danger">
            {t.loadFailed}
          </p>
        ) : applications.length === 0 ? (
          <section className="flex flex-col items-center justify-center gap-3 rounded-lg bg-v2-surface px-v2-block-p py-8 text-center">
            <Squares2X2Icon aria-hidden="true" className="size-8 text-v2-fg-tertiary" />
            <h3 className="text-base font-semibold">{t.empty}</h3>
          </section>
        ) : (
          <nav aria-label={t.myApplications}>
            <ul className="overflow-hidden rounded-lg bg-v2-surface">
              {applications.map((application) => (
                <li key={application.uid}>
                  <Link
                    to={`/developers/applications/${application.uid}`}
                    className="flex min-h-v2-row-min min-w-0 items-center gap-3 px-4 py-3 text-v2-fg transition-colors hover:bg-v2-filled-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
                    {...getV2LinkTransitionProps("crossfade")}
                  >
                    <Squares2X2Icon aria-hidden="true" className="size-4 shrink-0 text-v2-fg-tertiary" />
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
                      <span className="min-w-0 flex-[1_1_auto] break-words">
                        <ForeignText>{application.name}</ForeignText>
                      </span>
                      <span className="ml-auto max-w-full shrink-0 break-words text-right text-sm text-v2-fg-tertiary">
                        {getDeveloperScopeSummary(application.scopes, getApiScopeText(language).names)}
                      </span>
                    </span>
                    <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 text-v2-fg-tertiary" />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <OAuthGuide authorizeUrl={oauth.authorizeUrl} tokenUrl={oauth.tokenUrl} expiresIn={oauth.expiresIn} />
      </div>
    </PageMain>
  );
}
