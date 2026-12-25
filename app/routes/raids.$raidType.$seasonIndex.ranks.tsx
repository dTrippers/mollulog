import { PlayIcon } from "@heroicons/react/16/solid";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { useCallback, useEffect, useMemo } from "react";
import { type LoaderFunctionArgs, redirect, useLoaderData, useOutletContext, useSearchParams } from "react-router";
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
import { Pagination } from "~/components/v2/primitives/Pagination";
import { RemovableChip } from "~/components/v2/primitives/RemovableChip";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { Switch } from "~/components/v2/primitives/Switch";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { EXACT_PARTY_SEARCH_PARAM, parseExactParties } from "~/domain/raid-exact-parties";
import { canClearWithRecruitedTiers } from "~/domain/raid-formation";
import { buildRaidPartyStudentMap, type PartySlotView, partySlotsFromRank } from "~/domain/raid-party";
import {
  buildRaidRankApiFilter,
  difficultyScoreRange,
  mergeFilteredStudents,
  parseRaidRankStudentLinkParams,
  RANKS_PER_PAGE,
  type RaidRankFilterState,
} from "~/domain/raid-rank-filter";
import { getRaidDifficultyScoreRange, parseDifficulty } from "~/domain/raid-score";
import {
  buildPartyCountOptions,
  difficultyLabel,
  formatClearTimeMillisec,
  formatPartyCountParam,
  formatScoreRangeLabel,
  parsePartyCountParam,
  partyCountFilterKey,
  scoreToClearTime,
  seasonDifficulties,
} from "~/domain/raid-season-detail";
import { trackGoogleAnalyticsEvent, trackGoogleAnalyticsEventIfAllowed } from "~/lib/google-analytics-events.client";
import { type ClearTimeDistribution, fetchClearTimeDistribution } from "~/lib/ranks/clear-time-distribution";
import { fetchRaidOverview } from "~/lib/ranks/overview";
import { fetchRangeStats } from "~/lib/ranks/range-stats";
import type { ParsedRaidRankDocument } from "~/lib/ranks/ranks";
import { defineMessages } from "~/lib/messages";
import { parseSiteAddress } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import type { RaidType } from "~/models/content.d";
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
import { RaidRankStudentPicker } from "./raids.$raidType.$seasonIndex._components/RaidRankStudentPicker";
import { RaidSeasonFrame } from "./raids.$raidType.$seasonIndex._components/RaidSeasonFrame";
import RaidUnavailableState from "./raids.$raidType.$seasonIndex._components/RaidUnavailableState";
import { assertRaidSeasonPageType } from "./raids.$raidType.$seasonIndex._components/raid-season-route-guard";
import {
  hasAppliedRaidRankFilterSettings,
  normalizeRaidRankFilterSettings,
  useRaidRankFilterSettings,
} from "./raids.$raidType.$seasonIndex._components/rank-filter-settings";
import { useRaidRanks } from "./raids.$raidType.$seasonIndex._components/use-raid-ranks";
import { useRanksData } from "./raids.$raidType.$seasonIndex._components/use-ranks-data";

const messages = defineMessages({
  ko: {
    title: "상위권 편성 탐색",
    find: "편성 찾기",
    filterShort: "필터",
    clearFilters: "필터 해제",
    exactTeams: "정확한 편성",
    exactMatch: (count: number) => `${count.toLocaleString()}개 파티가 모두 일치`,
    clearExact: "정확한 편성 해제",
    difficulty: "난이도",
    all: "전체",
    partyCount: "파티 수",
    include: "포함할 학생",
    searchInclude: "포함할 학생 검색",
    exclude: "제외할 학생",
    searchExclude: "제외할 학생 검색",
    excludeNotOwned: "내가 모집하지 않은 학생 제외",
    signInToExclude: "로그인 후 내가 모집하지 않은 학생 제외 필터 사용",
    allowAssist: "조력자 1명 허용",
    onlyWith: "이 학생을 포함한 편성만 보기",
    onlyWithout: "이 학생을 제외한 편성만 보기",
    selectedRange: (range: string) => `선택 구간 · ${range}`,
    clearRange: "선택 구간 해제",
    loadFailed: (message: string) => `순위를 불러오지 못했어요: ${message}`,
    empty: "조건에 맞는 순위 정보가 없어요",
    rank: (rank: number) => `${rank.toLocaleString()}위`,
    scoreTime: "점수/시간",
    watch: "영상 보기",
  },
  en: {
    title: "Top Teams",
    find: "Find Teams",
    filterShort: "Filters",
    clearFilters: "Clear filters",
    exactTeams: "Exact Teams",
    exactMatch: (count: number) => (count === 1 ? "1 team matches" : `All ${count} teams match`),
    clearExact: "Clear exact teams",
    difficulty: "Difficulty",
    all: "All",
    partyCount: "Team Count",
    include: "Students to Include",
    searchInclude: "Search students to include",
    exclude: "Students to Exclude",
    searchExclude: "Search students to exclude",
    excludeNotOwned: "Exclude students I haven't recruited",
    signInToExclude: "Sign in to exclude students you haven't recruited",
    allowAssist: "Allow 1 assist",
    onlyWith: "Only show teams with this student",
    onlyWithout: "Only show teams without this student",
    selectedRange: (range: string) => `Selected range · ${range}`,
    clearRange: "Clear selected range",
    loadFailed: (message: string) => `Couldn't load the ranks: ${message}`,
    empty: "No ranks match these filters.",
    rank: (rank: number) => `#${rank.toLocaleString("en-US")}`,
    scoreTime: "Score / Time",
    watch: "Watch video",
  },
});

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  assertRaidSeasonPageType(params.raidType);
  const url = new URL(request.url);
  if (url.searchParams.get("view") === "combos" && params.raidType && params.seasonIndex) {
    url.searchParams.delete("view");
    const query = url.searchParams.toString();
    return redirect(`/raids/${params.raidType}/${params.seasonIndex}/combos${query ? `?${query}` : ""}`);
  }
  const { env } = context.cloudflare;
  const [rawAllStudents, studentForms, sensei] = await Promise.all([
    getAllStudentsMap(env, true),
    getStudentForms(env),
    getActiveSensei(env, request),
  ]);

  return {
    allStudents: await localizeRaidStudents(
      env,
      buildRaidPartyStudentMap(rawAllStudents, studentForms),
      parseSiteAddress(url.pathname).language,
    ),
    recruitedStudentTiers: sensei ? await getRecruitedStudentTiers(env, sensei.id) : {},
    hasRecruitedStudentData: sensei !== null,
  };
};

const FILTER_PANEL_ID = "raid-ranks-filter";

const TRACKED_FIELDS = [
  "difficulty",
  "includeStudents",
  "excludeStudents",
  "filterNotOwned",
  "allowBorrowedStudent",
] as const;

export default function RaidRanks() {
  const page = useOutletContext<RaidPageContext>();
  const season = page.currentRaid.jpSchedule?.seasonIndex ?? null;
  if (season === null) {
    return (
      <RaidSeasonFrame>
        <RaidUnavailableState />
      </RaidSeasonFrame>
    );
  }
  return <RaidRanksContent page={page} season={season} />;
}

function RaidRanksContent({ page, season }: { page: RaidPageContext; season: number }) {
  const { currentRaid, defenseType, raidPath, signedIn } = page;
  const { allStudents, recruitedStudentTiers, hasRecruitedStudentData } = useLoaderData<typeof loader>();
  const raidType = currentRaid.raidType as RaidType;
  const [searchParams, setSearchParams] = useSearchParams();
  const { showSignIn } = useSignIn();
  const language = useSiteLanguage();
  const text = messages[language];

  const exactParties = useMemo(() => parseExactParties(searchParams), [searchParams]);
  const partyCount = parsePartyCountParam(searchParams.get("partyCount"));
  const scoreGte = parseScoreParam(searchParams.get("scoreGte"));
  const scoreLt = parseScoreParam(searchParams.get("scoreLt"));
  const hasRange = scoreGte !== undefined || scoreLt !== undefined;
  const currentPage = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);

  const updateParams = useCallback(
    (changes: Record<string, string | null>, options: { keepPage?: boolean } = {}) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          for (const [key, value] of Object.entries(changes)) {
            if (value === null) next.delete(key);
            else next.set(key, value);
          }
          if (!options.keepPage) next.delete("page");
          return next;
        },
        { replace: true, preventScrollReset: true, state: page.linkState },
      );
    },
    [page.linkState, setSearchParams],
  );

  const { settings, setSettings, clearSettings } = useRaidRankFilterSettings({
    raidType,
    seasonIndex: season,
    defenseType,
  });

  // A link from 학생 메타, 인기 조합 or an AL-1S answer names the students to include or exclude (`include=uid` or
  // `include=uid:tier`, repeated); they join the saved filter once and leave the URL.
  const linkedStudents = useMemo(() => parseRaidRankStudentLinkParams(searchParams), [searchParams]);
  useEffect(() => {
    const { includeStudents, excludeStudents } = linkedStudents;
    if (includeStudents.length === 0 && excludeStudents.length === 0) return;
    setSettings((previous) => ({
      ...previous,
      includeStudents: includeStudents.reduce(mergeFilteredStudents, previous.includeStudents),
      excludeStudents: excludeStudents.reduce(mergeFilteredStudents, previous.excludeStudents),
    }));
    updateParams({ include: null, exclude: null });
  }, [linkedStudents, setSettings, updateParams]);

  const filterState: RaidRankFilterState = useMemo(() => ({ ...settings, exactParties }), [settings, exactParties]);
  const appliedFilterState = useMemo(
    () => (signedIn ? filterState : { ...filterState, filterNotOwned: false, allowBorrowedStudent: false }),
    [filterState, signedIn],
  );
  const setFilterState = useCallback(
    (updater: (previous: RaidRankFilterState) => RaidRankFilterState) => {
      setSettings((previous) => {
        const previousState = { ...previous, exactParties };
        const nextState = updater(previousState);
        for (const field of TRACKED_FIELDS) {
          if (JSON.stringify(previousState[field]) !== JSON.stringify(nextState[field])) {
            trackGoogleAnalyticsEventIfAllowed("filter_apply", { scope: "raid_ranks", filter: field });
          }
        }
        return normalizeRaidRankFilterSettings(nextState);
      });
      updateParams({});
    },
    [exactParties, setSettings, updateParams],
  );

  // Season data: the difficulties, the clear time bands, and the students and party counts that appear.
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
    !hasRange && appliedFilterState.difficulty && difficulties.includes(appliedFilterState.difficulty)
      ? appliedFilterState.difficulty
      : null;
  const scoreRange = hasRange
    ? { gte: scoreGte, lt: scoreLt }
    : (difficultyScoreRange(difficulty, bands) ?? getRaidDifficultyScoreRange(parseDifficulty(difficulty)));

  const pickableStudents = useMemo(
    () =>
      (seasonStats.data?.studentUsage ?? []).flatMap((usage) => {
        const student = allStudents[usage.studentUid];
        if (!student) return [];
        const tiers = new Set([...usage.slotsByTier, ...usage.assistsByTier].map((item) => item.tier));
        const { name, nameLanguage, altNames } = student;
        return [{ uid: usage.studentUid, name, nameLanguage, altNames, tiers: [...tiers] }];
      }),
    [seasonStats.data, allStudents],
  );
  const partyCountOptions = useMemo(
    () =>
      buildPartyCountOptions(
        (seasonStats.data?.partyCounts ?? []).map((bucket) => bucket.partyCount),
        language,
      ),
    [language, seasonStats.data],
  );

  const recruitedTiers = hasRecruitedStudentData ? recruitedStudentTiers : null;
  const apiFilter = buildRaidRankApiFilter({
    filterState: appliedFilterState,
    allStudents,
    recruitedStudentTiers,
    signedIn,
    score: scoreRange,
  });
  // As in the rank list before, a party marks unrecruited students only while 조력자 1명 허용 is on.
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
    const tiers = slot.tier ? [slot.tier] : [];
    return [
      {
        key: "include",
        label: text.onlyWith,
        Icon: INCLUDE_ACTION_ICON,
        onSelect: () =>
          setFilterState((previous) => ({
            ...previous,
            includeStudents: mergeFilteredStudents(previous.includeStudents, { uid, tiers }),
          })),
      },
      {
        key: "exclude",
        label: text.onlyWithout,
        Icon: EXCLUDE_ACTION_ICON,
        onSelect: () =>
          setFilterState((previous) => ({
            ...previous,
            excludeStudents: mergeFilteredStudents(previous.excludeStudents, { uid, tiers }),
          })),
      },
    ];
  };

  const filtersApplied = hasAppliedRaidRankFilterSettings(settings, signedIn) || partyCount !== null;
  const resetFilters = () => {
    for (const field of TRACKED_FIELDS) {
      const value = filterState[field];
      if (Array.isArray(value) ? value.length > 0 : Boolean(value)) {
        trackGoogleAnalyticsEvent("filter_apply", { scope: "raid_ranks", filter: field });
      }
    }
    clearSettings();
    updateParams({ partyCount: null });
  };

  const selectedPartyKey = partyCountFilterKey(partyCount);
  const filterPanel = (
    <PanelSheet
      panelId={FILTER_PANEL_ID}
      title={text.find}
      Icon={MagnifyingGlassIcon}
      headerAction={
        filtersApplied ? (
          <PanelAction variant="danger" onClick={resetFilters}>
            {text.clearFilters}
          </PanelAction>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-5">
        {exactParties.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <h3 className="text-sm font-semibold text-v2-fg-tertiary sm:text-xs">{text.exactTeams}</h3>
            <RemovableChip
              label={text.exactMatch(exactParties.length)}
              ariaLabel={text.clearExact}
              onRemove={() => updateParams({ [EXACT_PARTY_SEARCH_PARAM]: null })}
            />
          </div>
        ) : null}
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
            onChange={(value) =>
              setFilterState((previous) => ({ ...previous, difficulty: value === "all" ? null : value }))
            }
          />
        ) : null}
        {partyCountOptions.length > 2 ? (
          <FilterChoiceRow
            title={text.partyCount}
            choices={partyCountOptions.map((option) => ({ value: option.key, label: option.label }))}
            value={selectedPartyKey}
            onChange={(key) => {
              const option = partyCountOptions.find((item) => item.key === key);
              trackGoogleAnalyticsEventIfAllowed("filter_apply", { scope: "raid_ranks", filter: "partyCount" });
              updateParams({ partyCount: formatPartyCountParam(option?.filter ?? null) });
            }}
          />
        ) : null}
        <div className="flex flex-col gap-1.5">
          <h3 className="text-sm font-semibold text-v2-fg-tertiary sm:text-xs">{text.include}</h3>
          <RaidRankStudentPicker
            label={text.searchInclude}
            students={pickableStudents}
            selected={filterState.includeStudents}
            onSelect={(student) =>
              setFilterState((previous) => ({
                ...previous,
                includeStudents: mergeFilteredStudents(previous.includeStudents, student),
              }))
            }
            onRemove={(uid) =>
              setFilterState((previous) => ({
                ...previous,
                includeStudents: previous.includeStudents.filter((student) => student.uid !== uid),
              }))
            }
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <h3 className="text-sm font-semibold text-v2-fg-tertiary sm:text-xs">{text.exclude}</h3>
          <RaidRankStudentPicker
            label={text.searchExclude}
            students={pickableStudents}
            selected={filterState.excludeStudents}
            onSelect={(student) =>
              setFilterState((previous) => ({
                ...previous,
                excludeStudents: mergeFilteredStudents(previous.excludeStudents, student),
              }))
            }
            onRemove={(uid) =>
              setFilterState((previous) => ({
                ...previous,
                excludeStudents: previous.excludeStudents.filter((student) => student.uid !== uid),
              }))
            }
          />
          <div className="flex flex-col gap-1.5 pt-1">
            <div className="relative">
              <Switch
                id="raid-ranks-filter-not-owned"
                size="sm"
                checked={signedIn && filterState.filterNotOwned}
                disabled={!signedIn}
                onCheckedChange={(checked) => setFilterState((previous) => ({ ...previous, filterNotOwned: checked }))}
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
            {signedIn && filterState.filterNotOwned ? (
              <Switch
                id="raid-ranks-allow-borrowed"
                size="sm"
                checked={filterState.allowBorrowedStudent}
                onCheckedChange={(checked) =>
                  setFilterState((previous) => ({ ...previous, allowBorrowedStudent: checked }))
                }
                label={text.allowAssist}
              />
            ) : null}
          </div>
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
  const difficultyOf = (score: number) =>
    scoreToClearTime({
      bossUid: currentRaid.raidBoss.uid,
      score,
      bands,
      timeBudgetSec: distribution.data?.timeBudgetSec ?? 0,
    })?.difficulty ?? null;

  return (
    <RaidSeasonFrame
      filterPanel={filterPanel}
      mobilePanels={[
        { panelId: FILTER_PANEL_ID, title: text.find, shortTitle: text.filterShort, Icon: MagnifyingGlassIcon },
      ]}
    >
      <section aria-labelledby="raid-ranks-title" className="flex flex-col gap-v2-block-gap">
        <h2 id="raid-ranks-title" className="text-lg font-bold text-v2-fg">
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
        <RankList
          raidType={raidType}
          season={season}
          defenseType={defenseType}
          apiFilter={apiFilter}
          partyCount={partyCount}
          currentPage={currentPage}
          pageHref={(pageNumber) => {
            const next = new URLSearchParams(searchParams);
            if (pageNumber <= 1) next.delete("page");
            else next.set("page", String(pageNumber));
            const query = next.toString();
            return query ? `${raidPath}/ranks?${query}` : `${raidPath}/ranks`;
          }}
          toSlots={(rank) =>
            forDisplay(rank.parties.map((party) => partySlotsFromRank(party.slots, allStudents, recruitedTiers)))
          }
          tierBadgeFor={tierBadgeFor}
          getStudentActions={getStudentActions}
          clearTimeOf={clearTimeOf}
          difficultyOf={difficultyOf}
        />
      </section>
    </RaidSeasonFrame>
  );
}

function RankList({
  raidType,
  season,
  defenseType,
  apiFilter,
  partyCount,
  currentPage,
  pageHref,
  toSlots,
  tierBadgeFor,
  getStudentActions,
  clearTimeOf,
  difficultyOf,
}: {
  raidType: RaidType;
  season: number;
  defenseType: RaidPageContext["defenseType"];
  apiFilter: ReturnType<typeof buildRaidRankApiFilter>;
  partyCount: { eq?: number; gte?: number } | null;
  currentPage: number;
  pageHref: (page: number) => string;
  toSlots: (rank: ParsedRaidRankDocument) => PartySlotView[][];
  tierBadgeFor: (parties: PartySlotView[][]) => React.ReactNode;
  getStudentActions: (slot: PartySlotView) => RaidPartyStudentAction[];
  clearTimeOf: (score: number) => string;
  difficultyOf: (score: number) => string | null;
}) {
  const text = messages[useSiteLanguage()];
  const ranks = useRaidRanks({ raidType, season, defenseType, apiFilter, partyCount, page: currentPage });

  if (ranks.status === "error") {
    return <StatusNotice tone="danger">{text.loadFailed(ranks.message)}</StatusNotice>;
  }
  if (!ranks.data) {
    return <RaidPartyListSkeleton />;
  }
  if (ranks.data.ranks.length === 0) {
    return (
      <p className="rounded-lg bg-v2-surface p-v2-block-p text-center text-sm text-v2-fg-secondary">{text.empty}</p>
    );
  }

  return (
    <div className={cn("flex flex-col gap-v2-block-gap", ranks.status === "loading" && "opacity-60")}>
      <RaidPartyCardGrid>
        {ranks.data.ranks.map((rank) => {
          const parties = toSlots(rank);
          const rankDifficulty = difficultyOf(rank.score);
          return (
            <RaidPartyCard
              key={`${rank.rank}-${rank.score}`}
              heading={
                <span className="flex items-center gap-2">
                  <span className="min-w-14 text-sm font-semibold text-v2-fg tabular-nums">{text.rank(rank.rank)}</span>
                  {rankDifficulty ? (
                    <DifficultyName difficulty={rankDifficulty} className="text-xs font-medium text-v2-fg-secondary" />
                  ) : null}
                </span>
              }
              parties={parties}
              stats={[
                {
                  label: text.scoreTime,
                  value: <ScoreWithTime score={rank.score} time={clearTimeOf(rank.score)} />,
                },
              ]}
              tierBadge={tierBadgeFor(parties)}
              getStudentActions={getStudentActions}
              actions={
                rank.youtubeIds.length > 0
                  ? rank.youtubeIds.map((youtubeId) => (
                      <a
                        key={youtubeId}
                        href={`https://www.youtube.com/watch?v=${youtubeId}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => trackGoogleAnalyticsEvent("raid_video_opened", { raid_type: raidType })}
                        className={v2ButtonClassName({ variant: "secondary", size: "sm", className: "gap-1" })}
                      >
                        <PlayIcon className="size-3.5" aria-hidden="true" />
                        {text.watch}
                      </a>
                    ))
                  : undefined
              }
            />
          );
        })}
      </RaidPartyCardGrid>
      <Pagination
        currentPage={currentPage}
        totalPages={Math.ceil(ranks.data.totalCount / RANKS_PER_PAGE)}
        getHref={pageHref}
      />
    </div>
  );
}
