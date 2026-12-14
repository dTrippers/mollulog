import { PlayIcon } from "@heroicons/react/16/solid";
import { ListBulletIcon, MagnifyingGlassIcon, RectangleGroupIcon } from "@heroicons/react/24/outline";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useSearchParams } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { FormationTierBadge } from "~/components/v2/features/raid-formations/FormationParts";
import { DifficultyName, difficultyColor } from "~/components/v2/features/raids/DifficultyDot";
import {
  EXCLUDE_ACTION_ICON,
  INCLUDE_ACTION_ICON,
  RaidPartyCard,
  type RaidPartyStudentAction,
  STUDENT_DETAIL_ACTION_ICON,
} from "~/components/v2/features/raids/RaidPartyCard";
import { PanelAction, PanelSheet, ScreenTabs } from "~/components/v2/layout";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { v2ButtonClassName } from "~/components/v2/primitives/Button";
import { Pagination } from "~/components/v2/primitives/Pagination";
import { RemovableChip } from "~/components/v2/primitives/RemovableChip";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { Switch } from "~/components/v2/primitives/Switch";
import { useSignIn } from "~/contexts/SignInProvider";
import { raidTypeFromParam } from "~/domain/raid";
import {
  buildExactPartiesPath,
  EXACT_PARTY_SEARCH_PARAM,
  parseExactParties,
  partiesContainExactParties,
} from "~/domain/raid-exact-parties";
import { canClearWithRecruitedTiers } from "~/domain/raid-formation";
import {
  buildRaidPartyStudentMap,
  type PartySlotView,
  partySlotsFromRank,
  partySlotsFromServer,
} from "~/domain/raid-party";
import {
  buildRaidRankApiFilter,
  difficultyScoreRange,
  formationMatchesFilter,
  mergeFilteredStudents,
  type RaidRankFilterState,
} from "~/domain/raid-rank-filter";
import { getRaidDifficultyScoreRange, parseDifficulty } from "~/domain/raid-score";
import {
  buildPartyCountOptions,
  difficultyLabel,
  formatClearTimeMillisec,
  formatPartyCountParam,
  formatScoreRangeLabel,
  formatShare,
  PARTY_COUNT_GROUP_FROM,
  parsePartyCountParam,
  partyCountFilterKey,
  scoreToClearTime,
  seasonDifficulties,
  seasonScreenPath,
} from "~/domain/raid-season-detail";
import { trackGoogleAnalyticsEvent, trackGoogleAnalyticsEventIfAllowed } from "~/lib/google-analytics-events.client";
import { type ClearTimeDistribution, fetchClearTimeDistribution } from "~/lib/ranks/clear-time-distribution";
import { fetchRaidOverview } from "~/lib/ranks/overview";
import { fetchRangeStats, type RangeStats, type RangeStatsOftenUsedParty } from "~/lib/ranks/range-stats";
import type { ParsedRaidRankDocument } from "~/lib/ranks/ranks";
import { cn } from "~/lib/utils";
import type { RaidType } from "~/models/content.d";
import { getRaidDefenseTypeSetByQuery } from "~/models/raid";
import { getKoreanRaidScheduleByTypeAndSeason } from "~/models/raid-season.server";
import { getRaidVideoParties } from "~/models/raid-videos";
import { getRaidVideos } from "~/models/raid-videos.server";
import { getRecruitedStudentTiers } from "~/models/recruited-student";
import { getAllStudentsMap, getStudentForms } from "~/models/student";
import type { RaidPageContext } from "./raids.$raidType.$seasonIndex";
import { ChoiceStripe, FilterChoiceRow } from "./raids.$raidType.$seasonIndex._components/FilterChoiceRow";
import { RaidRankStudentPicker } from "./raids.$raidType.$seasonIndex._components/RaidRankStudentPicker";
import { RaidSeasonFrame } from "./raids.$raidType.$seasonIndex._components/RaidSeasonFrame";
import RaidUnavailableState from "./raids.$raidType.$seasonIndex._components/RaidUnavailableState";
import { assertRaidSeasonPageType } from "./raids.$raidType.$seasonIndex._components/raid-season-route-guard";
import {
  hasAppliedRaidRankFilterSettings,
  normalizeRaidRankFilterSettings,
  useRaidRankFilterSettings,
} from "./raids.$raidType.$seasonIndex._components/rank-filter-settings";
import { RANKS_PER_PAGE, useRaidRanks } from "./raids.$raidType.$seasonIndex._components/use-raid-ranks";
import { useRanksData } from "./raids.$raidType.$seasonIndex._components/use-ranks-data";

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
    allStudents: buildRaidPartyStudentMap(rawAllStudents, studentForms),
    recruitedStudentTiers: sensei ? await getRecruitedStudentTiers(env, sensei.id) : {},
    hasRecruitedStudentData: sensei !== null,
    videoPartyLists,
  };
};

const FILTER_PANEL_ID = "raid-ranks-filter";
const TOP_FORMATIONS = 20;

type ViewKey = "combos" | "ranks";

const VIEW_ITEMS: { id: ViewKey; label: string; Icon: typeof ListBulletIcon }[] = [
  { id: "combos", label: "인기 조합", Icon: RectangleGroupIcon },
  { id: "ranks", label: "개별 순위 목록", Icon: ListBulletIcon },
];

const TRACKED_FIELDS = [
  "difficulty",
  "includeStudents",
  "excludeStudents",
  "filterNotOwned",
  "allowBorrowedStudent",
] as const;

function parseScore(value: string | null): number | undefined {
  if (value === null || value === "") return undefined;
  const score = Number(value);
  return Number.isFinite(score) && score >= 0 ? score : undefined;
}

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
  const { currentRaid, defenseType, raidPath, defenseQuery, signedIn } = page;
  const { allStudents, recruitedStudentTiers, hasRecruitedStudentData, videoPartyLists } =
    useLoaderData<typeof loader>();
  const raidType = currentRaid.raidType as RaidType;
  const [searchParams, setSearchParams] = useSearchParams();
  const { showSignIn } = useSignIn();

  const exactParties = useMemo(() => parseExactParties(searchParams), [searchParams]);
  const partyCount = parsePartyCountParam(searchParams.get("partyCount"));
  const scoreGte = parseScore(searchParams.get("scoreGte"));
  const scoreLt = parseScore(searchParams.get("scoreLt"));
  const hasRange = scoreGte !== undefined || scoreLt !== undefined;
  const requestedView = searchParams.get("view");
  const view: ViewKey =
    requestedView === "combos" || requestedView === "ranks"
      ? requestedView
      : exactParties.length > 0
        ? "ranks"
        : "combos";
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
        { replace: true, preventScrollReset: true },
      );
    },
    [setSearchParams],
  );

  const { settings, setSettings, clearSettings } = useRaidRankFilterSettings({
    raidType,
    seasonIndex: season,
    defenseType,
  });

  // A link from 학생 메타 names a student to include or exclude; it joins the saved filter once and leaves the URL.
  const includeParam = searchParams.get("include");
  const excludeParam = searchParams.get("exclude");
  useEffect(() => {
    if (!includeParam && !excludeParam) return;
    setSettings((previous) => ({
      ...previous,
      includeStudents: includeParam
        ? mergeFilteredStudents(previous.includeStudents, { uid: includeParam, tiers: [] })
        : previous.includeStudents,
      excludeStudents: excludeParam
        ? mergeFilteredStudents(previous.excludeStudents, { uid: excludeParam, tiers: [] })
        : previous.excludeStudents,
    }));
    updateParams({ include: null, exclude: null });
  }, [includeParam, excludeParam, setSettings, updateParams]);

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
        return [{ uid: usage.studentUid, name: student.name, tiers: [...tiers] }];
      }),
    [seasonStats.data, allStudents],
  );
  const partyCountOptions = useMemo(
    () => buildPartyCountOptions((seasonStats.data?.partyCounts ?? []).map((bucket) => bucket.partyCount)),
    [seasonStats.data],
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
        label: "이 학생을 포함한 편성만 보기",
        Icon: INCLUDE_ACTION_ICON,
        onSelect: () =>
          setFilterState((previous) => ({
            ...previous,
            includeStudents: mergeFilteredStudents(previous.includeStudents, { uid, tiers }),
          })),
      },
      {
        key: "exclude",
        label: "이 학생을 제외한 편성만 보기",
        Icon: EXCLUDE_ACTION_ICON,
        onSelect: () =>
          setFilterState((previous) => ({
            ...previous,
            excludeStudents: mergeFilteredStudents(previous.excludeStudents, { uid, tiers }),
          })),
      },
      { key: "student", label: "학생부 보기 (평가/통계)", Icon: STUDENT_DETAIL_ACTION_ICON, to: `/students/${uid}` },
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
  const showSecondaryPartyRow =
    partyCountOptions.secondary.length > 0 &&
    ((partyCount?.gte ?? 0) >= PARTY_COUNT_GROUP_FROM || (partyCount?.eq ?? 0) >= PARTY_COUNT_GROUP_FROM);
  const primaryPartyKey = showSecondaryPartyRow ? `gte:${PARTY_COUNT_GROUP_FROM}` : selectedPartyKey;
  const setPartyCount = (key: string, options: typeof partyCountOptions.primary) => {
    const option = options.find((item) => item.key === key);
    trackGoogleAnalyticsEventIfAllowed("filter_apply", { scope: "raid_ranks", filter: "partyCount" });
    updateParams({ partyCount: formatPartyCountParam(option?.filter ?? null) });
  };

  const filterPanel = (
    <PanelSheet
      panelId={FILTER_PANEL_ID}
      title="편성 찾기"
      Icon={MagnifyingGlassIcon}
      headerAction={
        filtersApplied ? (
          <PanelAction variant="danger" onClick={resetFilters}>
            필터 해제
          </PanelAction>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-v2-block-gap">
        {exactParties.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <h3 className="text-sm font-semibold text-v2-fg-tertiary sm:text-xs">정확한 편성</h3>
            <RemovableChip
              label={`${exactParties.length.toLocaleString()}개 파티가 모두 일치`}
              ariaLabel="정확한 편성 해제"
              onRemove={() => updateParams({ [EXACT_PARTY_SEARCH_PARAM]: null })}
            />
          </div>
        ) : null}
        {difficulties.length > 1 && !hasRange ? (
          <FilterChoiceRow
            title="난이도"
            choices={[
              { value: "all", label: "전체" },
              ...difficulties.map((item) => ({
                value: item,
                label: difficultyLabel(item),
                mark: <ChoiceStripe color={difficultyColor(item)} />,
              })),
            ]}
            value={difficulty ?? "all"}
            onChange={(value) =>
              setFilterState((previous) => ({ ...previous, difficulty: value === "all" ? null : value }))
            }
          />
        ) : null}
        {partyCountOptions.primary.length > 1 ? (
          <div className="flex flex-col gap-1.5">
            <FilterChoiceRow
              title="파티 수"
              choices={partyCountOptions.primary.map((option) => ({ value: option.key, label: option.label }))}
              value={primaryPartyKey}
              onChange={(key) => setPartyCount(key, partyCountOptions.primary)}
            />
            {showSecondaryPartyRow ? (
              <FilterChoiceRow
                label="파티 수 세부"
                choices={partyCountOptions.secondary.map((option) => ({ value: option.key, label: option.label }))}
                value={selectedPartyKey}
                onChange={(key) => setPartyCount(key, partyCountOptions.secondary)}
              />
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <h3 className="text-sm font-semibold text-v2-fg-tertiary sm:text-xs">포함할 학생</h3>
          <RaidRankStudentPicker
            label="포함할 학생 검색"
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
          <h3 className="text-sm font-semibold text-v2-fg-tertiary sm:text-xs">제외할 학생</h3>
          <RaidRankStudentPicker
            label="제외할 학생 검색"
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
          <div className="flex flex-col gap-1.5 pt-0.5">
            <div className="relative">
              <Switch
                id="raid-ranks-filter-not-owned"
                size="sm"
                checked={signedIn && filterState.filterNotOwned}
                disabled={!signedIn}
                onCheckedChange={(checked) => setFilterState((previous) => ({ ...previous, filterNotOwned: checked }))}
                label="내가 모집하지 않은 학생 제외"
              />
              {!signedIn ? (
                <button
                  type="button"
                  onClick={showSignIn}
                  aria-label="로그인 후 내가 모집하지 않은 학생 제외 필터 사용"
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
                label="조력자 1명 허용"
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
      mobilePanels={[{ panelId: FILTER_PANEL_ID, title: "편성 찾기", shortTitle: "필터", Icon: MagnifyingGlassIcon }]}
    >
      <section aria-labelledby="raid-ranks-title" className="flex flex-col gap-v2-block-gap">
        <h2 id="raid-ranks-title" className="text-lg font-bold text-v2-fg">
          상위권 편성
        </h2>
        <ScreenTabs
          standalone
          ariaLabel="상위권 편성 보기"
          items={VIEW_ITEMS.map((item) => ({
            key: item.id,
            text: item.label,
            Icon: item.Icon,
            active: view === item.id,
            onClick: () => updateParams({ view: item.id }),
          }))}
        />
        {hasRange ? (
          <div className="flex flex-wrap gap-1.5">
            <RemovableChip
              label={`선택 구간 · ${formatScoreRangeLabel(scoreGte, scoreLt)}`}
              ariaLabel="선택 구간 해제"
              onRemove={() => updateParams({ scoreGte: null, scoreLt: null })}
            />
          </div>
        ) : null}
        {view === "combos" ? (
          <FormationList
            raidType={raidType}
            season={season}
            defenseType={defenseType}
            difficulties={difficulties}
            difficulty={difficulty}
            range={hasRange ? { scoreGte, scoreLt } : null}
            ready={overview.data !== null}
            matches={(parties) =>
              formationMatchesFilter({ parties, filterState: appliedFilterState, signedIn, partyCount })
            }
            toSlots={(party) => partySlotsFromServer(party, allStudents, recruitedTiers)}
            forDisplay={forDisplay}
            tierBadgeFor={tierBadgeFor}
            getStudentActions={getStudentActions}
            clearTimeOf={clearTimeOf}
            ranksPathOf={(parties) =>
              buildExactPartiesPath(
                seasonScreenPath(`${raidPath}/ranks`, defenseQuery, { view: "ranks", scoreGte, scoreLt }),
                parties,
              )
            }
            hasMatchingVideo={(parties) =>
              videoPartyLists.some((videoParties) => partiesContainExactParties(videoParties, parties))
            }
            videosPathOf={(parties) =>
              buildExactPartiesPath(seasonScreenPath(`${raidPath}/videos`, defenseQuery), parties)
            }
            onShowRanks={() => updateParams({ view: "ranks" })}
          />
        ) : (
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
        )}
      </section>
    </RaidSeasonFrame>
  );
}

// ── 인기 조합 ─────────────────────────────────────────────────────────────────────────────────────────────────────────

type ServerParty = RangeStatsOftenUsedParty["parties"][number];

function FormationList({
  raidType,
  season,
  defenseType,
  difficulties,
  difficulty,
  range,
  ready,
  matches,
  toSlots,
  forDisplay,
  tierBadgeFor,
  getStudentActions,
  clearTimeOf,
  ranksPathOf,
  hasMatchingVideo,
  videosPathOf,
  onShowRanks,
}: {
  raidType: RaidType;
  season: number;
  defenseType: RaidPageContext["defenseType"];
  difficulties: string[];
  difficulty: string | null;
  range: { scoreGte?: number; scoreLt?: number } | null;
  ready: boolean;
  matches: (parties: PartySlotView[][]) => boolean;
  toSlots: (party: ServerParty) => PartySlotView[];
  forDisplay: (parties: PartySlotView[][]) => PartySlotView[][];
  tierBadgeFor: (parties: PartySlotView[][]) => React.ReactNode;
  getStudentActions: (slot: PartySlotView) => RaidPartyStudentAction[];
  clearTimeOf: (score: number) => string;
  ranksPathOf: (parties: string[][]) => string;
  hasMatchingVideo: (parties: string[][]) => boolean;
  videosPathOf: (parties: string[][]) => string;
  onShowRanks: () => void;
}) {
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
    return <StatusNotice tone="danger">{`인기 조합을 불러오지 못했어요: ${stats.message}`}</StatusNotice>;
  }
  if (!stats.data) {
    return <ListSkeleton />;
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
        <p>{`조건에 맞는 인기 조합이 없어요. 인기 조합은 상위 ${TOP_FORMATIONS}개까지만 볼 수 있어요.`}</p>
        <button type="button" onClick={onShowRanks} className={v2ButtonClassName({ variant: "secondary", size: "sm" })}>
          개별 순위 목록 보기
        </button>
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
                        {`사용 비율 ${formatShare(section.sampleSize > 0 ? formation.count / section.sampleSize : 0)}`}
                      </span>
                    </span>
                  }
                  parties={forDisplay(parties)}
                  stats={[
                    {
                      label: "최고 점수/시간",
                      value: <ScoreWithTime score={formation.maxScore} time={clearTimeOf(formation.maxScore)} />,
                    },
                    { label: "최고 순위", value: `${formation.maxRank.toLocaleString()}위` },
                  ]}
                  tierBadge={tierBadgeFor(parties)}
                  getStudentActions={getStudentActions}
                  actions={
                    <>
                      {hasMatchingVideo(uids) ? (
                        <Link
                          to={videosPathOf(uids)}
                          className={v2ButtonClassName({ variant: "secondary", size: "sm", className: "gap-1" })}
                        >
                          <PlayIcon className="size-3.5" aria-hidden="true" />
                          영상 보기
                        </Link>
                      ) : null}
                      <Link to={ranksPathOf(uids)} className={v2ButtonClassName({ variant: "secondary", size: "sm" })}>
                        이 편성 순위 보기 →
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

const FORMATIONS_SHOWN_FIRST = 5;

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
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, FORMATIONS_SHOWN_FIRST);
  return (
    <div className="flex flex-col gap-v2-list-gap">
      {title ? <h3 className="text-base font-semibold text-v2-fg">{title}</h3> : null}
      <CardGrid>{shown.map(render)}</CardGrid>
      {!expanded && items.length > FORMATIONS_SHOWN_FIRST ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className={v2ButtonClassName({ variant: "secondary", size: "sm", className: "self-center" })}
        >
          더 보기
        </button>
      ) : null}
    </div>
  );
}

// Cards one a row, and two a row once the list is 60rem wide, so every card stays wide enough (460px) to keep its
// numbers in the panel on the right of the parties.
function CardGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-v2-list-gap @min-[60rem]:grid-cols-2">{children}</div>
    </div>
  );
}

// ── 개별 순위 목록 ────────────────────────────────────────────────────────────────────────────────────────────────────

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
  const ranks = useRaidRanks({ raidType, season, defenseType, apiFilter, partyCount, page: currentPage });

  if (ranks.status === "error") {
    return <StatusNotice tone="danger">{`순위를 불러오지 못했어요: ${ranks.message}`}</StatusNotice>;
  }
  if (!ranks.data) {
    return <ListSkeleton />;
  }
  if (ranks.data.ranks.length === 0) {
    return (
      <p className="rounded-lg bg-v2-surface p-v2-block-p text-center text-sm text-v2-fg-secondary">
        조건에 맞는 순위 정보가 없어요
      </p>
    );
  }

  return (
    <div className={cn("flex flex-col gap-v2-list-gap", ranks.status === "loading" && "opacity-60")}>
      <CardGrid>
        {ranks.data.ranks.map((rank) => {
          const parties = toSlots(rank);
          const rankDifficulty = difficultyOf(rank.score);
          return (
            <RaidPartyCard
              key={`${rank.rank}-${rank.score}`}
              heading={
                <span className="flex items-center gap-2">
                  <span className="min-w-14 text-sm font-semibold text-v2-fg tabular-nums">{`${rank.rank.toLocaleString()}위`}</span>
                  {rankDifficulty ? (
                    <DifficultyName difficulty={rankDifficulty} className="text-xs font-medium text-v2-fg-secondary" />
                  ) : null}
                </span>
              }
              parties={parties}
              stats={[
                {
                  label: "점수/시간",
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
                        영상 보기
                      </a>
                    ))
                  : undefined
              }
            />
          );
        })}
      </CardGrid>
      <Pagination
        currentPage={currentPage}
        totalPages={Math.ceil(ranks.data.totalCount / RANKS_PER_PAGE)}
        getHref={pageHref}
      />
    </div>
  );
}

function ScoreWithTime({ score, time }: { score: number; time: string }) {
  return (
    <span className="flex flex-col">
      <span>{score.toLocaleString()}</span>
      <span className="text-xs font-normal text-v2-fg-secondary">{time}</span>
    </span>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-v2-list-gap" aria-busy="true">
      <Skeleton className="h-36 w-full rounded-lg" />
      <Skeleton className="h-36 w-full rounded-lg" />
      <Skeleton className="h-36 w-full rounded-lg" />
    </div>
  );
}
