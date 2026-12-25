import { FunnelIcon } from "@heroicons/react/24/outline";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { MobileActionBar, PageAside, PageHeader, PageMain, PanelSheet, V2Page } from "~/components/v2/layout";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { nowUtcIso } from "~/lib/date-time";
import { getGoogleAnalyticsResultBucket, trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { canonicalLink, socialMeta } from "~/lib/seo";
import { type EventFilterState, filterEventList } from "~/views/event-list-filter";
import { getEventList } from "~/views/events";
import { EventCard } from "./events._index._components/EventCard";
import { EventFilterPanel } from "./events._index._components/EventFilterPanel";

const FILTER_PANEL_ID = "event-filter";
const FILTER_PANEL_TITLE = "이벤트 필터";

const defaultFilter: EventFilterState = {
  onlyUpcoming: false,
  search: "",
};

export const meta: MetaFunction = ({ location, matches }) => {
  const title = "블루 아카이브 이벤트";
  const description = "블루 아카이브의 이벤트 개최 일정을 확인해보세요";
  return [
    { title: pageDocumentTitle(`${title} | 몰루로그`, { location, matches }) },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname }),
    canonicalLink(location.pathname),
  ];
};

export const loader = async ({ context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const now = nowUtcIso();
  const publicReadEnv = env;
  return { events: await getEventList(publicReadEnv, now, false, ctx), now };
};

export default function EventsIndex() {
  const { events, now } = useLoaderData<typeof loader>();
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
      ? `총 ${events.length.toLocaleString()}개`
      : `총 ${events.length.toLocaleString()}개 중 ${filteredEvents.length.toLocaleString()}개 표시`;

  return (
    <V2Page width="wide">
      <PageHeader title="이벤트" description="블루 아카이브의 이벤트 개최 일정을 확인해보세요" />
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
            {events.length > 0 ? "필터 조건에 맞는 이벤트가 없어요." : "표시할 이벤트가 없어요."}
          </p>
        )}
      </PageMain>
      <PageAside>
        <PanelSheet panelId={FILTER_PANEL_ID} title={FILTER_PANEL_TITLE} description={countText} Icon={FunnelIcon}>
          <EventFilterPanel filter={filter} onFilterChange={updateFilter} />
        </PanelSheet>
      </PageAside>
      <MobileActionBar panels={[{ panelId: FILTER_PANEL_ID, title: FILTER_PANEL_TITLE, Icon: FunnelIcon }]} />
    </V2Page>
  );
}
