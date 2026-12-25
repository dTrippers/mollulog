import {
  ArrowsRightLeftIcon,
  ChartBarIcon,
  FilmIcon,
  MagnifyingGlassIcon,
  QueueListIcon,
  RectangleGroupIcon,
  TrophyIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import dayjs from "dayjs";
import { useCallback, useEffect, useState } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { Link, Outlet, useLoaderData, useLocation, useNavigate, useRouteError, useSearchParams } from "react-router";
import { DefenseTypeLabel } from "~/components/v2/features/raid-records/RaidRecordBits";
import { RaidSelector } from "~/components/v2/features/raids/RaidSelector";
import {
  AsideLinks,
  type MobileActionLink,
  PageHeader,
  PageMain,
  ScreenNavigation,
  ScreenNavigationFocusScope,
  ScreenNavigationToolbar,
  type ScreenTabItem,
  V2Page,
} from "~/components/v2/layout";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { Button } from "~/components/v2/primitives/Button";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { findCurrentOrClosestRaidSchedule, raidTypeToParam } from "~/domain/raid";
import { WALKTHROUGH_TIMELINE_DIFFICULTIES } from "~/domain/walkthrough-timeline";
import type { Defense } from "~/graphql/graphql";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { routeError } from "~/lib/http-errors";
import { normalizeRouteError } from "~/lib/route-error";
import { defineMessages } from "~/lib/messages";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import type { RaidType } from "~/models/content.d";
import { getRaidDefenseTypeSetByQuery, getRaidDefenseTypeSetKey, type RaidDefenseTypeSet } from "~/models/raid";
import { buildRaidYoutubeSearchUrl, getVideoDateRange } from "~/models/raid-videos";
import { loadRaidSeasonPage } from "~/views/raid";
import { loadRaidBossNaming } from "~/views/raid-names";
import { getRaidSeasonReturnUid, readFutureDetailNavigationState } from "./futures._components/futures-navigation";
import { useFutureDetailReturn } from "./futures._components/use-futures-navigation";
import { RaidSeasonFrame, RaidSeasonFrameContext } from "./raids.$raidType.$seasonIndex._components/RaidSeasonFrame";
import RaidUnavailableState from "./raids.$raidType.$seasonIndex._components/RaidUnavailableState";
import { assertRaidSeasonPageType } from "./raids.$raidType.$seasonIndex._components/raid-season-route-guard";

const messages = defineMessages({
  ko: {
    notFound: "총력전·대결전 정보를 찾을 수 없어요",
    fallbackTitle: "총력전 정보",
    metaTitle: (raid: { type: string; season: number; boss: string; date: string }) =>
      `${raid.type} 시즌 #${raid.season} ${raid.boss}(${raid.date}) 정보`,
    metaTitleWithoutBoss: (raid: { type: string; season: number; date: string }) =>
      `${raid.type} 시즌 #${raid.season}(${raid.date}) 정보`,
    metaDescription: (raid: { name: string; date: string; held: boolean }) =>
      `${raid.date}에 진행${raid.held ? "된" : "될"} ${raid.name}의 상위권 순위, 학생 통계, 공략 영상 정보 등을 확인해 보세요.`,
    raids: "총력전·대결전",
    reload: "새로고침",
    futures: "미래시",
    pageTitle: (boss: string, type: string) => `${boss} ${type} 정보`,
    pageTitleWithoutBoss: (type: string) => `${type} 정보`,
    pageDescription: "총력전·대결전의 편성, 통계, 공략 영상 정보를 확인할 수 있어요",
    screens: {
      overview: "시즌 개요",
      students: "학생 메타",
      combos: "인기 조합",
      ranks: "상위권 편성 탐색",
      compare: "시즌 비교",
    },
    defenseType: "방어 타입",
    currentRaid: (type: string) => `이번 개최 ${type}으로 이동 →`,
    videos: "수집 영상",
    videosShort: "영상",
    guides: "공략/택틱 영상",
    guidesShort: "공략",
    youtube: "YouTube 검색",
    guideLinks: "공략 · 영상",
  },
  en: {
    notFound: "We couldn't find that Total Assault or Grand Assault.",
    fallbackTitle: "Total Assault",
    metaTitle: (raid: { type: string; season: number; boss: string; date: string }) =>
      `${raid.type} #${raid.season} ${raid.boss} (${raid.date})`,
    metaTitleWithoutBoss: (raid: { type: string; season: number; date: string }) =>
      `${raid.type} #${raid.season} (${raid.date})`,
    metaDescription: (raid: { name: string; date: string; held: boolean }) =>
      `Top ranks and student stats from the Japanese server, plus raid videos, for ${raid.name}, ${raid.held ? "held on" : "coming to"} the Korean server in ${raid.date}.`,
    raids: "Total / Grand Assault",
    reload: "Reload",
    futures: "Content Forecast",
    pageTitle: (boss: string, type: string) => `${boss} ${type}`,
    pageTitleWithoutBoss: (type: string) => type,
    pageDescription: "Teams and stats from the Japanese server, plus raid videos. Dates follow the Korean server.",
    screens: {
      overview: "Season Overview",
      students: "Student Meta",
      combos: "Popular Comps",
      ranks: "Top Teams",
      compare: "Season Comparison",
    },
    defenseType: "Defense Type",
    currentRaid: (type: string) => `Go to the current ${type} →`,
    videos: "Collected Videos",
    videosShort: "Videos",
    guides: "Strategies & Videos",
    guidesShort: "Strategies",
    youtube: "Search YouTube",
    guideLinks: "Guides & Videos",
  },
});

/** The month a season is in, as each language writes it. */
function formatRaidMonth(year: number, month: number, language: SiteLanguage) {
  if (language === "ko") return `${year}년 ${month}월`;
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    Date.UTC(year, month - 1),
  );
}

// Null for a season BAQL has no defense types for yet (a JP schedule created from a notice, before its battles).
function getAvailableDefenseTypeSet(
  defenseTypeSets: RaidDefenseTypeSet[],
  requestedDefenseTypeSet: string | null,
  requestedDefenseType: string | null,
): RaidDefenseTypeSet | null {
  return getRaidDefenseTypeSetByQuery(defenseTypeSets, requestedDefenseTypeSet, requestedDefenseType);
}

function defenseTypeSetKey(defenseTypeSet: RaidDefenseTypeSet | null): string | null {
  return defenseTypeSet ? getRaidDefenseTypeSetKey(defenseTypeSet) : null;
}

export const loader = async ({ request, context, params }: LoaderFunctionArgs) => {
  const { env } = context.cloudflare;
  assertRaidSeasonPageType(params.raidType);
  const { raidType, seasonIndex } = params;
  const language = parseSiteAddress(new URL(request.url).pathname).language;
  // `parseInt` reads "79abc" as 79. The English pages are listed by pattern, so only a season's own number opens one.
  if (!seasonIndex || (language === "en" && !/^[1-9]\d*$/.test(seasonIndex))) {
    throw routeError(404, "raid.not_found", "총력전·대결전 정보를 찾을 수 없어요");
  }

  const parsedSeasonIndex = Number.parseInt(seasonIndex, 10);
  if (Number.isNaN(parsedSeasonIndex)) {
    throw routeError(404, "raid.not_found", "총력전·대결전 정보를 찾을 수 없어요");
  }

  const { currentRaid, allRaids, signedIn } = await loadRaidSeasonPage(env, request, raidType, parsedSeasonIndex);

  if (!currentRaid) {
    throw routeError(404, "raid.not_found", "총력전·대결전 정보를 찾을 수 없어요");
  }

  const [videoDateRange, nameBoss] = await Promise.all([
    getVideoDateRange(env, currentRaid),
    loadRaidBossNaming(env, language),
  ]);
  const namedRaids = allRaids.map(nameBoss);
  const currentOrClosestRaid = findCurrentOrClosestRaidSchedule(namedRaids);

  return {
    currentRaid: nameBoss(currentRaid),
    currentOrClosestRaid,
    allRaids: namedRaids,
    signedIn,
    youtubeSearchDateRange: videoDateRange?.youtubeSearchTo
      ? {
          from: videoDateRange.youtubeSearchFrom,
          to: videoDateRange.youtubeSearchTo,
        }
      : null,
  };
};

export const meta: MetaFunction<typeof loader> = ({ data, location, matches }) => {
  const language = metaSiteLanguage(matches);
  const t = messages[language];
  if (!data?.currentRaid) {
    return [{ title: `${t.fallbackTitle} | ${SITE_NAMES[language]}` }];
  }

  const { currentRaid } = data;
  const since = dayjs(currentRaid.startAt);
  const { raidType } = gameTerms[language];
  const raidTypeName = raidType[currentRaid.raidType as keyof typeof raidType] ?? currentRaid.raidType;
  // A boss BAQL has no name for in any language leaves its name out.
  const bossName = currentRaid.raidBoss.name;
  const date = formatRaidMonth(since.year(), since.month() + 1, language);
  const season = currentRaid.seasonIndex;
  const title = bossName
    ? t.metaTitle({ type: raidTypeName, season, boss: bossName, date })
    : t.metaTitleWithoutBoss({ type: raidTypeName, season, date });
  const description = t.metaDescription({
    name: [raidTypeName, bossName].filter(Boolean).join(" "),
    date,
    held: !dayjs(currentRaid.endAt).isAfter(dayjs()),
  });
  return [
    { title: `${title} | ${SITE_NAMES[language]}` },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname, language }),
    ...localizedPageLinks(location.pathname, language),
  ];
};

// A failed season keeps the page frame and shows the route's public message with a reload.
export function ErrorBoundary() {
  const language = useSiteLanguage();
  const t = messages[language];
  const normalized = normalizeRouteError(useRouteError(), language);
  return (
    <V2Page width="wide">
      <PageHeader back={{ title: t.raids, to: "/raids" }} title={normalized.title} />
      <PageMain>
        <section className="flex flex-col gap-v2-group-gap rounded-lg bg-v2-surface p-v2-block-p">
          <StatusNotice tone="danger">{normalized.message}</StatusNotice>
          <div>
            <Button variant="secondary" onClick={() => window.location.reload()}>
              {t.reload}
            </Button>
          </div>
        </section>
      </PageMain>
    </V2Page>
  );
}

export type RaidPageContext = {
  currentRaid: Awaited<ReturnType<typeof loader>>["currentRaid"];
  allRaids: Awaited<ReturnType<typeof loader>>["allRaids"];
  defenseType: Defense;
  defenseTypeSet: RaidDefenseTypeSet;
  signedIn: boolean;
  // The season's path, such as /raids/total-assault/79, and the query that keeps the chosen defense type across screens.
  raidPath: string;
  defenseQuery: string;
  linkState: unknown;
  // The guide links the Aside lists, for screens that repeat them; the YouTube search is null without a date range.
  timelinesUrl: string;
  youtubeSearchUrl: string | null;
  // The overview's distribution chart reports the query it wrote into the address.
  onChartAddressChange: (search: string) => void;
};

const SCREENS = [
  { key: "overview", path: "", Icon: ChartBarIcon },
  { key: "students", path: "/students", Icon: UserGroupIcon },
  { key: "combos", path: "/combos", Icon: RectangleGroupIcon },
  { key: "ranks", path: "/ranks", Icon: TrophyIcon },
  { key: "compare", path: "/compare", Icon: ArrowsRightLeftIcon },
] as const;

function buildDefenseQuery(defenseTypeSet: RaidDefenseTypeSet | null, multipleSets: boolean): string {
  if (!defenseTypeSet || !multipleSets) return "";
  const query = new URLSearchParams({
    defenseTypeSet: getRaidDefenseTypeSetKey(defenseTypeSet),
    defenseType: defenseTypeSet.primaryDefenseType,
  });
  return query.toString();
}

function withQuery(path: string, query: string) {
  return query ? `${path}?${query}` : path;
}

// The defense type sets of a season with more than one, each with its armor stripes and difficulty.
function DefenseTypeSwitcher({
  defenseTypeSets,
  selectedKey,
  onSelect,
}: {
  defenseTypeSets: RaidDefenseTypeSet[];
  selectedKey: string | null;
  onSelect: (defenseTypeSet: RaidDefenseTypeSet) => void;
}) {
  const language = useSiteLanguage();
  return (
    <fieldset className="flex min-w-0 flex-col gap-1 rounded-lg bg-v2-surface p-2">
      <legend className="sr-only">{messages[language].defenseType}</legend>
      {defenseTypeSets.map((defenseTypeSet) => {
        const key = getRaidDefenseTypeSetKey(defenseTypeSet);
        const selected = key === selectedKey;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(defenseTypeSet)}
            className={cn(
              "flex min-h-v2-row-min cursor-pointer items-center gap-2 rounded-md px-v2-row-x py-v2-row-y text-left text-sm v2-interaction-transition",
              selected
                ? "bg-v2-hover font-semibold text-v2-fg"
                : "text-v2-fg-secondary hover:bg-v2-hover hover:text-v2-fg",
              v2FocusRing,
            )}
          >
            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
              {defenseTypeSet.defenseTypes.map((defenseType) => (
                <DefenseTypeLabel key={defenseType} defenseType={defenseType} />
              ))}
            </span>
            {defenseTypeSet.difficulty ? (
              <span className="shrink-0 text-xs text-v2-fg-tertiary">
                {gameTerms[language].difficulty[defenseTypeSet.difficulty] ?? defenseTypeSet.difficulty}
              </span>
            ) : null}
          </button>
        );
      })}
    </fieldset>
  );
}

export default function RaidPage() {
  const { currentRaid, currentOrClosestRaid, allRaids, signedIn, youtubeSearchDateRange } =
    useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const location = useLocation();
  const language = useSiteLanguage();
  const t = messages[language];
  const raidTypes = gameTerms[language].raidType;
  const { pathname } = location;
  const [searchParams, setSearchParams] = useSearchParams();
  // The distribution chart keeps its view (difficulty, range) in the address with history.replaceState, which the
  // router does not see. Until the next navigation, the page reads the query the chart reported instead of the router's.
  const [chartAddress, setChartAddress] = useState<{ locationKey: string; search: string } | null>(null);
  const locationKey = location.key;
  const onChartAddressChange = useCallback(
    (search: string) =>
      setChartAddress((current) =>
        current?.locationKey === locationKey && current.search === search ? current : { locationKey, search },
      ),
    [locationKey],
  );
  const pageSearchParams =
    chartAddress?.locationKey === locationKey ? new URLSearchParams(chartAddress.search) : searchParams;
  const raidPath = `/raids/${raidTypeToParam(currentRaid.raidType)}/${currentRaid.seasonIndex}`;
  const raidTypeLabel = raidTypes[currentRaid.raidType as keyof typeof raidTypes] ?? currentRaid.raidType;
  const pageTitle = currentRaid.raidBoss.name
    ? t.pageTitle(currentRaid.raidBoss.name, raidTypeLabel)
    : t.pageTitleWithoutBoss(raidTypeLabel);
  const currentOrClosestRaidPath = currentOrClosestRaid
    ? `/raids/${raidTypeToParam(currentOrClosestRaid.raidType)}/${currentOrClosestRaid.seasonIndex}`
    : null;
  const currentOrClosestRaidTypeLabel = currentOrClosestRaid
    ? (raidTypes[currentOrClosestRaid.raidType as keyof typeof raidTypes] ?? currentOrClosestRaid.raidType)
    : null;
  const showCurrentOrClosestRaidLink = currentOrClosestRaidPath !== null && currentOrClosestRaidPath !== raidPath;
  const { navigationState, verifiedFutureReturn, returnToFutures } = useFutureDetailReturn(
    getRaidSeasonReturnUid(readFutureDetailNavigationState(location.state), currentRaid),
    location.state,
    (delta) => navigate(delta),
  );
  const futureLinkState = navigationState ? location.state : undefined;

  const [selectedDefenseTypeSet, setDefenseTypeSet] = useState<RaidDefenseTypeSet | null>(() =>
    getAvailableDefenseTypeSet(
      currentRaid.defenseTypeSets,
      searchParams.get("defenseTypeSet"),
      searchParams.get("defenseType"),
    ),
  );
  useEffect(() => {
    const nextDefenseTypeSet = getAvailableDefenseTypeSet(
      currentRaid.defenseTypeSets,
      searchParams.get("defenseTypeSet"),
      searchParams.get("defenseType"),
    );
    if (defenseTypeSetKey(selectedDefenseTypeSet) !== defenseTypeSetKey(nextDefenseTypeSet)) {
      setDefenseTypeSet(nextDefenseTypeSet);
    }
  }, [currentRaid.defenseTypeSets, searchParams, selectedDefenseTypeSet]);

  const selectedDefenseTypeSetKey = defenseTypeSetKey(selectedDefenseTypeSet);
  const selectDefenseTypeSet = (defenseTypeSet: RaidDefenseTypeSet) => {
    if (getRaidDefenseTypeSetKey(defenseTypeSet) === selectedDefenseTypeSetKey) return;
    setDefenseTypeSet(defenseTypeSet);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("defenseTypeSet", getRaidDefenseTypeSetKey(defenseTypeSet));
        next.set("defenseType", defenseTypeSet.primaryDefenseType);
        // The distribution chart's view (difficulty, range) belongs to the defense type it was chosen on.
        next.delete("difficulty");
        next.delete("range");
        return next;
      },
      { replace: true, state: futureLinkState },
    );
    trackGoogleAnalyticsEvent("filter_apply", { scope: "raids", filter: "defenseTypeSet" });
  };
  const selectedDefense = selectedDefenseTypeSet?.primaryDefenseType ?? null;
  const multipleSets = currentRaid.defenseTypeSets.length > 1;
  const defenseQuery = buildDefenseQuery(selectedDefenseTypeSet, multipleSets);

  // The search names a defense type, so a season without one has no search link.
  const youtubeSearchUrl =
    youtubeSearchDateRange && selectedDefense
      ? buildRaidYoutubeSearchUrl({
          raidType: currentRaid.raidType,
          bossName: currentRaid.raidBoss.nameJa,
          defenseType: selectedDefense,
          from: youtubeSearchDateRange.from,
          to: youtubeSearchDateRange.to,
        })
      : null;
  const timelineSearchParams = new URLSearchParams({
    bossUid: currentRaid.raidBoss.uid,
    terrain: currentRaid.terrain,
  });
  if (selectedDefense) timelineSearchParams.set("defenseType", selectedDefense);
  const selectedDifficulty = pageSearchParams.get("difficulty");
  if (selectedDifficulty && WALKTHROUGH_TIMELINE_DIFFICULTIES.some((difficulty) => difficulty === selectedDifficulty)) {
    timelineSearchParams.set("difficulty", selectedDifficulty);
  }
  const timelinesUrl = `/timelines?${timelineSearchParams.toString()}`;
  const videosUrl = withQuery(`${raidPath}/videos`, defenseQuery);

  const screens: ScreenTabItem[] = SCREENS.map((screen) => {
    const path = `${raidPath}${screen.path}`;
    return {
      key: screen.key,
      text: t.screens[screen.key],
      Icon: screen.Icon,
      link: withQuery(path, defenseQuery),
      linkState: futureLinkState,
      active: pathname === path || (screen.path === "" && pathname === `${raidPath}/`),
    };
  });

  const seasonControls = (
    <div className="flex flex-col gap-v2-block-gap">
      <RaidSelector
        raids={allRaids}
        currentRaid={currentRaid}
        belowSelector={
          showCurrentOrClosestRaidLink ? (
            <Link
              to={currentOrClosestRaidPath}
              className={cn(
                "self-end rounded text-xs font-medium text-v2-fg-tertiary hover:text-v2-fg v2-interaction-transition",
                v2FocusRing,
              )}
            >
              {t.currentRaid(currentOrClosestRaidTypeLabel as string)}
            </Link>
          ) : null
        }
      />
      {multipleSets ? (
        <DefenseTypeSwitcher
          defenseTypeSets={currentRaid.defenseTypeSets}
          selectedKey={selectedDefenseTypeSetKey}
          onSelect={selectDefenseTypeSet}
        />
      ) : null}
    </div>
  );

  const guideLinkItems = [
    { key: "videos", title: t.videos, Icon: FilmIcon, to: videosUrl, linkState: futureLinkState },
    { key: "timelines", title: t.guides, Icon: QueueListIcon, to: timelinesUrl },
    ...(youtubeSearchUrl
      ? [{ key: "youtube", title: t.youtube, Icon: MagnifyingGlassIcon, to: youtubeSearchUrl }]
      : []),
  ];
  const mobileLinks: MobileActionLink[] = [
    { key: "videos", title: t.videos, shortTitle: t.videosShort, Icon: FilmIcon, to: videosUrl },
    { key: "timelines", title: t.guides, shortTitle: t.guidesShort, Icon: QueueListIcon, to: timelinesUrl },
    ...(youtubeSearchUrl
      ? [{ key: "youtube", title: t.youtube, shortTitle: "YouTube", Icon: MagnifyingGlassIcon, to: youtubeSearchUrl }]
      : []),
  ];

  const pageBack = verifiedFutureReturn
    ? { title: t.futures, onClick: returnToFutures }
    : { title: t.raids, to: "/raids" };

  const frame = {
    seasonControls,
    navigation: <ScreenNavigation items={screens} />,
    guideLinks: (
      <section aria-labelledby="raid-guide-links" className="flex flex-col gap-1">
        <h2 id="raid-guide-links" className="px-v2-row-x text-xs font-semibold text-v2-fg-tertiary">
          {t.guideLinks}
        </h2>
        <AsideLinks items={guideLinkItems} />
      </section>
    ),
    mobileLinks,
  };

  return (
    <V2Page width="wide">
      <PageHeader
        title={
          currentRaid.raidBoss.nameLanguage ? (
            <>
              <span lang={currentRaid.raidBoss.nameLanguage}>{currentRaid.raidBoss.name}</span> {raidTypeLabel}
            </>
          ) : (
            pageTitle
          )
        }
        description={t.pageDescription}
        back={pageBack}
      />
      <RaidSeasonFrameContext.Provider value={frame}>
        <ScreenNavigationFocusScope>
          <ScreenNavigationToolbar items={screens} compact />
          {selectedDefenseTypeSet && selectedDefense ? (
            <Outlet
              context={
                {
                  currentRaid,
                  allRaids,
                  defenseType: selectedDefense,
                  defenseTypeSet: selectedDefenseTypeSet,
                  signedIn,
                  raidPath,
                  defenseQuery,
                  linkState: futureLinkState,
                  timelinesUrl,
                  youtubeSearchUrl,
                  onChartAddressChange,
                } satisfies RaidPageContext
              }
            />
          ) : (
            // Every screen reads the season by a defense type: its statistics, top parties, videos and comparison.
            <RaidSeasonFrame>
              <RaidUnavailableState raidType={currentRaid.raidType as RaidType} />
            </RaidSeasonFrame>
          )}
        </ScreenNavigationFocusScope>
      </RaidSeasonFrameContext.Provider>
    </V2Page>
  );
}
