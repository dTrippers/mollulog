import { ArrowPathIcon, ExclamationTriangleIcon } from "@heroicons/react/16/solid";
import {
  type LoaderFunctionArgs,
  Outlet,
  redirect,
  type ShouldRevalidateFunction,
  useLoaderData,
  useLocation,
  useMatches,
  useNavigate,
  useParams,
  useRevalidator,
} from "react-router";
import { ContentMedia } from "~/components/v2/features/futures/ContentMedia";
import { ContentName } from "~/components/v2/features/futures/ContentName";
import { PageHeader, PageNotice, PageToolbar, ScreenTabs, V2Page } from "~/components/v2/layout";
import { Button } from "~/components/v2/primitives/Button";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { timelineContentEventImage } from "~/domain/event-image";
import { selectFutureMediaSource } from "~/domain/futures/futures-view-model";
import { compareInstantAsc, nowUtcIso } from "~/lib/date-time";
import { isCardGamePlanSaveSubmission, isEventShopStateSubmission } from "~/lib/revalidation";
import { isTranslatedLanguage, parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";
import { messages } from "~/messages/event-detail/page";
import { getEventMetadata, getEventMinigameType, getShopAvailableEvents } from "~/models/event-content";
import { getEventMissionAvailability } from "~/models/event-missions";
import { readPageSimulationAvailability } from "~/models/recruitment-pages.server";
import { readTranslatedEventLayout } from "~/views/event-detail-translation";
import { CloudSlashIcon } from "./events.$uid._components/CloudSlashIcon";
import {
  buildEventScreens,
  describeEventPeriod,
  type EventLayoutContext,
  type EventSimulatorAvailability,
  getActiveEventDetailTab,
} from "./events.$uid._components/event-screens";
import { getEventShopAvailability } from "./events.$uid._components/event-shop-availability";
import { useFutureDetailReturn } from "./futures._components/use-futures-navigation";

export { getActiveEventDetailTab } from "./events.$uid._components/event-screens";

// The shop and the overview show the event selector, so the loader reads the shop events for those pages alone.
function hasEventSelector(pathname: string, uid: string) {
  return pathname === `/events/${uid}/shop` || pathname === `/events/${uid}`;
}

export const loader = async ({ context, params, request }: LoaderFunctionArgs) => {
  const uid = params.uid;
  if (!uid) throw new Response("Not Found", { status: 404 });
  const { env, ctx } = context.cloudflare;
  const url = new URL(request.url);

  let eventMetadata: Awaited<ReturnType<typeof getEventMetadata>>;
  try {
    eventMetadata = await getEventMetadata(env, uid, ctx);
  } catch {
    return { status: "unavailable" as const };
  }
  if (!eventMetadata) throw new Response("Not Found", { status: 404 });

  if (eventMetadata.contentType === "live") {
    return redirect(`/lives/${uid}${url.search}`, { status: 301 });
  }

  let minigameType: Awaited<ReturnType<typeof getEventMinigameType>> = null;
  let minigameUnavailable = false;
  try {
    minigameType = await getEventMinigameType(env, eventMetadata);
  } catch {
    minigameUnavailable = true;
  }

  const { sitePath, language } = parseSiteAddress(url.pathname);
  const [shopAvailability, missionAvailability] = await Promise.all([
    getEventShopAvailability(env, eventMetadata),
    getEventMissionAvailability(env, eventMetadata, language),
  ]);
  // The simulator runs on the page's first recruitment period: its BAQL group, a group GL banners confirm from its
  // forecast periods, or a typed forecast part.
  let simulatorAvailability: EventSimulatorAvailability;
  try {
    simulatorAvailability = await readPageSimulationAvailability(env, eventMetadata, { ctx });
  } catch {
    simulatorAvailability = "unavailable";
  }
  const shopEventsRequested = hasEventSelector(sitePath, uid);
  const overviewRequested = sitePath === `/events/${uid}`;
  let shopAvailableEvents: Awaited<ReturnType<typeof getShopAvailableEvents>> = [];
  let shopEventsUnavailable = false;
  if (shopEventsRequested) {
    try {
      shopAvailableEvents = await getShopAvailableEvents(env, ctx);
      // The overview selector always lists the current event, with or without a shop.
      if (
        (eventMetadata.shopAvailable || overviewRequested) &&
        !shopAvailableEvents.some((event) => event.uid === uid)
      ) {
        shopAvailableEvents.push({
          uid,
          name: eventMetadata.name,
          since: eventMetadata.since,
          until: eventMetadata.until,
          isSpoiler: eventMetadata.isSpoiler,
        });
        shopAvailableEvents.sort((a, b) => compareInstantAsc(a.since, b.since));
      }
    } catch {
      shopEventsUnavailable = true;
    }
  }

  // Read by the language of the address: the loader does not run again between the pages of this layout, and a page that
  // is still in Korean shows the Korean names beside it.
  const translation = isTranslatedLanguage(language) ? await readTranslatedEventLayout(env, language, uid, shopAvailableEvents, ctx) : undefined;

  return {
    status: "ready" as const,
    ...(translation ? { translation } : {}),
    eventMetadata,
    // Decided from the server's clock, so the server render and the hydration read the same image files.
    eventImage: timelineContentEventImage({ ...eventMetadata, startAt: eventMetadata.since }, nowUtcIso()),
    minigameType,
    minigameUnavailable,
    shopAvailability,
    missionAvailability,
    simulatorAvailability,
    shopAvailableEvents,
    shopEventsUnavailable,
  };
};

// Moving between a page with the selector and one without keeps this layout mounted, so the loader must run again to
// load or drop the selector's events. Shop state submissions never change the event metadata this loader reads.
export const shouldRevalidate: ShouldRevalidateFunction = (args) =>
  !isEventShopStateSubmission(args) &&
  !isCardGamePlanSaveSubmission(args) &&
  (hasEventSelector(parseSiteAddress(args.currentUrl.pathname).sitePath, args.currentParams.uid ?? "") !==
    hasEventSelector(parseSiteAddress(args.nextUrl.pathname).sitePath, args.nextParams.uid ?? "") ||
    args.defaultShouldRevalidate);

type DetailHandle = { v2HeaderTitleHidden?: boolean };

// Run type as a pill, the period, then the status. A running event gets a live dot.
function headerMeta(
  metadata: NonNullable<Awaited<ReturnType<typeof getEventMetadata>>>,
  timeZone: string,
  language: SiteLanguage,
) {
  const { runType, period, status } = describeEventPeriod(metadata, timeZone, language);
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums [&:lang(en)]:gap-x-4 [&:lang(en)]:overflow-clip">
      {runType ? (
        <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-v2-inset px-2 text-xs font-semibold text-v2-fg-secondary">
          {runType}
        </span>
      ) : null}
      <span>{period}</span>
      <span className={isTranslatedLanguage(language) ? "relative inline-flex items-center" : "contents"}>
        <span className="text-v2-fg-disabled [&:lang(en)]:absolute [&:lang(en)]:-left-2.5" aria-hidden="true">
          ·
        </span>
        {status.kind === "ended" ? (
          <span className="text-v2-fg-disabled">{status.text}</span>
        ) : status.kind === "ongoing" ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="size-[7px] shrink-0 rounded-full bg-v2-success" aria-hidden="true" />
            {status.text}
          </span>
        ) : (
          status.text
        )}
      </span>
    </span>
  );
}

export default function EventPage() {
  const loaderData = useLoaderData<typeof loader>();
  const matches = useMatches();
  const { uid } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const timeZone = useDisplayTimeZone();
  const language = useSiteLanguage();
  const text = messages[language];
  const { navigationState, verifiedFutureReturn, returnToFutures } = useFutureDetailReturn(
    uid,
    location.state,
    (delta) => navigate(delta),
  );

  if (loaderData.status === "unavailable") {
    return (
      <V2Page width="wide">
        <PageHeader title={text.pageTitle} titleHidden back={{ title: text.events, to: "/events" }} />
        <div role="alert" className="flex flex-col items-center gap-2.5 px-6 py-16 text-center">
          <CloudSlashIcon className="size-7 text-v2-fg-tertiary" />
          <p className="text-base font-semibold text-v2-fg">{text.loadFailed}</p>
          <Button className="mt-1" onClick={() => revalidator.revalidate()}>
            <ArrowPathIcon className="size-4" aria-hidden="true" />
            {text.retry}
          </Button>
        </div>
      </V2Page>
    );
  }

  const { eventMetadata, minigameType, minigameUnavailable, shopAvailability, missionAvailability, simulatorAvailability } =
    loaderData;
  const translation = isTranslatedLanguage(language) ? loaderData.translation : undefined;
  const pathname = location.pathname;
  const activeTab = getActiveEventDetailTab(pathname, uid ?? "");
  const headerTitleHidden = matches.some((match) => (match.handle as DetailHandle | undefined)?.v2HeaderTitleHidden);
  const futureLinkState = navigationState ? location.state : undefined;
  const back = verifiedFutureReturn
    ? { title: text.futures, onClick: returnToFutures }
    : { title: text.events, to: "/events" };
  const tabs = buildEventScreens({
    uid: uid ?? "",
    simulatorAvailability,
    minigameType,
    shopAvailability,
    missionAvailability,
    activeTab,
    linkState: futureLinkState,
    language,
  });
  // A failed minigame lookup hides that tab, so the notice names it; other partial failures keep the generic notice.
  const statusMessage = minigameUnavailable
    ? text.minigameFailed
    : shopAvailability === "unavailable" || missionAvailability === "unavailable" || loaderData.shopEventsUnavailable || translation?.unavailable
      ? text.partialFailed
      : null;

  return (
    // Every tab uses the same width and a full-width toolbar row, so switching tabs never moves the tabs or the content.
    <V2Page width="wide" toolbarSpan="full">
      <PageHeader
        title={translation ? <ContentName name={eventMetadata.name} segments={translation.nameSegments} /> : eventMetadata.name}
        meta={headerMeta(eventMetadata, timeZone, language)}
        back={back}
        titleHidden={headerTitleHidden}
        // The same event logo as the futures timeline, beside the title. The overview hides the title, and the logo
        // with it, because its thumbnail already carries both.
        media={
          headerTitleHidden ? undefined : (
            <ContentMedia
              source={selectFutureMediaSource({
                hidden: false,
                isRaid: false,
                boss: null,
                eventImage: loaderData.eventImage,
              })}
              contentType={eventMetadata.contentType}
              typeLabel={gameTerms[language].timelineContentType[eventMetadata.contentType]}
              size="header"
            />
          )
        }
      />
      {/* The overview lists the other screens in its aside instead of the tabs. */}
      {activeTab === "overview" ? null : (
        <PageToolbar>
          <ScreenTabs items={tabs} />
        </PageToolbar>
      )}
      {statusMessage ? (
        <PageNotice>
          <StatusNotice
            tone="danger"
            boxed
            Icon={ExclamationTriangleIcon}
            className="items-center"
            action={
              <Button size="sm" onClick={() => revalidator.revalidate()}>
                <ArrowPathIcon className="size-4" aria-hidden="true" />
                {text.retry}
              </Button>
            }
          >
            {statusMessage}
          </StatusNotice>
        </PageNotice>
      ) : null}
      <Outlet
        context={
          {
            screens: tabs,
            events: translation?.events ?? loaderData.shopAvailableEvents,
            period: describeEventPeriod(eventMetadata, timeZone, language),
          } satisfies EventLayoutContext
        }
      />
    </V2Page>
  );
}
