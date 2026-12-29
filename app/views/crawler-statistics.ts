import { isbot } from "isbot";
import { raidTypeFromParam } from "~/domain/raid";
import { findPreviousComparableRaid, getSameBossComparableRaids } from "~/domain/raid-season-detail";
import type { Defense } from "~/graphql/graphql";
import { cacheKey, cacheQuery, fetchRouteCached, ROUTE_CACHE_FRESH_TTL } from "~/lib/cache";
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

// Once the ranks API has a season, its statistics stay as they are, so a crawler's reads are kept for a day. Until then
// the answer is empty, and is asked for again soon.
const STATISTICS_FRESH_TTL = 24 * 60 * 60;
const STATISTICS_MAX_STALE_TTL = 7 * 24 * 60 * 60;

// The raid types the ranks API has. It answers any other with an error.
const RANKED_RAID_TYPES: ReadonlySet<string> = new Set<RaidType>(["total_assault", "elimination"]);

type LoadOptions = { env: Env; ctx?: ExecutionContext; request: Request };

type ReadContext = { read: string } & Record<string, string | number>;

/** What `read` returns, or null when it fails: the page then shows its loading state, as before the read. */
async function readForCrawler<T>(
  { env, ctx }: LoadOptions,
  context: ReadContext,
  read: () => Promise<T>,
): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    getLogger(env, ctx, { route: "crawler-statistics", ...context }).error(
      "Failed to load rank statistics for a crawler",
      error,
    );
    return null;
  }
}

/** `readForCrawler` of the ranks API, through the route cache. `context` names the statistics in the cache key. */
function readStatistics<T>(
  options: LoadOptions,
  context: ReadContext,
  fetchStatistics: () => Promise<T>,
  isEmpty: (statistics: T) => boolean,
): Promise<T | null> {
  return readForCrawler(options, context, () =>
    fetchRouteCached(
      options.env,
      options.ctx,
      cacheKey("route", "crawler-statistics", 1, cacheQuery(context)),
      fetchStatistics,
      false,
      {
        freshTtl: (statistics) => (isEmpty(statistics) ? ROUTE_CACHE_FRESH_TTL : STATISTICS_FRESH_TTL),
        maxStaleTtl: (statistics) => (isEmpty(statistics) ? ROUTE_CACHE_FRESH_TTL : STATISTICS_MAX_STALE_TTL),
      },
    ),
  );
}

export async function loadCrawlerStudentStatistics(
  options: LoadOptions,
  studentUid: string,
): Promise<RaidStatistics[] | null> {
  if (!isbot(options.request.headers.get("user-agent"))) return null;
  return readStatistics(
    options,
    { read: "student", studentUid },
    () => fetchRaidStatisticsByStudent(studentUid),
    (statistics) => statistics.length === 0,
  );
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

type Battle = { raidType: RaidType; season: number; defenseType: Defense };

function readSeasonStats(options: LoadOptions, battle: Battle): Promise<RangeStats | null> {
  return readStatistics(
    options,
    { read: "season", ...battle },
    () => fetchRangeStats({ ...battle, topParties: 1 }),
    (stats) => stats.sampleSize === 0,
  );
}

export async function loadCrawlerRaidStatistics(
  options: LoadOptions,
  raidTypeParam: string,
  seasonIndex: number,
): Promise<CrawlerRaidStatistics | null> {
  const { env, request } = options;
  if (!isbot(request.headers.get("user-agent"))) return null;
  const raidType = raidTypeFromParam(raidTypeParam) as RaidType;
  if (!RANKED_RAID_TYPES.has(raidType)) return null;

  // The page's own loader reads the season too, and answers for it. A failure of this read costs only the statistics.
  const page = await readForCrawler(options, { read: "raid-season", raidType: raidTypeParam, seasonIndex }, () =>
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

  const battle: Battle = { raidType, season, defenseType };
  const previousRaid = findPreviousComparableRaid(
    getSameBossComparableRaids(allRaids, currentRaid, defenseType),
    currentRaid.startAt ?? null,
    defenseType,
  );
  const previousSeason = previousRaid?.jpSchedule?.seasonIndex;
  const [overview, distribution, seasonStats, previousStats] = await Promise.all([
    readStatistics(
      options,
      { read: "overview", ...battle },
      () => fetchRaidOverview(battle),
      (overview) => Object.keys(overview.clearLevels).length === 0,
    ),
    readStatistics(
      options,
      { read: "distribution", ...battle },
      () => fetchClearTimeDistribution(battle),
      (distribution) => distribution.totalCount === 0,
    ),
    readSeasonStats(options, battle),
    previousRaid && previousSeason !== undefined
      ? readSeasonStats(options, {
          raidType: previousRaid.raidType as RaidType,
          season: previousSeason,
          defenseType,
        })
      : null,
  ]);
  return { season, defenseType, overview, distribution, seasonStats, previousStats };
}
