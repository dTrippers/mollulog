import { FunnelIcon } from "@heroicons/react/24/outline";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { MobileActionBar, PageAside, PageHeader, PageMain, PanelSheet, V2Page } from "~/components/v2/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { nowUtcIso } from "~/lib/date-time";
import { getGoogleAnalyticsResultBucket, trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import { messages } from "~/messages/events/page";
import { type EventFilterState, filterEventList } from "~/views/event-list-filter";
import { getEventList } from "~/views/events";
import { EventCard } from "./events._index._components/EventCard";
import { EventFilterPanel } from "./events._index._components/EventFilterPanel";

const FILTER_PANEL_ID = "event-filter";

const defaultFilter: EventFilterState = {
  onlyUpcoming: false,
  search: "",
};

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

export const loader = async ({ request, context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const now = nowUtcIso();
  const publicReadEnv = env;
  return { events: await getEventList(publicReadEnv, now, false, ctx, language), now };
};

export default function EventsIndex() {
  const { events, now } = useLoaderData<typeof loader>();
  const language = useSiteLanguage();
  const t = messages[language];
  const [filter, setFilter] = useState<EventFilterState>(defaultFilter);
  const filteredEvents = useMemo(() => filterEventList(events, filter, now), [events, filter, now]);
  const searchResultCountRef = useRef(filteredEvents.length);
  searchResultCountRef.current = filteredEvents.length;
  const updateFilter = (nextFilter: EventFilterState) => {
    if (filter.onlyUpcoming !== nextFilter.onlyUpcoming) {
      trackGoogleAnalyticsEvent("filter_apply", { scope: "events", filter: "onlyUpcoming" });
    }
    setFilter(nextFilter);
  };

  useEffect(() => {
    if (!filter.search.trim()) return;
    const timer = window.setTimeout(() => {
      trackGoogleAnalyticsEvent("search", {
        scope: "events",
        result_bucket: getGoogleAnalyticsResultBucket(searchResultCountRef.current),
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [filter.search]);
  const countText =
    events.length === filteredEvents.length
      ? t.total({ total: events.length.toLocaleString() })
      : t.filtered({ total: events.length.toLocaleString(), shown: filteredEvents.length.toLocaleString() });

  return (
    <V2Page width="wide">
      <PageHeader title={t.title} description={t.description} />
      <PageMain>
        {filteredEvents.length > 0 ? (
          // Auto-fill keeps the track width when a filter leaves one or two results, so a card never stretches across the row.
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(18rem,100%),1fr))] gap-3">
            {filteredEvents.map((event) => (
              <li key={event.uid}>
                <EventCard event={event} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-lg bg-v2-surface p-v2-block-p text-sm text-v2-fg-secondary">
            {events.length > 0 ? t.noMatch : t.empty}
          </p>
        )}
      </PageMain>
      <PageAside>
        <PanelSheet panelId={FILTER_PANEL_ID} title={t.filterTitle} description={countText} Icon={FunnelIcon}>
          <EventFilterPanel filter={filter} onFilterChange={updateFilter} />
        </PanelSheet>
      </PageAside>
      <MobileActionBar panels={[{ panelId: FILTER_PANEL_ID, title: t.filterTitle, Icon: FunnelIcon }]} />
    </V2Page>
  );
}
