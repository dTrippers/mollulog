import { useEffect } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData, useLocation, useRevalidator, useRouteError } from "react-router";
import { LoadFailureState } from "~/components/v2/features/students/LoadFailureState";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { captureClientError } from "~/lib/observability.client";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import { messages } from "~/messages/raids/page";
import { getRaidPortalData } from "~/views/raid-portal";
import RaidPortalScreen from "./raids._components/RaidPortalScreen";

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  const { metaTitle: title, description } = messages[language];
  return [
    { title: `${title} | ${SITE_NAMES[language]}` },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname, language }),
    ...localizedPageLinks(location.pathname, language),
  ];
};

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  return getRaidPortalData(env, ctx, false, parseSiteAddress(new URL(request.url).pathname).language);
};

export function ErrorBoundary() {
  const error = useRouteError();
  const location = useLocation();
  const revalidator = useRevalidator();
  const t = messages[useSiteLanguage()];

  useEffect(() => {
    captureClientError(error, { source: "raids._index.error_boundary", location: location.pathname });
  }, [error, location.pathname]);

  return (
    <V2Page width="wide">
      <PageHeader title={t.title} />
      <PageMain>
        <LoadFailureState title={t.loadFailed} onRetry={() => revalidator.revalidate()} />
      </PageMain>
    </V2Page>
  );
}

export default function RaidsPortalPage() {
  const data = useLoaderData<typeof loader>();
  const t = messages[useSiteLanguage()];

  return (
    <V2Page width="wide">
      <PageHeader title={t.title} description={t.description} />
      <PageMain>
        <RaidPortalScreen {...data} />
      </PageMain>
    </V2Page>
  );
}
