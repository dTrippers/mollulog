import { ListBulletIcon } from "@heroicons/react/16/solid";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { Fragment, type ReactNode } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { Link, redirect, useFetcher, useLoaderData, useOutletContext, useRevalidator } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { EventOverviewHero } from "~/components/v2/features/events/EventOverviewHero";
import { ContentName } from "~/components/v2/features/futures/ContentName";
import { RecruitmentStudentCard } from "~/components/v2/features/students/RecruitmentStudentCard";
import { RecruitmentStudentCardRail } from "~/components/v2/features/students/RecruitmentStudentCardRail";
import { AsideLinks, PageAside, PageMain, PanelSheet } from "~/components/v2/layout";
import { Button } from "~/components/v2/primitives/Button";
import { HintChip } from "~/components/v2/primitives/HintChip";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { type ContentNameSegments, contentNameForMeta } from "~/domain/english-content-name";
import { groupEventRecruitments } from "~/domain/event-recruitment-groups";
import { calendarDayDifference } from "~/domain/home-portal";
import { getRecruitmentFavoriteKey, recruitmentEntryKey } from "~/domain/recruitment-identity";
import { getAvailableFreeRecruitmentPulls, RECRUITMENT_STACK_GUIDE_EVENT_UID } from "~/domain/recruitment-notice";
import { getRecruitmentPeriodNoticeKind } from "~/domain/recruitment-period-notice";
import { formatInstant, isInstantAfter, nowUtcIso, toUtcIso, type UtcIsoString } from "~/lib/date-time";
import type { GameTextLanguage } from "~/lib/game-text";
import { conjunctionParticle } from "~/lib/korean";
import { defineMessages } from "~/lib/messages";
import { captureServerError, getLogger } from "~/lib/observability.server";
import { DEFAULT_OPEN_GRAPH_IMAGE_URL, localizedPageLinks, metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import { getNestedContentComments } from "~/models/content.server";
import { getEventMetadata, getEventMinigameType } from "~/models/event-content";
import {
  favoriteStudent,
  getFavoritedCounts,
  getUserFavoritedStudents,
  unfavoriteStudent,
} from "~/models/favorite-students";
import { getRecruitmentGroupByUidStrict } from "~/models/recruitment";
import {
  type PageRecruitment,
  pagePrimaryRecruitmentPeriod,
  pageRecruitmentGroupUids,
  pageRecruitmentList,
  readPageRecruitments,
  readRecruitmentGroupPageIndex,
  readRecruitmentPagesSource,
} from "~/models/recruitment-pages.server";
import { getHideRecruitmentOpinions } from "~/models/sensei";
import type { TimelineContent } from "~/models/timeline-content";
import { getDatedRecruitmentGroupTimelineContents, getTimelineContent } from "~/models/timeline-dates.server";
import { readEnglishEventOverview } from "~/views/event-detail-english";
import { EventOpinions } from "./events.$uid._components/EventOpinions";
import type { EventLayoutContext } from "./events.$uid._components/event-screens";
import { type EventShopPortalData, getEventShopPortalData } from "./events.$uid._components/event-shop-availability";
import { RecruitmentStackGuide } from "./events.$uid._components/RecruitmentStackGuide";
import { EventShopPicker } from "./events.$uid._components/shop/EventShopPicker";

const messages = defineMessages({
  ko: {
    recruitStudents: "모집 학생",
    recruitmentFailed: "모집 정보를 불러오지 못했어요",
    retry: "다시 시도",
    noRecruitStudents: "이 이벤트에는 모집 학생이 없어요",
    pickupStudents: "픽업 대상 학생",
    pickupRoundBefore: "",
    pickupRoundAfter: "차 픽업 · ",
    nonPickupStudents: "픽업 외 모집 가능",
    noPickupLabel: "픽업 불가",
    noPickupNotice: "아래 학생은 ‘픽뚫’로만 모집할 수 있고, 모집 포인트(천장)로는 교환할 수 없어요",
    selectEvent: "이벤트 선택",
    eventMenu: "이벤트 메뉴",
    period: "모집 기간",
    periodEnded: " · 끝났어요",
    endsBefore: (days: number) => `이벤트보다 ${days}일 먼저 끝나요`,
    endsAfter: (days: number) => `이벤트보다 ${days}일 늦게 끝나요`,
    differentStart: "이벤트와 시작일이 달라요",
    method: "모집 방식",
    fes: "페스",
    fesRate: "★3 확률 6%",
    methodTitle: (label: string) => `${label} 모집`,
    fesTitle: "페스 모집",
    fesDescription: "★3 학생 모집 확률이 6%로 상승해요. 단, 픽업 확률은 유지돼요.",
    archive: "아카이브",
    archiveDescription:
      "아래 학생 중 한 명을 지정하여 픽업 모집할 수 있어요. 대상 학생들은 이후 모집에서 등장하지 않아요. 모집 포인트(천장)는 만료되지 않고 무기한 유지돼요.",
    recollect: "리콜렉트",
    recollectDescription:
      "아래 학생 중 한 명을 지정하여 픽업 모집할 수 있어요. 대상 학생들은 이후 페스 모집에서 등장하지 않아요.",
    encore: "앙코르",
    encoreDescription:
      "아래 학생 중 한 명을 지정하여 픽업 모집할 수 있어요. 대상 학생들은 이후 한정 픽업을 진행하지 않아요.",
    freeRecruitment: "무료 모집",
    freePullsAfter: (_count: number) => "회 무료",
    sharedPoints: "천장 공유",
    sharedPointsBefore: "모집 포인트를 ",
    sharedPointsAfter: " 같이 써요",
    premiumDash: "프리미엄 대시",
    daysAfter: "일간",
    premiumDashBefore: "이벤트 시작일(",
    premiumDashAfter: ")과 블루 아카이브 최초 가입일 중 늦은 날부터",
    noCarryOverLabel: "이월 불가",
    noCarryOverNotice: "남은 무료 모집 횟수는 다음 모집으로 넘어가지 않아요",
    metaFallbackTitle: "이벤트 정보",
  },
  en: {
    recruitStudents: "Recruitable Students",
    recruitmentFailed: "Couldn't load the recruitment details.",
    retry: "Try again",
    noRecruitStudents: "This event has no students to recruit.",
    pickupStudents: "Pick-Up Students",
    pickupRoundBefore: "Pick-Up ",
    pickupRoundAfter: " · ",
    nonPickupStudents: "Non-Pick-Up Students",
    noPickupLabel: "No Pick-Up",
    noPickupNotice:
      "You can only get the students below as off-banner pulls, and you can't claim them with Recruitment Points (pity).",
    selectEvent: "Select Event",
    eventMenu: "Event menu",
    period: "Period",
    periodEnded: " · Ended",
    endsBefore: (days: number) => `Ends ${days} ${days === 1 ? "day" : "days"} before the event`,
    endsAfter: (days: number) => `Ends ${days} ${days === 1 ? "day" : "days"} after the event`,
    differentStart: "Starts on a different day from the event",
    method: "Type",
    fes: "Fest",
    fesRate: "★3 rate 6%",
    methodTitle: (label: string) => `${label} Recruitment`,
    fesTitle: "Fest Recruitment",
    fesDescription: "The ★3 student rate rises to 6%. The Pick-Up rate stays the same.",
    archive: "Archive",
    archiveDescription:
      "Choose one of the students below as your Pick-Up. These students no longer appear in other recruitments. You earn Archive Points, which never expire.",
    recollect: "Recollection",
    recollectDescription:
      "Choose one of the students below as your Pick-Up. These students no longer appear in later Fest Recruitments.",
    encore: "Encore",
    encoreDescription:
      "Choose one of the students below as your Pick-Up. These students will not get another Unique Pick-Up.",
    freeRecruitment: "Free Pulls",
    freePullsAfter: (count: number) => ` free ${count === 1 ? "pull" : "pulls"}`,
    sharedPoints: "Shared Pity",
    sharedPointsBefore: "Recruitment Points are shared with ",
    sharedPointsAfter: "",
    premiumDash: "Premium Dash",
    daysAfter: " days",
    premiumDashBefore: "From the event start (",
    premiumDashAfter: ") or your first Blue Archive sign-up, whichever is later",
    noCarryOverLabel: "No Carry-Over",
    noCarryOverNotice: "Unused free pulls don't carry over to the next recruitment.",
    metaFallbackTitle: "Event Info",
  },
});

export const loader = async ({ params, context, request }: LoaderFunctionArgs) => {
  const timelineUid = params.uid;
  if (!timelineUid) throw new Response("Not Found", { status: 404 });
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "events.$uid._index.loader", contentUid: timelineUid });
  const content = await getTimelineContent(env, timelineUid, { ctx });
  if (!content) throw new Response("Not Found", { status: 404 });
  if (content.contentType === "live")
    return redirect(`/lives/${timelineUid}${new URL(request.url).search}`, { status: 301 });

  // The page's BAQL group, the groups GL banners confirm from its forecast periods, their forecast parts, and the
  // students its run hands out. A failure shows the recruitment as unavailable.
  // The other contents that show one of the page's BAQL groups share its recruitment points.
  let page: PageRecruitment | undefined;
  let siblingEvents: TimelineContent[] = [];
  let recruitmentUnavailable = false;
  try {
    const confirmedGroups = content.recruitmentGroupUid
      ? [await getRecruitmentGroupByUidStrict(env, content.recruitmentGroupUid)]
      : [];
    // One read of the rows and banners serves the page's recruitment and its siblings.
    const index = await readRecruitmentGroupPageIndex(env, { ctx });
    const source = await readRecruitmentPagesSource(env, { ctx, index });
    page = (
      await readPageRecruitments(env, [content], new Map(confirmedGroups.map((group) => [group.uid, group])), {
        ctx,
        source,
      })
    ).get(content.uid);
    const groupContents = await getDatedRecruitmentGroupTimelineContents(
      env,
      pageRecruitmentGroupUids(index, content),
      {
        ctx,
        index,
      },
    );
    siblingEvents = [
      ...new Map(
        [...groupContents.values()]
          .flat()
          .filter((sibling) => sibling.uid !== content.uid)
          .map((sibling) => [sibling.uid, sibling]),
      ).values(),
    ];
  } catch (error) {
    // Nothing read before the failure is shown: the page shows the recruitment as unavailable only.
    page = undefined;
    siblingEvents = [];
    recruitmentUnavailable = true;
    logger.error("Failed to load event recruitment data", error, {
      route: "events.$uid._index.loader",
      operation: "recruitment",
      contentUid: timelineUid,
    });
    captureServerError(error, {
      route: "events.$uid._index.loader",
      operation: "recruitment",
      contentUid: timelineUid,
    });
  }

  const recruitments = pageRecruitmentList(page, content.recruitmentGroupStudentUids);
  const currentUser = await getActiveSensei(env, request);
  const canFilterRecruitmentOpinions = (page?.periods.length ?? 0) > 0;
  const recruitmentPeriod = pagePrimaryRecruitmentPeriod(page);
  const hideRecruitmentOpinions =
    canFilterRecruitmentOpinions && (await getHideRecruitmentOpinions(env, currentUser, { ctx }));
  const studentUids = recruitments.map(getRecruitmentFavoriteKey);
  const commentsPromise = getNestedContentComments(env, timelineUid, currentUser, {
    hideRecruitmentOpinions,
    ctx,
  })
    .then((comments) => ({ comments, unavailable: false }))
    .catch((error) => {
      const errorContext = {
        route: "events.$uid._index.loader",
        operation: "comments",
        contentUid: timelineUid,
        signedIn: currentUser !== null,
      };
      logger.error("Failed to load event comments", error, errorContext);
      captureServerError(error, errorContext);
      return { comments: [], unavailable: true };
    });

  const [favoritedStudents, favoritedCounts, commentResult, metadata] = await Promise.all([
    currentUser ? getUserFavoritedStudents(env, currentUser.id, timelineUid, { ctx }) : [],
    getFavoritedCounts(env, studentUids, { ctx }),
    commentsPromise,
    getEventMetadata(env, timelineUid, ctx).catch(() => null),
  ]);
  let shopPortal: EventShopPortalData;
  let minigameType: Awaited<ReturnType<typeof getEventMinigameType>> = null;
  let minigameUnavailable = false;
  if (metadata) {
    [shopPortal, minigameType] = await Promise.all([
      getEventShopPortalData(env, metadata),
      getEventMinigameType(env, metadata).catch(() => {
        minigameUnavailable = true;
        return null;
      }),
    ]);
  } else {
    shopPortal = {
      status: "unavailable",
      since: content.startAt,
      until: content.endAt,
      currencies: [],
    };
  }

  const recruitmentsWithFavorites = recruitments.map((recruitment) => {
    const studentUid = recruitment.student?.uid ?? null;
    const favoriteKey = getRecruitmentFavoriteKey(recruitment);
    return {
      ...recruitment,
      since: toUtcIso(recruitment.since),
      until: recruitment.until ? toUtcIso(recruitment.until) : null,
      favoriteKey,
      entryKey: recruitmentEntryKey(recruitment),
      favorited: favoritedStudents.some((favorite) => favorite.studentId === favoriteKey),
      favoritedCount:
        favoritedCounts.find((favorite) => favorite.studentId === favoriteKey && favorite.contentId === timelineUid)
          ?.count ?? 0,
      studentUid,
    };
  });

  const english =
    parseSiteAddress(new URL(request.url).pathname).language === "en"
      ? await readEnglishEventOverview(env, content, siblingEvents, recruitmentsWithFavorites, ctx)
      : null;

  // The English site adds the language of a name that has no English, and the runs of a title.
  const shownRecruitments: ((typeof recruitmentsWithFavorites)[number] & { studentNameLanguage?: GameTextLanguage })[] =
    english ? (english.recruitments ?? []) : recruitmentsWithFavorites;
  const shownSiblings: { uid: string; name: string; nameSegments?: ContentNameSegments }[] =
    english?.siblings ?? siblingEvents.map((sibling) => ({ uid: sibling.uid, name: sibling.name }));

  return {
    eventContent: {
      name: english?.content.name ?? content.name,
      ...(english ? { nameSegments: english.content.nameSegments } : {}),
      since: content.startAt,
      until: content.endAt,
      endless: content.endless,
      imageUrl: content.imageUrl,
      imageBlurhash: content.imageBlurhash,
      type: content.contentType,
      runType: content.runType,
      confirmed: content.confirmed,
      recruitmentPeriod,
      recruitments: shownRecruitments,
      videos: content.videos,
    },
    freeRecruitmentPulls: getAvailableFreeRecruitmentPulls({
      tags: content.tags,
      recruitments: recruitmentsWithFavorites,
      now: nowUtcIso(),
    }),
    signedIn: currentUser !== null,
    hideRecruitmentOpinions,
    canFilterRecruitmentOpinions,
    allComments: commentResult.comments,
    commentsUnavailable: commentResult.unavailable,
    eventUid: timelineUid,
    siblingEvents: shownSiblings,
    shopPortal,
    // Without the English names of its students the recruitment has nothing to show.
    recruitmentUnavailable: recruitmentUnavailable || english?.recruitments === null,
    minigameType,
    minigameUnavailable,
  };
};

type EventLoaderData = Exclude<Awaited<ReturnType<typeof loader>>, Response>;
type EventRecruitment = EventLoaderData["eventContent"]["recruitments"][number];

type ActionData = { favorite?: { favoriteKey: string; favorited: boolean } };

export const action = async ({ params, context, request }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const currentUser = await getActiveSensei(env, request);
  if (!currentUser) return new Response(null, { status: 401 });
  const eventUid = params.uid;
  if (!eventUid) throw new Response("Not Found", { status: 404 });
  const actionData = (await request.json()) as ActionData;
  if (actionData.favorite) {
    const { favoriteKey, favorited } = actionData.favorite;
    const run = favorited ? favoriteStudent : unfavoriteStudent;
    await run(env, currentUser.id, favoriteKey, eventUid, { ctx });
  }
  return {};
};

const RUN_TYPE_TITLES: Record<SiteLanguage, Record<string, string>> = {
  ko: { rerun: " 복각", permanent: " 상설화" },
  en: { rerun: " Rerun", permanent: " Recap" },
};

type TitledEvent = Pick<
  EventLoaderData["eventContent"],
  "name" | "nameSegments" | "type" | "runType" | "since" | "confirmed"
>;

function englishTitleName({ name, nameSegments }: TitledEvent): string | null {
  return nameSegments ? contentNameForMeta(nameSegments) : name.replace(/\s+/g, " ");
}

function englishMonth(instant: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "Asia/Seoul" }).format(
    new Date(instant),
  );
}

// A name repeats across runs (첫 개최, 복각, 상설화) and across recruitments ("픽업 모집"), so the run and the month
// it starts in on the Korean server tell the pages apart in search results. A date still ahead and not announced is 예상,
// so it does not read as an official schedule. A page of a recruitment alone is not an event.
function eventPageTitle(event: TitledEvent, now: string, language: SiteLanguage): string {
  const runType = RUN_TYPE_TITLES[language][event.runType ?? ""] ?? "";
  const forecast = !event.confirmed && isInstantAfter(event.since, now);
  const recruitmentOnly = event.type === "pickup";
  if (language === "en") {
    const month = `${forecast ? "Expected " : ""}${englishMonth(event.since)}`;
    const page = `Blue Archive ${recruitmentOnly ? "Recruitment" : "Event"} Info`;
    const name = englishTitleName(event);
    return name ? `${name}${runType} (${month}) - ${page}` : `${page} (${month})`;
  }
  const month = formatInstant(event.since, { timeZone: "Asia/Seoul", format: "YYYY년 M월" });
  return `${event.name.replace(/\s+/g, " ")}${runType}(${month}${forecast ? " 예상" : ""}) - 블루 아카이브 ${recruitmentOnly ? "모집" : "이벤트"} 정보`;
}

// The schedule is the Korean server's, and the description says so.
function eventPageDescription(event: TitledEvent, now: string, language: SiteLanguage): string {
  if (language !== "en") return `블루 아카이브 "${event.name}" 이벤트의 픽업, 보상 정보를 확인해보세요.`;
  const month = englishMonth(event.since);
  const schedule = !isInstantAfter(event.since, now)
    ? `on the Korean server in ${month}`
    : event.confirmed
      ? `coming to the Korean server in ${month}`
      : `expected on the Korean server in ${month}`;
  const subject = event.type === "pickup" ? "recruitment" : "event";
  const name = englishTitleName(event);
  return `Pick-Ups and rewards for ${name ? `the Blue Archive ${subject} "${name}"` : `a Blue Archive ${subject}`}, ${schedule}.`;
}

export const meta: MetaFunction<typeof loader> = ({ data, location, matches }) => {
  const language = metaSiteLanguage(matches);
  if (!data) return [{ title: `${messages[language].metaFallbackTitle} | ${SITE_NAMES[language]}` }];
  const now = nowUtcIso();
  const title = eventPageTitle(data.eventContent, now, language);
  const description = eventPageDescription(data.eventContent, now, language);
  return [
    { title: `${title} | ${SITE_NAMES[language]}` },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname, language }),
    { property: "og:image", content: data.eventContent.imageUrl || DEFAULT_OPEN_GRAPH_IMAGE_URL },
    { name: "twitter:card", content: "summary_large_image" },
    ...localizedPageLinks(location.pathname, language),
  ];
};

// The artwork carries the name and period, so the page header keeps only its back link.
export const handle = { ownsOpenGraphImage: true, v2HeaderTitleHidden: true } as const;

export default function EventIndex() {
  const data = useLoaderData<typeof loader>();
  const favoriteFetcher = useFetcher();
  const revalidator = useRevalidator();
  const timeZone = useDisplayTimeZone();
  const language = useSiteLanguage();
  const text = messages[language];
  const now = nowUtcIso();
  const { eventContent } = data;
  const layout = useOutletContext<EventLayoutContext>();

  const { dateGroups: recruitmentGroups, pickupUnavailable: limitedRecruitments } = groupEventRecruitments(
    eventContent.recruitments,
    timeZone,
  );
  const showRecruitmentDateLabels = recruitmentGroups.length > 1;
  const toggleFavorite = (favoriteKey: string, favorited: boolean) => {
    if (!data.signedIn) return;
    favoriteFetcher.submit({ favorite: { favoriteKey, favorited } }, { method: "post", encType: "application/json" });
  };
  const facts = <RecruitmentFacts data={data} now={now} timeZone={timeZone} />;
  const hasRecruitments = recruitmentGroups.length > 0 || limitedRecruitments.length > 0;

  return (
    <>
      <PageMain>
        {/* The overview reads as one column, as wide as the event thumbnail. */}
        <div className="flex w-full max-w-3xl flex-col gap-10">
          <EventOverviewHero
            imageUrl={eventContent.imageUrl}
            imageBlurhash={eventContent.imageBlurhash}
            name={eventContent.name}
            nameSegments={eventContent.nameSegments}
            typeLabel={gameTerms[language].timelineContentType[eventContent.type]}
            period={layout.period}
            videos={eventContent.videos}
          />

          {/* The aside is hidden on stacked layouts, so its selector and menu follow the artwork instead. CSS decides, as it
            does for the aside, so the server render and the first frame put them in the same place. */}
          <div className="v2-stacked-only flex flex-col gap-v2-list-gap">
            {layout.events.length > 1 ? (
              <EventShopPicker
                events={layout.events}
                currentEventUid={data.eventUid}
                variant="row"
                destination="overview"
              />
            ) : null}
            <OverviewMenu layout={layout} />
          </div>

          {data.recruitmentUnavailable ? (
            <section data-region="recruit-students" aria-labelledby="recruit-title" className="flex flex-col gap-3">
              <SectionTitle id="recruit-title">{text.recruitStudents}</SectionTitle>
              <StatusNotice
                tone="danger"
                boxed
                action={
                  <Button size="sm" onClick={() => revalidator.revalidate()}>
                    <ArrowPathIcon className="size-4" aria-hidden="true" />
                    {text.retry}
                  </Button>
                }
              >
                {text.recruitmentFailed}
              </StatusNotice>
            </section>
          ) : !hasRecruitments ? (
            <section data-region="recruit-empty" aria-labelledby="recruit-title" className="flex flex-col gap-3">
              <SectionTitle id="recruit-title">{text.recruitStudents}</SectionTitle>
              <p className="text-sm text-v2-fg-tertiary">{text.noRecruitStudents}</p>
            </section>
          ) : null}

          {!data.recruitmentUnavailable && recruitmentGroups.length > 0 ? (
            <section data-region="recruit-students" aria-labelledby="pickup-title" className="flex flex-col gap-3">
              <SectionTitle id="pickup-title">{text.pickupStudents}</SectionTitle>
              {facts}
              <div className="flex flex-col gap-3">
                {recruitmentGroups.map((group, index) => (
                  <div key={`${group.since}-${group.until}`} className="flex flex-col gap-2">
                    {showRecruitmentDateLabels ? (
                      <h3 className="text-sm font-normal text-v2-fg-tertiary tabular-nums">
                        {text.pickupRoundBefore}
                        {index + 1}
                        {text.pickupRoundAfter}
                        {formatInstant(group.since, { timeZone, format: "MM/DD" })}
                        {group.until ? ` ~ ${formatInstant(group.until, { timeZone, format: "MM/DD" })}` : ""}
                      </h3>
                    ) : null}
                    <RecruitmentCardList
                      recruitments={group.recruitments}
                      signedIn={data.signedIn}
                      onToggleFavorite={toggleFavorite}
                    />
                  </div>
                ))}
              </div>
              {showsRecruitmentStackGuide(data) ? <RecruitmentStackGuide /> : null}
            </section>
          ) : null}

          {!data.recruitmentUnavailable && limitedRecruitments.length > 0 ? (
            <section data-region="nonpickup-students" aria-labelledby="nonpickup-title" className="flex flex-col gap-3">
              <SectionTitle id="nonpickup-title">{text.nonPickupStudents}</SectionTitle>
              {recruitmentGroups.length === 0 ? facts : null}
              <WarningNotice label={text.noPickupLabel}>{text.noPickupNotice}</WarningNotice>
              <RecruitmentCardList
                recruitments={limitedRecruitments}
                signedIn={data.signedIn}
                onToggleFavorite={toggleFavorite}
              />
            </section>
          ) : null}

          <EventOpinions
            eventUid={data.eventUid}
            eventName={eventContent.name}
            eventNameSegments={eventContent.nameSegments}
            isLive={false}
            initialComments={data.allComments}
            initialUnavailable={data.commentsUnavailable}
            signedIn={data.signedIn}
            initialHideRecruitmentOpinions={data.hideRecruitmentOpinions}
            canFilterRecruitmentOpinions={data.canFilterRecruitmentOpinions}
            now={now}
            layout="inline"
          />
        </div>
      </PageMain>
      <PageAside>
        <OverviewMenu layout={layout} />
        {layout.events.length > 1 ? (
          <PanelSheet panelId="events" title={text.selectEvent} Icon={ListBulletIcon}>
            <EventShopPicker events={layout.events} currentEventUid={data.eventUid} destination="overview" />
          </PanelSheet>
        ) : null}
      </PageAside>
    </>
  );
}

// The other screens of the event, in place of the tabs the overview leaves out.
function OverviewMenu({ layout }: { layout: EventLayoutContext }) {
  const text = messages[useSiteLanguage()];
  return (
    <nav aria-label={text.eventMenu}>
      <AsideLinks
        items={layout.screens
          .filter(({ key }) => key !== "overview")
          .map((screen) => ({
            key: screen.key,
            title: screen.text,
            description: screen.description,
            Icon: screen.Icon,
            to: screen.disabled ? undefined : screen.link,
            linkState: screen.linkState,
            disabledReason: screen.disabled ? screen.disabledReason : undefined,
          }))}
      />
    </nav>
  );
}

// The stack guide explains this event's free recruits, so it shows only while they can still be used.
function showsRecruitmentStackGuide(data: EventLoaderData): boolean {
  return data.eventUid === RECRUITMENT_STACK_GUIDE_EVENT_UID && data.freeRecruitmentPulls > 0;
}

function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="flex min-h-8 items-center text-lg font-semibold tracking-[-0.2px] text-v2-fg">
      {children}
    </h2>
  );
}

const RECRUITMENT_METHODS = ["archive", "recollect", "encore"] as const;

const PREMIUM_DASH_DAYS = 28;

// The recruitment conditions of the event. Each row shows only when it applies to the event.
function RecruitmentFacts({ data, now, timeZone }: { data: EventLoaderData; now: UtcIsoString; timeZone: string }) {
  const language = useSiteLanguage();
  const text = messages[language];
  const { eventContent } = data;
  const period = eventContent.recruitmentPeriod;
  const premiumDash = period?.recruitmentType === "premium_dash";
  const noticeContent = {
    contentType: eventContent.type,
    startAt: eventContent.since,
    endAt: eventContent.until,
    endless: eventContent.endless,
  };
  const periodKind = getRecruitmentPeriodNoticeKind(noticeContent, period, now);
  const recruitmentTypes = new Set<string>(eventContent.recruitments.map(({ recruitmentType }) => recruitmentType));
  const methods = RECRUITMENT_METHODS.filter((type) => recruitmentTypes.has(type));
  const fes = recruitmentTypes.has("fes");
  const formatDate = (instant: string) => formatInstant(instant, { timeZone, format: "MM/DD" });

  // "Ended" reads as part of the date ("10/27 ~ 11/03 · 끝났어요"); other notes sit beside it.
  const periodEnded = !!period && periodKind === "ended";
  let periodNote: ReactNode = null;
  if (period && periodKind === "differs" && period.endAt && eventContent.until) {
    const days = calendarDayDifference(period.endAt, eventContent.until, timeZone);
    periodNote = (
      <span className="text-xs text-v2-warning">
        {days > 0 ? text.endsBefore(days) : days < 0 ? text.endsAfter(-days) : text.differentStart}
      </span>
    );
  }

  const rows: { key: string; term: string; detail: ReactNode }[] = [];
  if (period && !premiumDash) {
    rows.push({
      key: "period",
      term: text.period,
      detail: (
        <>
          <span>
            <span className="tabular-nums">
              {formatDate(period.startAt)} ~ {period.endAt ? formatDate(period.endAt) : "—"}
            </span>
            {periodEnded ? <span className="text-v2-fg-tertiary">{text.periodEnded}</span> : null}
          </span>
          {periodNote}
        </>
      ),
    });
  }
  if (fes || methods.length > 0) {
    rows.push({
      key: "method",
      term: text.method,
      detail: (
        <>
          {fes ? (
            <span className="inline-flex items-center gap-1.5">
              <FactPill tone="accent">{text.fes}</FactPill>
              <span className="text-[0.8125rem]">{text.fesRate}</span>
              <HintChip variant="info" label={text.fesTitle} description={text.fesDescription} />
            </span>
          ) : null}
          {methods.map((method) => (
            <span key={method} className="inline-flex items-center gap-0.5">
              <FactPill tone="neutral">{text[method]}</FactPill>
              <HintChip
                variant="info"
                label={text.methodTitle(text[method])}
                description={text[`${method}Description`]}
              />
            </span>
          ))}
        </>
      ),
    });
  }
  if (data.freeRecruitmentPulls > 0) {
    rows.push({
      key: "free",
      term: text.freeRecruitment,
      detail: (
        <FactPill tone="perk">
          {data.freeRecruitmentPulls}
          {text.freePullsAfter(data.freeRecruitmentPulls)}
        </FactPill>
      ),
    });
  }
  if (data.siblingEvents.length > 0) {
    const lastSibling = data.siblingEvents[data.siblingEvents.length - 1];
    rows.push({
      key: "shared-points",
      term: text.sharedPoints,
      detail: (
        <span className="text-[0.8125rem]">
          {text.sharedPointsBefore}
          {data.siblingEvents.map((sibling, index) => (
            <span key={sibling.uid}>
              {index > 0 ? ", " : null}
              <Link
                to={`/events/${sibling.uid}`}
                className="text-v2-accent underline decoration-transparent hover:decoration-current v2-interaction-transition"
              >
                <ContentName name={sibling.name} segments={sibling.nameSegments} singleLine />
              </Link>
            </span>
          ))}
          {language === "ko" ? conjunctionParticle(lastSibling.name) : null}
          {text.sharedPointsAfter}
        </span>
      ),
    });
  }
  if (period && premiumDash) {
    rows.push({
      key: "premium-dash",
      term: text.premiumDash,
      detail: (
        <span className="flex flex-col">
          {/* The window starts at the later of the event start and the player's first sign-up, which the page does
              not know, so it states the rule instead of one end date. */}
          <span className="tabular-nums">
            {PREMIUM_DASH_DAYS}
            {text.daysAfter}
          </span>
          <span className="mt-1 text-xs text-v2-fg-tertiary">
            {text.premiumDashBefore}
            {formatInstant(eventContent.since, { timeZone, format: "MM/DD" })}
            {text.premiumDashAfter}
          </span>
        </span>
      ),
    });
  }
  if (rows.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      <dl
        data-region="recruit-facts"
        className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 text-sm"
      >
        {rows.map((row) => (
          <Fragment key={row.key}>
            <dt className="text-v2-fg-tertiary">{row.term}</dt>
            <dd className="flex flex-wrap items-center gap-x-2 gap-y-0.5">{row.detail}</dd>
          </Fragment>
        ))}
      </dl>
      {/* The stack guide below the pickup students covers this rule for its event. */}
      {data.freeRecruitmentPulls > 0 && !showsRecruitmentStackGuide(data) ? (
        <WarningNotice label={text.noCarryOverLabel}>{text.noCarryOverNotice}</WarningNotice>
      ) : null}
    </div>
  );
}

// A recruitment rule the player can lose out on, kept in view instead of behind a hint.
function WarningNotice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <StatusNotice tone="warning" boxed>
      <span className="font-semibold">{label}</span> · {children}
    </StatusNotice>
  );
}

function FactPill({ tone, children }: { tone: "accent" | "neutral" | "perk"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex h-5.5 shrink-0 items-center rounded-full px-2 text-xs font-semibold whitespace-nowrap",
        tone === "accent" && "bg-v2-accent-subtle text-v2-accent",
        tone === "neutral" && "bg-v2-inset text-v2-fg-secondary",
        tone === "perk" && "bg-v2-perk/15 text-v2-perk",
      )}
    >
      {children}
    </span>
  );
}

function RecruitmentCardList({
  recruitments,
  signedIn,
  onToggleFavorite,
}: {
  recruitments: EventRecruitment[];
  signedIn: boolean;
  onToggleFavorite: (favoriteKey: string, favorited: boolean) => void;
}) {
  const language = useSiteLanguage();
  return (
    <RecruitmentStudentCardRail className="-mx-4 md:mx-0" listClassName="px-4 md:px-0">
      {recruitments.map((recruitment) => (
        <li key={recruitment.entryKey} className="list-none">
          <RecruitmentStudentCard
            studentUid={recruitment.studentUid}
            favoriteKey={recruitment.favoriteKey}
            studentName={recruitment.studentName}
            nameLanguage={recruitment.studentNameLanguage}
            label={gameTerms[language].recruitmentLabel(recruitment)}
            attackType={recruitment.student?.attackType}
            defenseType={recruitment.student?.defenseType}
            role={recruitment.student?.role}
            favorited={recruitment.favorited}
            favoritedCount={recruitment.favoritedCount}
            signedIn={signedIn}
            onToggleFavorite={onToggleFavorite}
          />
        </li>
      ))}
    </RecruitmentStudentCardRail>
  );
}
