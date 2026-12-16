import {
  listRaidFormationVideoRows,
  listRaidVideoFormationRows,
  type RaidFormationVideo,
  type RaidFormationVideoPage,
  type RaidFormationVideosQuery,
  type RaidVideoFormationFilters,
  type RaidVideoFormationRow,
  type RaidVideoSeasonWindow,
} from "~/db/postgres/raid-video-formations";
import { raidFormationBoss, raidFormationVideoCursor } from "~/domain/raid-formation";
import { getRaidDifficultyScoreRange, parseDifficulty } from "~/domain/raid-score";
import { cacheKey, cacheQuery, fetchCached } from "~/lib/cache";
import { getAllRaidSchedules } from "~/models/raid";

export type { RaidFormationVideo, RaidFormationVideoPage, RaidVideoFormationRow };

const RAID_TYPES = new Set(["total_assault", "elimination", "unlimit"]);
// The season video pages take a season's videos from the Japanese season's start for 28 days.
const SEASON_VIDEO_WINDOW_MS = 28 * 24 * 60 * 60 * 1000;
// Videos arrive a few times a day; a formation list a few minutes old is still the list.
const FORMATION_ROWS_FRESH_TTL = 5 * 60;
const FORMATION_ROWS_MAX_STALE_TTL = 60 * 60;

export type RaidVideoFormationFilterInput = {
  boss: string | null;
  defenseType: string | null;
  terrain: string | null;
  /** A guide difficulty; videos match it by the score range the season video pages use for it. */
  difficulty: string | null;
  autoOnly: boolean;
};

type Options = { ctx?: ExecutionContext };

async function seasonWindows(env: Env): Promise<RaidVideoSeasonWindow[]> {
  const schedules = await getAllRaidSchedules(env, false, { region: "jp" });
  return schedules.flatMap((schedule) => {
    if (!RAID_TYPES.has(schedule.raidType) || !schedule.startAt || !schedule.terrain) return [];
    const from = new Date(schedule.startAt);
    return [
      {
        raidType: schedule.raidType,
        boss: schedule.raidBoss.uid,
        defenseTypes: schedule.defenseTypes.map((defenseType) => defenseType.defenseType),
        terrain: schedule.terrain,
        from: from.toISOString(),
        to: new Date(from.getTime() + SEASON_VIDEO_WINDOW_MS).toISOString(),
      },
    ];
  });
}

async function videoFilters(env: Env, input: RaidVideoFormationFilterInput): Promise<RaidVideoFormationFilters> {
  const difficulty = parseDifficulty(input.difficulty);
  return {
    boss: input.boss,
    defenseType: input.defenseType,
    terrain: input.terrain,
    // Every video's terrain is read from its season first, whether or not a terrain is filtered on, as formations are
    // grouped by it.
    seasonWindows: await seasonWindows(env),
    autoOnly: input.autoOnly,
    // A difficulty without a score range has no rule to place a video in it, so no video matches it.
    score: input.difficulty === null ? undefined : (getRaidDifficultyScoreRange(difficulty) ?? null),
  };
}

/** Every formation of the videos that pass the filters. The same for every viewer, so it is cached for a few minutes. */
export async function getRaidVideoFormationRows(
  env: Env,
  input: RaidVideoFormationFilterInput,
  { ctx }: Options = {},
): Promise<RaidVideoFormationRow[]> {
  const key = cacheKey(
    "cache",
    "raid-video-formations",
    // 4: formations are grouped by terrain too (window, else classifier, else stored terrain).
    4,
    cacheQuery({
      auto: input.autoOnly ? 1 : null,
      boss: input.boss === null ? null : raidFormationBoss(input.boss),
      defense: input.defenseType,
      difficulty: input.difficulty,
      terrain: input.terrain,
    }),
  );
  return fetchCached(
    env,
    key,
    async () => listRaidVideoFormationRows(env, await videoFilters(env, input), { ctx }),
    FORMATION_ROWS_FRESH_TTL,
    false,
    { ctx, maxStaleTtl: FORMATION_ROWS_MAX_STALE_TTL, mode: "cache", swr: true },
  );
}

async function formationsDigest(formations: RaidFormationVideosQuery["formations"]) {
  const value = JSON.stringify(
    formations.map((formation) => [formation.boss, formation.terrain, formation.defenseType, formation.key]),
  );
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * The videos of the given formations that pass the filters, keyed by `raidFormationId`. Like the formation list, they
 * are the same for every viewer, so they are cached for as long.
 */
export async function getRaidFormationVideos(
  env: Env,
  input: RaidVideoFormationFilterInput,
  query: RaidFormationVideosQuery,
  { ctx }: Options = {},
): Promise<Map<string, RaidFormationVideoPage>> {
  if (query.formations.length === 0) return new Map();
  const key = cacheKey(
    "cache",
    "raid-formation-videos",
    // 5: formations are asked for and keyed by terrain too.
    5,
    cacheQuery({
      auto: input.autoOnly ? 1 : null,
      boss: input.boss === null ? null : raidFormationBoss(input.boss),
      defense: input.defenseType,
      difficulty: input.difficulty,
      terrain: input.terrain,
      sort: query.sort,
      after: query.after ? raidFormationVideoCursor(query.after) : null,
      limit: query.limit,
      formations: await formationsDigest(query.formations),
    }),
  );
  const entries = await fetchCached(
    env,
    key,
    async () => [...(await listRaidFormationVideoRows(env, await videoFilters(env, input), query, { ctx })).entries()],
    FORMATION_ROWS_FRESH_TTL,
    false,
    { ctx, maxStaleTtl: FORMATION_ROWS_MAX_STALE_TTL, mode: "cache", swr: true },
  );
  return new Map(entries);
}
