import {
  InformationCircleIcon,
  QueueListIcon,
  ShieldCheckIcon,
  TrophyIcon,
  VideoCameraIcon,
} from "@heroicons/react/24/outline";
import dayjs from "dayjs";
import { useEffect, useState } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { Link, Outlet, useLoaderData, useLocation, useNavigate, useSearchParams } from "react-router";
import { createPageErrorBoundary, Page, type PagePanelProps } from "~/components/features/layout";
import { RaidSelector } from "~/components/features/raids";
import { FilterButtons } from "~/components/primitives";
import { findCurrentOrClosestRaidSchedule, raidTypeToParam } from "~/domain/raid";
import { WALKTHROUGH_TIMELINE_DIFFICULTIES } from "~/domain/walkthrough-timeline";
import type { Defense } from "~/graphql/graphql";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { routeError } from "~/lib/http-errors";
import { canonicalLink, socialMeta } from "~/lib/seo";
import { defenseTypeColor, defenseTypeLocale, difficultyLocale, raidTypeLocale } from "~/locales/ko";
import { getRaidDefenseTypeSetByQuery, getRaidDefenseTypeSetKey, type RaidDefenseTypeSet } from "~/models/raid";
import type { RaidType } from "~/models/content.d";
import { buildRaidYoutubeSearchUrl, getVideoDateRange } from "~/models/raid-videos";
import { loadRaidSeasonPage } from "~/views/raid";
import { getRaidSeasonReturnUid, readFutureDetailNavigationState } from "./futures._components/futures-navigation";
import { useFutureDetailReturn } from "./futures._components/use-futures-navigation";
import RaidUnavailableState from "./raids.$raidType.$seasonIndex._components/RaidUnavailableState";
import { assertRaidSeasonPageType } from "./raids.$raidType.$seasonIndex._components/raid-season-route-guard";

function getDefenseTypeSetLabel(defenseTypeSet: RaidDefenseTypeSet) {
  return defenseTypeSet.defenseTypes.map((defenseType) => defenseTypeLocale[defenseType]).join(" / ");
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
  if (!seasonIndex) {
    throw routeError(404, "raid.not_found", "총력전/대결전 정보를 찾을 수 없어요");
  }

  const parsedSeasonIndex = Number.parseInt(seasonIndex, 10);
  if (Number.isNaN(parsedSeasonIndex)) {
    throw routeError(404, "raid.not_found", "총력전/대결전 정보를 찾을 수 없어요");
  }

  const { currentRaid, allRaids, signedIn } = await loadRaidSeasonPage(env, request, raidType, parsedSeasonIndex);

  if (!currentRaid) {
    throw routeError(404, "raid.not_found", "총력전/대결전 정보를 찾을 수 없어요");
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
  const description = `${since.year()}년 ${since.month() + 1}월에 진행${dayjs(currentRaid.endAt).isAfter(dayjs()) ? "될" : "된"} ${[raidTypeName, bossName].filter(Boolean).join(" ")}의 상위권 순위, 학생 통계, 공략 영상 정보 등을 확인해보세요.`;
  return [
    { title: `${title} | 몰루로그` },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname }),
    canonicalLink(location.pathname),
  ];
};

export const ErrorBoundary = createPageErrorBoundary({
  title: "총력전 정보",
  description: "일본 서버에서 개최된 총력전/대결전의 최상위권 편성, 통계, 공략 영상 정보를 확인할 수 있어요",
});

export type RaidPageContext = {
  currentRaid: Awaited<ReturnType<typeof loader>>["currentRaid"];
  allRaids: Awaited<ReturnType<typeof loader>>["allRaids"];
  defenseType: Defense;
  defenseTypeSet: RaidDefenseTypeSet;
  setPanel: (panel: PagePanelProps) => void;
  signedIn: boolean;
};

export default function RaidPage() {
  const { currentRaid, currentOrClosestRaid, allRaids, signedIn, youtubeSearchDateRange } =
    useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname } = location;
  const [searchParams, setSearchParams] = useSearchParams();
  const raidPath = `/raids/${raidTypeToParam(currentRaid.raidType)}/${currentRaid.seasonIndex}`;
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
  const backward = verifiedFutureReturn
    ? {
        title: "미래시",
        to: "/futures",
        onClick: returnToFutures,
      }
    : undefined;

  const [panel, setPanel] = useState<PagePanelProps | undefined>(undefined);
  useEffect(() => {
    if (pathname !== `${raidPath}/ranks` && pathname !== `${raidPath}/videos`) {
      setPanel(undefined);
    }
  }, [pathname, raidPath]);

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
  const selectedDefenseTypeSetKey = defenseTypeSetKey(selectedDefenseTypeSet);
  const selectedDefense = selectedDefenseTypeSet?.primaryDefenseType ?? null;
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

  return (
    <Page
      title={`${raidTypeLocale[currentRaid.raidType as keyof typeof raidTypeLocale] ?? currentRaid.raidType} 정보`}
      description="총력전/대결전의 편성, 통계, 공략 영상 정보를 확인할 수 있어요"
      enableContentViewTransition
      backward={backward}
      belowTitle={
        <RaidSelector
          raids={allRaids}
          currentRaid={currentRaid ?? null}
          belowSelector={
            showCurrentOrClosestRaidLink ? (
              <Link
                to={currentOrClosestRaidPath}
                className="mt-2 block text-right text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {`이번 개최 ${currentOrClosestRaidTypeLabel}으로 이동 →`}
              </Link>
            ) : null
          }
        />
      }
      panels={panel ? [panel] : undefined}
      links={
        youtubeSearchUrl
          ? [
              {
                Icon: VideoCameraIcon,
                title: "YouTube에서 영상 검색",
                shortTitle: "YouTube 검색",
                description: "일본 서버 개최 시점의 영상을 확인해보세요",
                to: youtubeSearchUrl,
              },
            ]
          : undefined
      }
      contentWidth={pathname.endsWith("/videos") ? "full" : "narrow"}
      maxWidth={pathname.endsWith("/videos") ? "wide" : "default"}
      screens={[
        {
          text: "시즌 통계",
          description: "플래티넘 클리어 점수 및 통계 정보",
          Icon: InformationCircleIcon,
          link: raidPath,
          active: pathname === raidPath,
          linkState: futureLinkState,
        },
        {
          text: "상위권 편성",
          Icon: TrophyIcon,
          description: "상위권 편성 정보를 학생/성장도로 찾기",
          link: `${raidPath}/ranks`,
          active: pathname === `${raidPath}/ranks`,
          linkState: futureLinkState,
        },
        {
          text: "영상",
          Icon: VideoCameraIcon,
          description: "공략 영상과 해당 영상에서 사용한 편성 정보 확인",
          link: `${raidPath}/videos`,
          active: pathname === `${raidPath}/videos`,
          linkState: futureLinkState,
        },
        {
          text: "공략/택틱 영상",
          Icon: QueueListIcon,
          description: "선생님들이 공유한 편성별 공략과 택틱 영상",
          link: `/timelines?${timelineSearchParams.toString()}`,
          active: false,
        },
      ]}
    >
      {currentRaid.defenseTypeSets.length > 1 && !pathname.endsWith("/compare") && (
        <div className="my-4">
          <FilterButtons
            surface="page"
            key={`filters-${currentRaid.uid}`}
            Icon={ShieldCheckIcon}
            buttonProps={currentRaid.defenseTypeSets.map((defenseTypeSet) => ({
              text: getDefenseTypeSetLabel(defenseTypeSet),
              subText: defenseTypeSet.difficulty ? difficultyLocale[defenseTypeSet.difficulty] : undefined,
              color: defenseTypeColor[defenseTypeSet.primaryDefenseType],
              active: getRaidDefenseTypeSetKey(defenseTypeSet) === selectedDefenseTypeSetKey,
              onToggle: () => selectDefenseTypeSet(defenseTypeSet),
            }))}
            exclusive
            atLeastOne
          />
        </div>
      )}
      {selectedDefenseTypeSet && selectedDefense ? (
        <Outlet
          context={
            {
              currentRaid,
              allRaids,
              defenseType: selectedDefense,
              defenseTypeSet: selectedDefenseTypeSet,
              setPanel,
              signedIn,
            } satisfies RaidPageContext
          }
        />
      ) : (
        // Every tab reads the season by a defense type: its statistics, top parties, videos and comparison.
        <RaidUnavailableState raidType={currentRaid.raidType as RaidType} />
      )}
    </Page>
  );
}
