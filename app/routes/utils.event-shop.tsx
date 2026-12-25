import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { redirect } from "react-router";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { getEventShopDestinationPath, selectEventShopDestination } from "~/domain/event-shop-destination";
import { nowUtcIso } from "~/lib/date-time";
import { defineMessages } from "~/lib/messages";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { getShopAvailableEvents } from "~/models/event-content";
import { EventShopEmptyState } from "./utils.event-shop._components/EventShopEmptyState";

const messages = defineMessages({
  ko: { title: "이벤트 상점 계산기" },
  en: { title: "Event Shop Calculator" },
});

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
  const language = metaSiteLanguage(matches);
  const { title } = messages[language];
  return [
    { title: `${title} | ${SITE_NAMES[language]}` },
    ...socialMeta({ title, pathname: location.pathname, language }),
    ...localizedPageLinks(location.pathname, language),
  ];
};

export default function EventShopUtility() {
  const { title } = messages[useSiteLanguage()];
  return (
    <V2Page width="reading">
      <PageHeader title={title} titleHidden />
      <PageMain>
        <EventShopEmptyState />
      </PageMain>
    </V2Page>
  );
}
