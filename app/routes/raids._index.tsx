import { useEffect } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData, useLocation, useRevalidator, useRouteError } from "react-router";
import { LoadFailureState } from "~/components/v2/features/students/LoadFailureState";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { captureClientError } from "~/lib/observability.client";
import { canonicalLink, socialMeta } from "~/lib/seo";
import { getRaidPortalData } from "~/views/raid-portal";
import RaidPortalScreen from "./raids._components/RaidPortalScreen";

const PAGE_TITLE = "총력전·대결전";
const PAGE_DESCRIPTION = "총력전·대결전 일정과 시즌 통계, 상위권 편성, 공략 영상을 한곳에서 확인해보세요.";

export const meta: MetaFunction = ({ location, matches }) => {
  const title = "총력전·대결전 정보";
  return [
    { title: pageDocumentTitle(`${title} | 몰루로그`, { location, matches }) },
    { name: "description", content: PAGE_DESCRIPTION },
    ...socialMeta({ title, description: PAGE_DESCRIPTION, pathname: location.pathname }),
    canonicalLink(location.pathname),
  ];
};

export const loader = async ({ context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  return getRaidPortalData(env, ctx);
};

export function ErrorBoundary() {
  const error = useRouteError();
  const location = useLocation();
  const revalidator = useRevalidator();

  useEffect(() => {
    captureClientError(error, { source: "raids._index.error_boundary", location: location.pathname });
  }, [error, location.pathname]);

  return (
    <V2Page width="wide">
      <PageHeader title={PAGE_TITLE} />
      <PageMain>
        <LoadFailureState title="총력전·대결전 정보를 불러오지 못했어요" onRetry={() => revalidator.revalidate()} />
      </PageMain>
    </V2Page>
  );
}

export default function RaidsPortalPage() {
  const data = useLoaderData<typeof loader>();

  return (
    <V2Page width="wide">
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />
      <PageMain>
        <RaidPortalScreen {...data} />
      </PageMain>
    </V2Page>
  );
}
