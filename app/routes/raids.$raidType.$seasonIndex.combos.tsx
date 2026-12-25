import { PlayIcon } from "@heroicons/react/16/solid";
import { FunnelIcon } from "@heroicons/react/24/outline";
import { useCallback, useMemo, useState } from "react";
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useSearchParams } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { FormationTierBadge } from "~/components/v2/features/raid-formations/FormationParts";
import { DifficultyName, difficultyColor } from "~/components/v2/features/raids/DifficultyDot";
import {
  EXCLUDE_ACTION_ICON,
  INCLUDE_ACTION_ICON,
  RaidPartyCard,
  type RaidPartyStudentAction,
} from "~/components/v2/features/raids/RaidPartyCard";
import { PanelAction, PanelSheet } from "~/components/v2/layout";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { v2ButtonClassName } from "~/components/v2/primitives/Button";
import { RemovableChip } from "~/components/v2/primitives/RemovableChip";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { Switch } from "~/components/v2/primitives/Switch";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { raidTypeFromParam } from "~/domain/raid";
import { buildExactPartiesPath, partiesContainExactParties } from "~/domain/raid-exact-parties";
import { canClearWithRecruitedTiers } from "~/domain/raid-formation";
import { buildRaidPartyStudentMap, type PartySlotView, partySlotsFromServer } from "~/domain/raid-party";
import { buildRaidRankApiFilter, formationMatchesFilter, type RaidRankFilterState } from "~/domain/raid-rank-filter";
import {
  buildPartyCountOptions,
  difficultyLabel,
  formatClearTimeMillisec,
  formatPartyCountParam,
  formatScoreRangeLabel,
  formatShare,
  parsePartyCountParam,
  partyCountFilterKey,
  scoreToClearTime,
  seasonDifficulties,
  seasonScreenPath,
} from "~/domain/raid-season-detail";
import { trackGoogleAnalyticsEventIfAllowed } from "~/lib/google-analytics-events.client";
import { type ClearTimeDistribution, fetchClearTimeDistribution } from "~/lib/ranks/clear-time-distribution";
import { fetchRaidOverview } from "~/lib/ranks/overview";
import { fetchRangeStats, type RangeStats, type RangeStatsOftenUsedParty } from "~/lib/ranks/range-stats";
import { defineMessages } from "~/lib/messages";
import { parseSiteAddress } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import type { RaidType } from "~/models/content.d";
import { getRaidDefenseTypeSetByQuery } from "~/models/raid";
import { getKoreanRaidScheduleByTypeAndSeason } from "~/models/raid-season.server";
import { getRaidVideoParties } from "~/models/raid-videos";
import { getRaidVideos } from "~/models/raid-videos.server";
import { getRecruitedStudentTiers } from "~/models/recruited-student";
import { getAllStudentsMap, getStudentForms } from "~/models/student";
import { localizeRaidStudents } from "~/views/raid-names";
import type { RaidPageContext } from "./raids.$raidType.$seasonIndex";
import { ChoiceStripe, FilterChoiceRow } from "./raids.$raidType.$seasonIndex._components/FilterChoiceRow";
import {
  parseScoreParam,
  RaidPartyCardGrid,
  RaidPartyListSkeleton,
  ScoreWithTime,
} from "./raids.$raidType.$seasonIndex._components/RaidPartyListParts";
import { RaidSeasonFrame } from "./raids.$raidType.$seasonIndex._components/RaidSeasonFrame";
import RaidUnavailableState from "./raids.$raidType.$seasonIndex._components/RaidUnavailableState";
import { assertRaidSeasonPageType } from "./raids.$raidType.$seasonIndex._components/raid-season-route-guard";
import { useRanksData } from "./raids.$raidType.$seasonIndex._components/use-ranks-data";

const messages = defineMessages({
  ko: {
    title: "인기 조합",
    filter: "필터",
    clearFilters: "필터 해제",
    difficulty: "난이도",
    all: "전체",
    partyCount: "파티 수",
    myStudents: "내 학생 기준",
    excludeNotOwned: "내가 모집하지 않은 학생 제외",
    signInToExclude: "로그인 후 내가 모집하지 않은 학생 제외 필터 사용",
    allowAssist: "조력자 1명 허용",
    withStudent: "이 학생을 포함한 편성 탐색",
    withoutStudent: "이 학생을 제외한 편성 탐색",
    selectedRange: (range: string) => `선택 구간 · ${range}`,
    clearRange: "선택 구간 해제",
    loadFailed: (message: string) => `인기 조합을 불러오지 못했어요: ${message}`,
    empty: (limit: number) => `조건에 맞는 인기 조합이 없어요. 인기 조합은 상위 ${limit}개까지만 볼 수 있어요.`,
    findInRanks: "상위권 편성 탐색에서 찾기 →",
    usageShare: (share: string) => `사용 비율 ${share}`,
    bestScoreTime: "최고 점수/시간",
    bestRank: "최고 순위",
    rank: (rank: number) => `${rank.toLocaleString()}위`,
    watch: "영상 보기",
    viewRanks: "이 편성 순위 보기 →",
    more: "더 보기",
  },
  en: {
    title: "Popular Combos",
    filter: "Filters",
    clearFilters: "Clear filters",
    difficulty: "Difficulty",
    all: "All",
    partyCount: "Team Count",
    myStudents: "My Students",
    excludeNotOwned: "Exclude students I haven't recruited",
    signInToExclude: "Sign in to exclude students you haven't recruited",
    allowAssist: "Allow 1 assist",
    withStudent: "Find teams with this student",
    withoutStudent: "Find teams without this student",
    selectedRange: (range: string) => `Selected range · ${range}`,
    clearRange: "Clear selected range",
    loadFailed: (message: string) => `Couldn't load the popular combos: ${message}`,
    empty: (limit: number) => `No popular combos match these filters. Only the top ${limit} combos are listed.`,
    findInRanks: "Search in Top Teams →",
    usageShare: (share: string) => `Usage ${share}`,
    bestScoreTime: "Best Score / Time",
    bestRank: "Best Rank",
    rank: (rank: number) => `#${rank.toLocaleString("en-US")}`,
    watch: "Watch video",
    viewRanks: "See ranks with this combo →",
    more: "Show more",
  },
});

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  assertRaidSeasonPageType(params.raidType);
  const { env, ctx } = context.cloudflare;
  const parsedSeasonIndex = Number.parseInt(params.seasonIndex ?? "", 10);
  const [rawAllStudents, studentForms, sensei, currentRaid] = await Promise.all([
    getAllStudentsMap(env, true),
    getStudentForms(env),
    getActiveSensei(env, request),
    params.raidType && Number.isInteger(parsedSeasonIndex)
      ? getKoreanRaidScheduleByTypeAndSeason(env, raidTypeFromParam(params.raidType), parsedSeasonIndex)
      : Promise.resolve(null),
  ]);

  let videoPartyLists: string[][][] = [];
  if (currentRaid && currentRaid.defenseTypeSets.length > 0) {
    const url = new URL(request.url);
    const defenseTypeSet = getRaidDefenseTypeSetByQuery(
      currentRaid.defenseTypeSets,
      url.searchParams.get("defenseTypeSet"),
      url.searchParams.get("defenseType"),
    );
    try {
      const { videos } = await getRaidVideos(
        env,
        {
          raidType: currentRaid.raidType,
          boss: currentRaid.raidBoss.uid,
          defenseType: defenseTypeSet?.primaryDefenseType,
          limit: 100,
          offset: 0,
        },
        { ctx },
      );
      videoPartyLists = videos
        .map((video) =>
          getRaidVideoParties(video).map((party) =>
            party.slots.flatMap((slot) => (slot.studentUid ? [slot.studentUid] : [])),
          ),
        )
        .filter((parties) => parties.length > 0);
    } catch {
      // Video matching is auxiliary to top formations; never block the screen when video storage is unavailable.
      videoPartyLists = [];
    }
  }

  return {
    allStudents: await localizeRaidStudents(
      env,
      buildRaidPartyStudentMap(rawAllStudents, studentForms),
      parseSiteAddress(new URL(request.url).pathname).language,
    ),
    recruitedStudentTiers: sensei ? await getRecruitedStudentTiers(env, sensei.id) : {},
    hasRecruitedStudentData: sensei !== null,
    videoPartyLists,
  };
};

const FILTER_PANEL_ID = "raid-combos-filter";
const TOP_FORMATIONS = 20;
const FORMATIONS_SHOWN_FIRST = 5;

export default function RaidCombos() {
  const page = useOutletContext<RaidPageContext>();
  const season = page.currentRaid.jpSchedule?.seasonIndex ?? null;
  if (season === null) {
    return (
      <RaidSeasonFrame>
        <RaidUnavailableState />
      </RaidSeasonFrame>
    );
  }
  return <RaidCombosContent page={page} season={season} />;
}

function RaidCombosContent({ page, season }: { page: RaidPageContext; season: number }) {
  const { currentRaid, defenseType, raidPath, defenseQuery, signedIn } = page;
  const { allStudents, recruitedStudentTiers, hasRecruitedStudentData, videoPartyLists } =
    useLoaderData<typeof loader>();
  const raidType = currentRaid.raidType as RaidType;
  const [searchParams, setSearchParams] = useSearchParams();
  const { showSignIn } = useSignIn();
  const language = useSiteLanguage();
  const text = messages[language];

  const requestedDifficulty = searchParams.get("difficulty");
  const partyCount = parsePartyCountParam(searchParams.get("partyCount"));
  const scoreGte = parseScoreParam(searchParams.get("scoreGte"));
  const scoreLt = parseScoreParam(searchParams.get("scoreLt"));
  const hasRange = scoreGte !== undefined || scoreLt !== undefined;

  const [filterNotOwned, setFilterNotOwned] = useState(false);
  const [allowBorrowedStudent, setAllowBorrowedStudent] = useState(false);

  const updateParams = useCallback(
    (changes: Record<string, string | null>) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          for (const [key, value] of Object.entries(changes)) {
            if (value === null) next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace: true, preventScrollReset: true, state: page.linkState },
      );
    },
    [page.linkState, setSearchParams],
  );

  const seasonKey = `${raidType}:${season}:${defenseType}`;
  const overview = useRanksData(seasonKey, () => fetchRaidOverview({ raidType, season, defenseType }));
  const distribution = useRanksData<ClearTimeDistribution>(seasonKey, () =>
    fetchClearTimeDistribution({ raidType, season, defenseType }),
  );
  const seasonStats = useRanksData(seasonKey, () => fetchRangeStats({ raidType, season, defenseType, topParties: 1 }));
  const bands = distribution.data?.bands ?? [];
  const difficulties = useMemo(() => {
    const clearLevels: Record<string, number> = {};
    for (const [difficulty, count] of Object.entries(overview.data?.clearLevels ?? {})) {
      clearLevels[difficulty] = Number(count);
    }
    return seasonDifficulties({ bands, clearLevels });
  }, [overview.data, bands]);
  const difficulty =
    !hasRange && requestedDifficulty && difficulties.includes(requestedDifficulty) ? requestedDifficulty : null;

  const partyCountOptions = useMemo(
    () =>
      buildPartyCountOptions(
        (seasonStats.data?.partyCounts ?? []).map((bucket) => bucket.partyCount),
        language,
      ),
    [language, seasonStats.data],
  );

  const appliedFilterState: RaidRankFilterState = useMemo(
    () => ({
      difficulty,
      exactParties: [],
      includeStudents: [],
      excludeStudents: [],
      filterNotOwned: signedIn && filterNotOwned,
      allowBorrowedStudent: signedIn && filterNotOwned && allowBorrowedStudent,
    }),
    [difficulty, signedIn, filterNotOwned, allowBorrowedStudent],
  );

  const recruitedTiers = hasRecruitedStudentData ? recruitedStudentTiers : null;
  const apiFilter = buildRaidRankApiFilter({
    filterState: appliedFilterState,
    allStudents,
    recruitedStudentTiers,
    signedIn,
    score: undefined,
  });
  const forDisplay = (parties: PartySlotView[][]) =>
    apiFilter.showUnrecruitedStudents
      ? parties
      : parties.map((slots) => slots.map((slot) => ({ ...slot, unrecruited: false })));
  const studentForms = useMemo(() => {
    const forms: Record<string, { primaryUid: string }> = {};
    for (const [uid, student] of Object.entries(allStudents)) {
      if (student.primaryUid) forms[uid] = { primaryUid: student.primaryUid };
    }
    return forms;
  }, [allStudents]);
  const tierBadgeFor = (parties: PartySlotView[][]) => {
    if (!hasRecruitedStudentData) return null;
    const slots = parties.flat().flatMap((slot) => (slot.uid ? [{ uid: slot.uid, tier: slot.tier }] : []));
    return canClearWithRecruitedTiers(slots, recruitedStudentTiers, studentForms) ? <FormationTierBadge /> : null;
  };

  const getStudentActions = (slot: PartySlotView): RaidPartyStudentAction[] => {
    const uid = slot.uid;
    if (!uid) return [];
    return [
      {
        key: "include",
        label: text.withStudent,
        Icon: INCLUDE_ACTION_ICON,
        to: seasonScreenPath(`${raidPath}/ranks`, defenseQuery, { include: uid, scoreGte, scoreLt }),
      },
      {
        key: "exclude",
        label: text.withoutStudent,
        Icon: EXCLUDE_ACTION_ICON,
        to: seasonScreenPath(`${raidPath}/ranks`, defenseQuery, { exclude: uid, scoreGte, scoreLt }),
      },
    ];
  };

  const filtersApplied = difficulty !== null || partyCount !== null || (signedIn && filterNotOwned);
  const resetFilters = () => {
    setFilterNotOwned(false);
    setAllowBorrowedStudent(false);
    updateParams({ difficulty: null, partyCount: null });
  };

  const selectedPartyKey = partyCountFilterKey(partyCount);
  const filterPanel = (
    <PanelSheet
      panelId={FILTER_PANEL_ID}
      title={text.filter}
      Icon={FunnelIcon}
      headerAction={
        filtersApplied ? (
          <PanelAction variant="danger" onClick={resetFilters}>
            {text.clearFilters}
          </PanelAction>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-5">
        {difficulties.length > 1 && !hasRange ? (
          <FilterChoiceRow
            title={text.difficulty}
            choices={[
              { value: "all", label: text.all },
              ...difficulties.map((item) => ({
                value: item,
                label: difficultyLabel(item, language),
                mark: <ChoiceStripe color={difficultyColor(item)} />,
              })),
            ]}
            value={difficulty ?? "all"}
            onChange={(value) => {
              trackGoogleAnalyticsEventIfAllowed("filter_apply", { scope: "raid_combos", filter: "difficulty" });
              updateParams({ difficulty: value === "all" ? null : value });
            }}
          />
        ) : null}
        {partyCountOptions.length > 2 ? (
          <FilterChoiceRow
            title={text.partyCount}
            choices={partyCountOptions.map((option) => ({ value: option.key, label: option.label }))}
            value={selectedPartyKey}
            onChange={(key) => {
              const option = partyCountOptions.find((item) => item.key === key);
              trackGoogleAnalyticsEventIfAllowed("filter_apply", { scope: "raid_combos", filter: "partyCount" });
              updateParams({ partyCount: formatPartyCountParam(option?.filter ?? null) });
            }}
          />
        ) : null}
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-v2-fg-tertiary sm:text-xs">{text.myStudents}</h3>
          <div className="relative">
            <Switch
              id="raid-combos-filter-not-owned"
              size="sm"
              checked={signedIn && filterNotOwned}
              disabled={!signedIn}
              onCheckedChange={(checked) => {
                setFilterNotOwned(checked);
                if (!checked) setAllowBorrowedStudent(false);
              }}
              label={text.excludeNotOwned}
            />
            {!signedIn ? (
              <button
                type="button"
                onClick={showSignIn}
                aria-label={text.signInToExclude}
                className={cn("absolute inset-0 cursor-pointer rounded-md", v2FocusRing)}
              />
            ) : null}
          </div>
          {signedIn && filterNotOwned ? (
            <Switch
              id="raid-combos-allow-borrowed"
              size="sm"
              checked={allowBorrowedStudent}
              onCheckedChange={setAllowBorrowedStudent}
              label={text.allowAssist}
            />
          ) : null}
        </div>
      </div>
    </PanelSheet>
  );

  const clearTimeOf = (score: number) => {
    const time = scoreToClearTime({
      bossUid: currentRaid.raidBoss.uid,
      score,
      bands,
      timeBudgetSec: distribution.data?.timeBudgetSec ?? 0,
    });
    return time ? formatClearTimeMillisec(time.clearTimeMillisec) : "—";
  };

  return (
    <RaidSeasonFrame
      filterPanel={filterPanel}
      mobilePanels={[{ panelId: FILTER_PANEL_ID, title: text.filter, shortTitle: text.filter, Icon: FunnelIcon }]}
    >
      <section aria-labelledby="raid-combos-title" className="flex flex-col gap-v2-block-gap">
        <h2 id="raid-combos-title" className="text-lg font-bold text-v2-fg">
          {text.title}
        </h2>
        {hasRange ? (
          <div className="flex flex-wrap gap-1.5">
            <RemovableChip
              label={text.selectedRange(formatScoreRangeLabel(scoreGte, scoreLt, language))}
              ariaLabel={text.clearRange}
              onRemove={() => updateParams({ scoreGte: null, scoreLt: null })}
            />
          </div>
        ) : null}
        {overview.status === "error" ? (
          <StatusNotice tone="danger">{text.loadFailed(overview.message)}</StatusNotice>
        ) : (
          <FormationList
            raidType={raidType}
            season={season}
            defenseType={defenseType}
            difficulties={difficulties}
            difficulty={difficulty}
            range={hasRange ? { scoreGte, scoreLt } : null}
            ready={overview.data !== null}
            linkState={page.linkState}
            matches={(parties) =>
              formationMatchesFilter({ parties, filterState: appliedFilterState, signedIn, partyCount })
            }
            toSlots={(party) => partySlotsFromServer(party, allStudents, recruitedTiers)}
            forDisplay={forDisplay}
            tierBadgeFor={tierBadgeFor}
            getStudentActions={getStudentActions}
            clearTimeOf={clearTimeOf}
            ranksPathOf={(parties) =>
              buildExactPartiesPath(seasonScreenPath(`${raidPath}/ranks`, defenseQuery, { scoreGte, scoreLt }), parties)
            }
            hasMatchingVideo={(parties) =>
              videoPartyLists.some((videoParties) => partiesContainExactParties(videoParties, parties))
            }
            videosPathOf={(parties) =>
              buildExactPartiesPath(seasonScreenPath(`${raidPath}/videos`, defenseQuery), parties)
            }
            explorePath={seasonScreenPath(`${raidPath}/ranks`, defenseQuery, { scoreGte, scoreLt })}
          />
        )}
      </section>
    </RaidSeasonFrame>
  );
}

type ServerParty = RangeStatsOftenUsedParty["parties"][number];

function FormationList({
  raidType,
  season,
  defenseType,
  difficulties,
  difficulty,
  range,
  ready,
  linkState,
  matches,
  toSlots,
  forDisplay,
  tierBadgeFor,
  getStudentActions,
  clearTimeOf,
  ranksPathOf,
  hasMatchingVideo,
  videosPathOf,
  explorePath,
}: {
  raidType: RaidType;
  season: number;
  defenseType: RaidPageContext["defenseType"];
  difficulties: string[];
  difficulty: string | null;
  range: { scoreGte?: number; scoreLt?: number } | null;
  ready: boolean;
  linkState: unknown;
  matches: (parties: PartySlotView[][]) => boolean;
  toSlots: (party: ServerParty) => PartySlotView[];
  forDisplay: (parties: PartySlotView[][]) => PartySlotView[][];
  tierBadgeFor: (parties: PartySlotView[][]) => React.ReactNode;
  getStudentActions: (slot: PartySlotView) => RaidPartyStudentAction[];
  clearTimeOf: (score: number) => string;
  ranksPathOf: (parties: string[][]) => string;
  hasMatchingVideo: (parties: string[][]) => boolean;
  videosPathOf: (parties: string[][]) => string;
  explorePath: string;
}) {
  const text = messages[useSiteLanguage()];
  // Without a range or a difficulty, a season with several difficulties lists each difficulty's formations apart.
  const groups: (string | null)[] =
    range || difficulty ? [difficulty] : difficulties.length > 1 ? difficulties : [null];
  const key = ready
    ? `${raidType}:${season}:${defenseType}:${range ? `${range.scoreGte}:${range.scoreLt}` : groups.join(",")}`
    : null;
  const stats = useRanksData(key, async () => {
    const entries = await Promise.all(
      groups.map(async (group) => {
        const result: RangeStats = range
          ? await fetchRangeStats({
              raidType,
              season,
              defenseType,
              scoreGte: range.scoreGte,
              scoreLt: range.scoreLt,
              topParties: TOP_FORMATIONS,
            })
          : group
            ? await fetchRangeStats({ raidType, season, defenseType, difficulty: group, topParties: TOP_FORMATIONS })
            : await fetchRangeStats({ raidType, season, defenseType, topParties: TOP_FORMATIONS });
        return { group, result };
      }),
    );
    return entries;
  });

  if (stats.status === "error") {
    return <StatusNotice tone="danger">{text.loadFailed(stats.message)}</StatusNotice>;
  }
  if (!stats.data) {
    return <RaidPartyListSkeleton />;
  }

  const sections = stats.data.map(({ group, result }) => ({
    group,
    sampleSize: result.sampleSize,
    formations: result.oftenUsedParties
      .map((formation, index) => ({ formation, index, parties: formation.parties.map(toSlots) }))
      .filter(({ parties }) => matches(parties)),
  }));
  if (sections.every((section) => section.formations.length === 0)) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg bg-v2-surface p-v2-block-p text-center text-sm text-v2-fg-secondary">
        <p>{text.empty(TOP_FORMATIONS)}</p>
        <Link to={explorePath} state={linkState} className={v2ButtonClassName({ variant: "secondary", size: "sm" })}>
          {text.findInRanks}
        </Link>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-v2-group-gap", stats.status === "loading" && "opacity-60")}>
      {sections.map((section) =>
        section.formations.length === 0 ? null : (
          <FormationSection
            key={section.group ?? "all"}
            title={sections.length > 1 && section.group ? <DifficultyName difficulty={section.group} /> : null}
            items={section.formations}
            render={({ formation, index, parties }) => {
              const uids = formation.parties.map((party) =>
                party.students.flatMap((slot) => (slot.slot === "student" && slot.student ? [slot.student.uid] : [])),
              );
              return (
                <RaidPartyCard
                  key={`${section.group ?? "all"}-${index}`}
                  heading={
                    <span className="flex items-baseline gap-2">
                      <span className="text-sm font-semibold text-v2-fg">{`#${index + 1}`}</span>
                      <span className="text-sm text-v2-fg-secondary tabular-nums">
                        {text.usageShare(
                          formatShare(section.sampleSize > 0 ? formation.count / section.sampleSize : 0),
                        )}
                      </span>
                    </span>
                  }
                  parties={forDisplay(parties)}
                  stats={[
                    {
                      label: text.bestScoreTime,
                      value: <ScoreWithTime score={formation.maxScore} time={clearTimeOf(formation.maxScore)} />,
                    },
                    { label: text.bestRank, value: text.rank(formation.maxRank) },
                  ]}
                  tierBadge={tierBadgeFor(parties)}
                  getStudentActions={getStudentActions}
                  actions={
                    <>
                      {hasMatchingVideo(uids) ? (
                        <Link
                          to={videosPathOf(uids)}
                          state={linkState}
                          className={v2ButtonClassName({ variant: "secondary", size: "sm", className: "gap-1" })}
                        >
                          <PlayIcon className="size-3.5" aria-hidden="true" />
                          {text.watch}
                        </Link>
                      ) : null}
                      <Link
                        to={ranksPathOf(uids)}
                        state={linkState}
                        className={v2ButtonClassName({ variant: "secondary", size: "sm" })}
                      >
                        {text.viewRanks}
                      </Link>
                    </>
                  }
                />
              );
            }}
          />
        ),
      )}
    </div>
  );
}

// One difficulty's formations: the first five, then the rest after "더 보기". Wide lists show two cards a row.
function FormationSection<T>({
  title,
  items,
  render,
}: {
  title: React.ReactNode;
  items: T[];
  render: (item: T) => React.ReactNode;
}) {
  const text = messages[useSiteLanguage()];
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, FORMATIONS_SHOWN_FIRST);
  return (
    <div className="flex flex-col gap-v2-block-gap">
      {title ? <h3 className="text-base font-semibold text-v2-fg">{title}</h3> : null}
      <RaidPartyCardGrid>{shown.map(render)}</RaidPartyCardGrid>
      {!expanded && items.length > FORMATIONS_SHOWN_FIRST ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className={v2ButtonClassName({ variant: "secondary", size: "sm", className: "self-center" })}
        >
          {text.more}
        </button>
      ) : null}
    </div>
  );
}
