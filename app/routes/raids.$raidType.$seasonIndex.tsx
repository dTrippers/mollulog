import { ArrowLeftIcon } from "@heroicons/react/16/solid";
import {
  ArrowsRightLeftIcon,
  ChartBarIcon,
  FilmIcon,
  MagnifyingGlassIcon,
  QueueListIcon,
  TrophyIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import dayjs from "dayjs";
import { useEffect, useState } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { Link, Outlet, useLoaderData, useLocation, useNavigate, useRouteError, useSearchParams } from "react-router";
import { DefenseTypeLabel, RaidBossBackdrop } from "~/components/v2/features/raid-records/RaidRecordBits";
import { DifficultyName } from "~/components/v2/features/raids/DifficultyDot";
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
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { findCurrentOrClosestRaidSchedule, raidTypeToParam } from "~/domain/raid";
import { WALKTHROUGH_TIMELINE_DIFFICULTIES } from "~/domain/walkthrough-timeline";
import type { Defense } from "~/graphql/graphql";
import { formatInstant } from "~/lib/date-time";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { routeError } from "~/lib/http-errors";
import { normalizeRouteError } from "~/lib/route-error";
import { canonicalLink, socialMeta } from "~/lib/seo";
import { cn } from "~/lib/utils";
import { difficultyLocale, raidTypeLocale, terrainLocale } from "~/locales/ko";
import type { RaidType } from "~/models/content.d";
import { getRaidDefenseTypeSetByQuery, getRaidDefenseTypeSetKey, type RaidDefenseTypeSet } from "~/models/raid";
import { buildRaidYoutubeSearchUrl, getVideoDateRange } from "~/models/raid-videos";
import { loadRaidSeasonPage } from "~/views/raid";
import { getRaidSeasonReturnUid, readFutureDetailNavigationState } from "./futures._components/futures-navigation";
import { useFutureDetailReturn } from "./futures._components/use-futures-navigation";
import { RaidSeasonFrame, RaidSeasonFrameContext } from "./raids.$raidType.$seasonIndex._components/RaidSeasonFrame";
import RaidUnavailableState from "./raids.$raidType.$seasonIndex._components/RaidUnavailableState";
import { assertRaidSeasonPageType } from "./raids.$raidType.$seasonIndex._components/raid-season-route-guard";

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
  if (!seasonIndex) {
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

  const videoDateRange = await getVideoDateRange(env, currentRaid);
  const currentOrClosestRaid = findCurrentOrClosestRaidSchedule(allRaids);

  return {
    currentRaid,
    currentOrClosestRaid,
    allRaids,
    signedIn,
    youtubeSearchDateRange: videoDateRange?.youtubeSearchTo
      ? {
          from: videoDateRange.youtubeSearchFrom,
          to: videoDateRange.youtubeSearchTo,
        }
      : null,
  };
};

export const meta: MetaFunction<typeof loader> = ({ data, location }) => {
  if (!data?.currentRaid) {
    return [{ title: "총력전 정보 | 몰루로그" }];
  }

  const { currentRaid } = data;
  const since = dayjs(currentRaid.startAt);
  const raidTypeName = raidTypeLocale[currentRaid.raidType as keyof typeof raidTypeLocale] ?? currentRaid.raidType;
  // A boss BAQL has no name for in any language leaves its name out.
  const bossName = currentRaid.raidBoss.name;
  const title = `${[raidTypeName, "시즌", `#${currentRaid.seasonIndex}`, bossName].filter(Boolean).join(" ")}(${since.year()}년 ${since.month() + 1}월) 정보`;
  const description = `${since.year()}년 ${since.month() + 1}월에 진행${dayjs(currentRaid.endAt).isAfter(dayjs()) ? "될" : "된"} ${[raidTypeName, bossName].filter(Boolean).join(" ")}의 상위권 순위, 학생 통계, 공략 영상 정보 등을 확인해 보세요.`;
  return [
    { title: `${title} | 몰루로그` },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname }),
    canonicalLink(location.pathname),
  ];
};

// A failed season keeps the page frame and shows the route's public message with a reload.
export function ErrorBoundary() {
  const normalized = normalizeRouteError(useRouteError());
  return (
    <V2Page width="wide">
      <PageHeader back={{ title: "총력전·대결전", to: "/raids" }} title={normalized.title} />
      <PageMain>
        <section className="flex flex-col gap-v2-group-gap rounded-lg bg-v2-surface p-v2-block-p">
          <StatusNotice tone="danger">{normalized.message}</StatusNotice>
          <div>
            <Button variant="secondary" onClick={() => window.location.reload()}>
              새로고침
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
};

const SCREENS = [
  { key: "overview", path: "", text: "시즌 개요", Icon: ChartBarIcon },
  { key: "students", path: "/students", text: "학생 메타", Icon: UserGroupIcon },
  { key: "ranks", path: "/ranks", text: "상위권 편성", Icon: TrophyIcon },
  { key: "compare", path: "/compare", text: "시즌 비교", Icon: ArrowsRightLeftIcon },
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
  return (
    <fieldset className="flex min-w-0 flex-col gap-1 rounded-lg bg-v2-surface p-2">
      <legend className="sr-only">방어 타입</legend>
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
                {difficultyLocale[defenseTypeSet.difficulty] ?? defenseTypeSet.difficulty}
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
  const timeZone = useDisplayTimeZone();
  const { pathname } = location;
  const [searchParams, setSearchParams] = useSearchParams();
  const raidPath = `/raids/${raidTypeToParam(currentRaid.raidType)}/${currentRaid.seasonIndex}`;
  const raidTypeLabel = raidTypeLocale[currentRaid.raidType as keyof typeof raidTypeLocale] ?? currentRaid.raidType;
  const currentOrClosestRaidPath = currentOrClosestRaid
    ? `/raids/${raidTypeToParam(currentOrClosestRaid.raidType)}/${currentOrClosestRaid.seasonIndex}`
    : null;
  const currentOrClosestRaidTypeLabel = currentOrClosestRaid
    ? (raidTypeLocale[currentOrClosestRaid.raidType as keyof typeof raidTypeLocale] ?? currentOrClosestRaid.raidType)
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
        next.delete("difficulty");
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
  const selectedDifficulty = searchParams.get("difficulty");
  if (selectedDifficulty && WALKTHROUGH_TIMELINE_DIFFICULTIES.some((difficulty) => difficulty === selectedDifficulty)) {
    timelineSearchParams.set("difficulty", selectedDifficulty);
  }
  const timelinesUrl = `/timelines?${timelineSearchParams.toString()}`;
  const videosUrl = withQuery(`${raidPath}/videos`, defenseQuery);

  const screens: ScreenTabItem[] = SCREENS.map((screen) => {
    const path = `${raidPath}${screen.path}`;
    return {
      key: screen.key,
      text: screen.text,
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
              {`이번 개최 ${currentOrClosestRaidTypeLabel}으로 이동 →`}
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
    { key: "videos", title: "수집 영상", Icon: FilmIcon, to: videosUrl, linkState: futureLinkState },
    { key: "timelines", title: "공략/택틱 영상", Icon: QueueListIcon, to: timelinesUrl },
    ...(youtubeSearchUrl
      ? [{ key: "youtube", title: "YouTube 검색", Icon: MagnifyingGlassIcon, to: youtubeSearchUrl }]
      : []),
  ];
  const mobileLinks: MobileActionLink[] = [
    { key: "videos", title: "수집 영상", shortTitle: "영상", Icon: FilmIcon, to: videosUrl },
    { key: "timelines", title: "공략/택틱 영상", shortTitle: "공략", Icon: QueueListIcon, to: timelinesUrl },
    ...(youtubeSearchUrl
      ? [
          {
            key: "youtube",
            title: "YouTube 검색",
            shortTitle: "YouTube",
            Icon: MagnifyingGlassIcon,
            to: youtubeSearchUrl,
          },
        ]
      : []),
  ];

  const highestDifficulty = selectedDefenseTypeSet?.difficulty ?? null;
  const hero = (
    <header className="relative flex min-h-[5.75rem] flex-col justify-center overflow-hidden rounded-lg bg-v2-surface px-4 py-3.5">
      <RaidBossBackdrop bossUid={currentRaid.raidBoss.uid} />
      <div className="relative flex flex-col gap-1.5">
        {verifiedFutureReturn ? (
          <button
            type="button"
            onClick={returnToFutures}
            className={cn(
              "mb-1 inline-flex w-fit cursor-pointer items-center gap-1 rounded-md text-sm text-v2-fg-secondary hover:text-v2-fg v2-interaction-transition",
              v2FocusRing,
            )}
          >
            <ArrowLeftIcon className="size-4" aria-hidden="true" />
            미래시
          </button>
        ) : null}
        <h1 className="flex flex-wrap items-baseline gap-x-2 text-xl font-bold text-v2-fg">
          <span>{currentRaid.raidBoss.name ?? raidTypeLabel}</span>
          <span className="text-sm font-medium text-v2-fg-secondary">{`${raidTypeLabel} #${currentRaid.seasonIndex}`}</span>
        </h1>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-v2-fg-secondary">
          <span className="tabular-nums">
            {currentRaid.startAt ? formatInstant(currentRaid.startAt, { timeZone, format: "YYYY/MM/DD" }) : "-"}
            {" ~ "}
            {currentRaid.endAt ? formatInstant(currentRaid.endAt, { timeZone, format: "MM/DD" }) : "-"}
          </span>
          <span aria-hidden="true" className="text-v2-fg-tertiary">
            ·
          </span>
          <span>{terrainLocale[currentRaid.terrain]}</span>
          {selectedDefenseTypeSet ? (
            <>
              <span aria-hidden="true" className="text-v2-fg-tertiary">
                ·
              </span>
              {selectedDefenseTypeSet.defenseTypes.map((defenseType) => (
                <DefenseTypeLabel key={defenseType} defenseType={defenseType} />
              ))}
            </>
          ) : null}
          {highestDifficulty ? (
            <>
              <span aria-hidden="true" className="text-v2-fg-tertiary">
                ·
              </span>
              <DifficultyName difficulty={highestDifficulty} />
            </>
          ) : null}
        </p>
      </div>
    </header>
  );

  const frame = {
    seasonControls,
    navigation: <ScreenNavigation items={screens} />,
    guideLinks: (
      <section aria-labelledby="raid-guide-links" className="flex flex-col gap-1">
        <h2 id="raid-guide-links" className="px-v2-row-x text-xs font-semibold text-v2-fg-tertiary">
          공략 · 영상
        </h2>
        <AsideLinks items={guideLinkItems} />
      </section>
    ),
    hero,
    mobileLinks,
  };

  return (
    <V2Page width="wide">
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
