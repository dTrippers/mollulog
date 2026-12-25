import { ArrowTopRightOnSquareIcon, FunnelIcon } from "@heroicons/react/24/outline";
import { useEffect, useMemo, useState } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData, useOutletContext, useSearchParams } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { FormationTierBadge } from "~/components/v2/features/raid-formations/FormationParts";
import { RaidVideosScreen } from "~/components/v2/features/raids/RaidVideosScreen";
import { PanelSheet } from "~/components/v2/layout";
import { v2ButtonClassName } from "~/components/v2/primitives/Button";
import { RemovableChip } from "~/components/v2/primitives/RemovableChip";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { raidTypeFromParam, raidTypeToParam } from "~/domain/raid";
import { EXACT_PARTY_SEARCH_PARAM, parseExactParties, partiesContainExactParties } from "~/domain/raid-exact-parties";
import { canClearWithRecruitedTiers } from "~/domain/raid-formation";
import { buildRaidPartyStudentMap, type PartySlotView } from "~/domain/raid-party";
import { getFilterableRaidDifficulties, getRaidDifficultyScoreRange, parseDifficulty } from "~/domain/raid-score";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { defineMessages } from "~/lib/messages";
import { parseSiteAddress } from "~/lib/site-language";
import { getRaidDefenseTypeSetByQuery } from "~/models/raid";
import { getKoreanRaidScheduleByTypeAndSeason } from "~/models/raid-season.server";
import { getRaidVideoParties, parseVideoSort, RAID_VIDEOS_PAGE_SIZE } from "~/models/raid-videos";
import { getRaidVideos } from "~/models/raid-videos.server";
import { getRecruitedStudentTiers } from "~/models/recruited-student";
import { getAllStudentsMap, getStudentForms } from "~/models/student";
import { loadRaidStudentNaming } from "~/views/raid-names";
import type { RaidPageContext } from "./raids.$raidType.$seasonIndex";
import { RaidSeasonFrame } from "./raids.$raidType.$seasonIndex._components/RaidSeasonFrame";
import RaidVideosPanel from "./raids.$raidType.$seasonIndex._components/RaidVideosPanel";
import { assertRaidSeasonPageType } from "./raids.$raidType.$seasonIndex._components/raid-season-route-guard";
import { useRaidVideosFeed } from "./raids.$raidType.$seasonIndex._components/useRaidVideosFeed";

const FILTER_PANEL_ID = "raid-videos-filter";
// The guide links beside the title, as buttons like every other cross-screen action on the season pages.
const headerLinkClassName = v2ButtonClassName({ variant: "secondary", size: "sm" });

const messages = defineMessages({
  ko: {
    filterAndSort: "필터 및 정렬",
    filter: "필터",
    title: "수집 영상",
    guides: "공략/택틱 영상 →",
    youtube: "YouTube 검색",
    classifiedNote: "편성 정보는 자동 분류되어 정확하지 않을 수 있어요.",
    exactMatch: (count: number) => `${count.toLocaleString()}개 파티가 모두 일치하는 영상`,
    clearExact: "정확한 편성 해제",
    noExactVideos: "이 편성의 공략 영상이 없어요",
    noTeamVideos: "편성 정보가 있는 공략 영상이 없어요",
  },
  en: {
    filterAndSort: "Filters and Sort",
    filter: "Filters",
    title: "Collected Videos",
    guides: "Strategies & Videos →",
    youtube: "Search YouTube",
    classifiedNote: "Team details are detected automatically and may be inaccurate.",
    exactMatch: (count: number) => (count === 1 ? "Videos matching this team" : `Videos matching all ${count} teams`),
    clearExact: "Clear exact teams",
    noExactVideos: "There are no raid videos for this comp.",
    noTeamVideos: "There are no raid videos with team details.",
  },
});

function createErrorResponse(message: string, status: number) {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const loader = async ({ params, request, context }: LoaderFunctionArgs) => {
  assertRaidSeasonPageType(params.raidType);
  const { env, ctx } = context.cloudflare;
  const { raidType, seasonIndex } = params;
  if (!raidType || !seasonIndex) {
    throw createErrorResponse("총력전·대결전 정보를 찾을 수 없어요", 404);
  }

  const parsedSeasonIndex = Number.parseInt(seasonIndex, 10);
  if (Number.isNaN(parsedSeasonIndex)) {
    throw createErrorResponse("총력전·대결전 정보를 찾을 수 없어요", 404);
  }

  const currentRaid = await getKoreanRaidScheduleByTypeAndSeason(env, raidTypeFromParam(raidType), parsedSeasonIndex);
  if (!currentRaid) {
    throw createErrorResponse("총력전·대결전 정보를 찾을 수 없어요", 404);
  }

  const url = new URL(request.url);
  const sort = parseVideoSort(url.searchParams.get("sort"));
  const defenseTypeSet = getRaidDefenseTypeSetByQuery(
    currentRaid.defenseTypeSets,
    url.searchParams.get("defenseTypeSet"),
    url.searchParams.get("defenseType"),
  );
  const requestedDifficulty = parseDifficulty(url.searchParams.get("difficulty"));
  const filterableDifficulties = getFilterableRaidDifficulties(defenseTypeSet?.difficulty);
  const difficulty =
    requestedDifficulty && filterableDifficulties.includes(requestedDifficulty) ? requestedDifficulty : null;
  const scoreRange = getRaidDifficultyScoreRange(difficulty);
  // A season without defense type sets (a JP season created from a notice, before the client import gives its battles)
  // renders the parent's unavailable state instead of this tab, so its videos and English names are not fetched.
  const hasBattles = currentRaid.defenseTypeSets.length > 0;
  const language = parseSiteAddress(url.pathname).language;
  const [rawAllStudents, studentForms, nameStudents, sensei] = await Promise.all([
    getAllStudentsMap(env, true),
    getStudentForms(env),
    hasBattles ? loadRaidStudentNaming(env, language) : null,
    getActiveSensei(env, request),
  ]);
  const recruitedStudentTiers = sensei ? await getRecruitedStudentTiers(env, sensei.id) : {};
  const students = buildRaidPartyStudentMap(rawAllStudents, studentForms);
  if (!nameStudents) {
    return {
      initialData: null,
      // The names of the data are Korean, so an English page carries none.
      allStudents: language === "ko" ? students : {},
      recruitedStudentTiers,
      hasRecruitedStudentData: sensei !== null,
    };
  }
  const allStudents = nameStudents(students);

  try {
    const initialData = await getRaidVideos(
      env,
      {
        raidType: currentRaid.raidType,
        boss: currentRaid.raidBoss.uid,
        defenseType: defenseTypeSet?.primaryDefenseType,
        scoreGte: scoreRange?.gte,
        scoreLt: scoreRange?.lt,
        limit: RAID_VIDEOS_PAGE_SIZE,
        offset: 0,
        sort,
      },
      { ctx },
    );
    return {
      initialData,
      allStudents,
      recruitedStudentTiers,
      hasRecruitedStudentData: sensei !== null,
    };
  } catch {
    throw createErrorResponse("공략 영상을 불러오는 중 오류가 발생했어요", 500);
  }
};

export default function RaidVideos() {
  const {
    currentRaid,
    defenseType,
    defenseTypeSet,
    raidPath,
    defenseQuery,
    linkState,
    timelinesUrl,
    youtubeSearchUrl,
  } = useOutletContext<RaidPageContext>();
  const { initialData, allStudents, recruitedStudentTiers, hasRecruitedStudentData } = useLoaderData<typeof loader>();
  const text = messages[useSiteLanguage()];
  const [searchParams, setSearchParams] = useSearchParams();
  const { allVideos, hasMore, isLoading, loadingRef, difficulty, setDifficulty, sort, setSort } = useRaidVideosFeed({
    initialData,
    raidType: raidTypeToParam(currentRaid.raidType),
    seasonIndex: currentRaid.seasonIndex,
    defenseType,
    linkState,
  });
  const [onlyWithParty, setOnlyWithParty] = useState(true);
  const [showUnrecruitedStudents, setShowUnrecruitedStudents] = useState(true);
  const exactParties = useMemo(() => parseExactParties(searchParams), [searchParams]);
  const filterableDifficulties = useMemo(
    () => getFilterableRaidDifficulties(defenseTypeSet.difficulty),
    [defenseTypeSet.difficulty],
  );
  const ranksPath = defenseQuery ? `${raidPath}/ranks?${defenseQuery}` : `${raidPath}/ranks`;

  useEffect(() => {
    if (difficulty && !filterableDifficulties.includes(difficulty)) {
      setDifficulty(null);
    }
  }, [difficulty, filterableDifficulties, setDifficulty]);
  const visibleVideos = useMemo(
    () =>
      allVideos.filter((video) => {
        const parties = getRaidVideoParties(video);
        if (onlyWithParty && parties.length === 0) return false;
        if (exactParties.length === 0) return true;
        return partiesContainExactParties(
          parties.map((party) => party.slots.map((slot) => slot.studentUid)),
          exactParties,
        );
      }),
    [allVideos, onlyWithParty, exactParties],
  );

  const studentForms = useMemo(() => {
    const forms: Record<string, { primaryUid: string }> = {};
    for (const [uid, student] of Object.entries(allStudents)) {
      if (student.primaryUid) forms[uid] = { primaryUid: student.primaryUid };
    }
    return forms;
  }, [allStudents]);
  const tierBadgeFor = (parties: PartySlotView[][]) => {
    const slots = parties.flat().flatMap((slot) => (slot.uid ? [{ uid: slot.uid, tier: slot.tier }] : []));
    return canClearWithRecruitedTiers(slots, recruitedStudentTiers, studentForms) ? <FormationTierBadge /> : null;
  };

  const filterPanel = (
    <PanelSheet panelId={FILTER_PANEL_ID} title={text.filterAndSort} Icon={FunnelIcon}>
      <RaidVideosPanel
        difficulty={difficulty}
        filterableDifficulties={filterableDifficulties}
        onDifficultyChange={setDifficulty}
        sort={sort}
        onSortChange={setSort}
        onlyWithParty={onlyWithParty}
        onOnlyWithPartyChange={(value) => {
          if (value !== onlyWithParty) {
            setOnlyWithParty(value);
            trackGoogleAnalyticsEvent("filter_apply", { scope: "raid_videos", filter: "onlyWithParty" });
          }
        }}
        showUnrecruitedStudents={showUnrecruitedStudents}
        onShowUnrecruitedStudentsChange={setShowUnrecruitedStudents}
        canShowUnrecruitedStudents={hasRecruitedStudentData}
      />
    </PanelSheet>
  );

  return (
    <RaidSeasonFrame
      filterPanel={filterPanel}
      mobilePanels={[
        { panelId: FILTER_PANEL_ID, title: text.filterAndSort, shortTitle: text.filter, Icon: FunnelIcon },
      ]}
    >
      <section aria-labelledby="raid-videos-title" className="flex flex-col gap-v2-block-gap">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 id="raid-videos-title" className="text-lg font-bold text-v2-fg">
              {text.title}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <Link to={timelinesUrl} className={headerLinkClassName}>
                {text.guides}
              </Link>
              {youtubeSearchUrl ? (
                <a href={youtubeSearchUrl} target="_blank" rel="noopener noreferrer" className={headerLinkClassName}>
                  {text.youtube}
                  <ArrowTopRightOnSquareIcon className="size-3.5" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </div>
          <p className="text-sm text-v2-fg-secondary">{text.classifiedNote}</p>
        </div>
        {exactParties.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            <RemovableChip
              label={text.exactMatch(exactParties.length)}
              ariaLabel={text.clearExact}
              onRemove={() =>
                setSearchParams(
                  (previous) => {
                    const next = new URLSearchParams(previous);
                    next.delete(EXACT_PARTY_SEARCH_PARAM);
                    return next;
                  },
                  { replace: true, preventScrollReset: true, state: linkState },
                )
              }
            />
          </div>
        ) : null}
        <RaidVideosScreen
          videos={visibleVideos}
          hasMore={hasMore}
          isLoading={isLoading}
          loadingRef={loadingRef}
          allStudents={allStudents}
          recruitedStudentTiers={hasRecruitedStudentData && showUnrecruitedStudents ? recruitedStudentTiers : null}
          ranksPath={ranksPath}
          raidType={currentRaid.raidType}
          tierBadgeFor={hasRecruitedStudentData ? tierBadgeFor : undefined}
          emptyText={exactParties.length > 0 ? text.noExactVideos : onlyWithParty ? text.noTeamVideos : undefined}
        />
      </section>
    </RaidSeasonFrame>
  );
}
