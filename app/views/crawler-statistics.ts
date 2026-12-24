import { isbot } from "isbot";
import { raidTypeFromParam } from "~/domain/raid";
import { findPreviousComparableRaid, getSameBossComparableRaids } from "~/domain/raid-season-detail";
import type { Defense } from "~/graphql/graphql";
import { getLogger } from "~/lib/observability.server";
import { type ClearTimeDistribution, fetchClearTimeDistribution } from "~/lib/ranks/clear-time-distribution";
import { fetchRaidOverview, type RaidOverview } from "~/lib/ranks/overview";
import { fetchRangeStats, type RangeStats } from "~/lib/ranks/range-stats";
import { fetchRaidStatisticsByStudent, type RaidStatistics } from "~/lib/ranks/stats";
import type { RaidType } from "~/models/content.d";
import { getRaidDefenseTypeSetByQuery } from "~/models/raid";
import { loadRaidSeasonPage } from "./raid";

// Visitors' browsers read rank statistics themselves after the page opens. A crawler's document has no scripts to do
// that (`stripExecutableScripts`), so its page would keep the loading state forever. These reads put the same
// statistics into a crawler's document only, and a visitor's page never waits for them.

type LoadOptions = { env: Env; ctx?: ExecutionContext; request: Request };

/** The statistics `read` returns, or null when it fails: the page then shows its loading state, as before the read. */
async function readForCrawler<T>(
  { env, ctx }: LoadOptions,
  context: Record<string, string | number>,
  read: Promise<T>,
): Promise<T | null> {
  try {
    return await read;
  } catch (error) {
    getLogger(env, ctx, { route: "crawler-statistics", ...context }).error(
      "Failed to load rank statistics for a crawler",
      error,
    );
    return null;
  }
}

export async function loadCrawlerStudentStatistics(
  options: LoadOptions,
  studentUid: string,
): Promise<RaidStatistics[] | null> {
  if (!isbot(options.request.headers.get("user-agent"))) return null;
  return readForCrawler(options, { read: "student", studentUid }, fetchRaidStatisticsByStudent(studentUid));
}

export type CrawlerRaidStatistics = {
  // The season on the Japanese server and the defense type the statistics are of.
  season: number;
  defenseType: Defense;
  overview: RaidOverview | null;
  distribution: ClearTimeDistribution | null;
  seasonStats: RangeStats | null;
  previousStats: RangeStats | null;
};

export async function loadCrawlerRaidStatistics(
  options: LoadOptions,
  raidTypeParam: string,
  seasonIndex: number,
): Promise<CrawlerRaidStatistics | null> {
  const { env, request } = options;
  if (!isbot(request.headers.get("user-agent"))) return null;

  // The page's own loader reads the season too, and answers for it. A failure of this read costs only the statistics.
  const page = await readForCrawler(
    options,
    { read: "raid-season", raidType: raidTypeParam, seasonIndex },
    loadRaidSeasonPage(env, request, raidTypeParam, seasonIndex),
  );
  if (!page) return null;
  const { currentRaid, allRaids } = page;
  const season = currentRaid?.jpSchedule?.seasonIndex;
  if (!currentRaid || season === undefined) return null;
  const searchParams = new URL(request.url).searchParams;
  const defenseType = getRaidDefenseTypeSetByQuery(
    currentRaid.defenseTypeSets,
    searchParams.get("defenseTypeSet"),
    searchParams.get("defenseType"),
  )?.primaryDefenseType;
  if (!defenseType) return null;

  const raidType = raidTypeFromParam(raidTypeParam) as RaidType;
  const battle = { raidType, season, defenseType };
  const previousRaid = findPreviousComparableRaid(
    getSameBossComparableRaids(allRaids, currentRaid, defenseType),
    currentRaid.startAt ?? null,
    defenseType,
  );
  const previousSeason = previousRaid?.jpSchedule?.seasonIndex;
  const [overview, distribution, seasonStats, previousStats] = await Promise.all([
    readForCrawler(options, { read: "overview", ...battle }, fetchRaidOverview(battle)),
    readForCrawler(options, { read: "distribution", ...battle }, fetchClearTimeDistribution(battle)),
    readForCrawler(options, { read: "season", ...battle }, fetchRangeStats({ ...battle, topParties: 1 })),
    previousRaid && previousSeason !== undefined
      ? readForCrawler(
          options,
          { read: "previous-season", ...battle },
          fetchRangeStats({
            raidType: previousRaid.raidType as RaidType,
            season: previousSeason,
            defenseType,
            topParties: 1,
          }),
        )
      : null,
  ]);
  return { season, defenseType, overview, distribution, seasonStats, previousStats };
}
