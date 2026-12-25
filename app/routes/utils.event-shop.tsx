import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { redirect } from "react-router";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { getEventShopDestinationPath, selectEventShopDestination } from "~/domain/event-shop-destination";
import { nowUtcIso } from "~/lib/date-time";
import { socialMeta } from "~/lib/seo";
import { getShopAvailableEvents } from "~/models/event-content";
import { EventShopEmptyState } from "./utils.event-shop._components/EventShopEmptyState";

export const loader = async ({ context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const publicReadEnv = env;
  const destination = selectEventShopDestination(await getShopAvailableEvents(publicReadEnv, ctx), nowUtcIso());
  if (destination) {
    return redirect(getEventShopDestinationPath(destination.uid));
  }

  return null;
};

// Reached only when no event shop is open or upcoming; otherwise the loader redirects to that event's shop.
export const meta: MetaFunction = ({ location, matches }) => {
  const title = "이벤트 상점 계산기";
  return [
    { title: pageDocumentTitle(`${title} | 몰루로그`, { location, matches }) },
    ...socialMeta({ title, pathname: location.pathname }),
  ];
};

export default function EventShopUtility() {
  return (
    <V2Page width="reading">
      <PageHeader title="이벤트 상점 계산기" titleHidden />
      <PageMain>
        <EventShopEmptyState />
      </PageMain>
    </V2Page>
  );
}
