import {
  compactStudentCounts,
  pickFeaturedSeason,
  RAID_PORTAL_USAGE_WINDOW_DAYS,
  type RaidPortalBattle,
  type RaidPortalRaidType,
  type RaidPortalSeason,
  raidPortalSeasonKey,
} from "~/domain/raid-portal";
import type { Defense } from "~/graphql/graphql";
import { cacheKey, cacheQuery, fetchLazySourceCached, fetchRouteCached } from "~/lib/cache";
import { mapWithConcurrencyLimit } from "~/lib/concurrency";
import { nowUtcIso } from "~/lib/date-time";
import { fetchRaidBattleUsage } from "~/lib/ranks/raid-battle-usage";
import type { GameTextLanguage } from "~/lib/game-text";
import type { SiteLanguage } from "~/lib/site-language";
import type { RaidScheduleListItem } from "~/models/raid";
import { getNumberedKoreanRaidSchedules } from "~/models/raid-season.server";
import { getRaidVideoParties, getVideoDateRange, type RaidVideoItem } from "~/models/raid-videos";
import { getRaidVideos } from "~/models/raid-videos.server";
import { getAllStudentsMap, getStudentForms } from "~/models/student";
import { buildRaidPartyStudentMap } from "~/domain/raid-party";
import { loadRaidBossNaming, loadRaidStudentNaming, type NamedRaidBoss } from "~/views/raid-names";

const SUPPORTED_RAID_TYPES = new Set<string>(["total_assault", "elimination"]);
const RECENT_VIDEO_LIMIT = 4;
const RECENT_VIDEO_FETCH_LIMIT = 100;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Ranks API requests in flight at once while a cold cache fills.
const BATTLE_FETCH_CONCURRENCY = 8;
// A Japanese season's platinum clears stop changing some days after it starts; until then they refresh hourly.
const BATTLE_SETTLED_AFTER_DAYS = 21;
const BATTLE_SETTLED_FRESH_TTL = 7 * 24 * 60 * 60;
const BATTLE_RECENT_FRESH_TTL = 60 * 60;

export type RaidPortalLoadStatus = "ready" | "partial" | "unavailable" | "error";

export type RaidPortalVideos = {
  videos: RaidVideoItem[];
  status: RaidPortalLoadStatus;
};

export type RaidPortalStudent = {
  name: string;
  nameLanguage?: GameTextLanguage;
  role: string;
  // Whether statistics keyed by this uid belong to a listed student rather than to one of its other forms.
  representative: boolean;
};

export type RaidPortalData = {
  now: string;
  // Every Korean-server 총력전 and 대결전 season with a season page, ongoing, upcoming and past.
  seasons: RaidPortalSeason[];
  featuredSeasonKey: string | null;
  featuredVideos: RaidPortalVideos;
  // The battles of the seasons of the last two years and the upcoming ones.
  battles: RaidPortalBattle[];
  battleStatus: RaidPortalLoadStatus;
  // Names and roles of the students the battles and videos name.
  students: Record<string, RaidPortalStudent>;
};

function toPortalSeason(raid: NamedRaidBoss<RaidScheduleListItem>): RaidPortalSeason | null {
  if (!SUPPORTED_RAID_TYPES.has(raid.raidType) || raid.seasonIndex == null || !raid.startAt) {
    return null;
  }
  return {
    key: raidPortalSeasonKey(raid.raidType, raid.seasonIndex),
    raidType: raid.raidType as RaidPortalRaidType,
    seasonIndex: raid.seasonIndex,
    startAt: raid.startAt,
    endAt: raid.endAt,
    terrain: raid.terrain ?? null,
    bossUid: raid.raidBoss.uid,
    bossName: raid.raidBoss.name ?? null,
    bossNameLanguage: raid.raidBoss.nameLanguage,
    defenses: raid.defenseTypeSets.flatMap(({ defenseTypes, difficulty }) =>
      defenseTypes.map((defenseType, index) => ({
        defenseType,
        difficulty: index === 0 ? (difficulty ?? null) : null,
      })),
    ),
    // A forecast season is the Japanese schedule itself under a Korean season number.
    isForecast: raid.jpSchedule !== null && raid.uid === raid.jpSchedule.uid,
  };
}

type BattleRequest = {
  seasonKey: string;
  raidType: RaidPortalRaidType;
  jpSeason: number;
  jpStartAt: string | null;
  defenseType: string;
};

function battleRequests(raids: RaidScheduleListItem[], now: string): BattleRequest[] {
  const windowStartMs = Date.parse(now) - RAID_PORTAL_USAGE_WINDOW_DAYS * MS_PER_DAY;
  return raids.flatMap((raid) => {
    const jpSeason = raid.jpSchedule?.seasonIndex;
    if (
      !SUPPORTED_RAID_TYPES.has(raid.raidType) ||
      raid.seasonIndex == null ||
      !raid.startAt ||
      jpSeason == null ||
      Date.parse(raid.startAt) < windowStartMs
    ) {
      return [];
    }
    const defenseTypes = [...new Set(raid.defenseTypeSets.map(({ primaryDefenseType }) => primaryDefenseType))];
    return defenseTypes.map((defenseType) => ({
      seasonKey: raidPortalSeasonKey(raid.raidType, raid.seasonIndex as number),
      raidType: raid.raidType as RaidPortalRaidType,
      jpSeason,
      jpStartAt: raid.jpSchedule?.startAt ?? null,
      defenseType,
    }));
  });
}

function battleFreshTtl(request: BattleRequest, now: string) {
  if (!request.jpStartAt) return BATTLE_RECENT_FRESH_TTL;
  const settled = Date.parse(now) - Date.parse(request.jpStartAt) > BATTLE_SETTLED_AFTER_DAYS * MS_PER_DAY;
  return settled ? BATTLE_SETTLED_FRESH_TTL : BATTLE_RECENT_FRESH_TTL;
}

// One battle's clears and student slots, cached on its own: a past season's numbers never change, so most of them come
// from the cache even when the page's set of seasons does change.
async function loadBattle(
  env: Env,
  request: BattleRequest,
  now: string,
  forceRefresh: boolean,
): Promise<RaidPortalBattle> {
  const usage = await fetchLazySourceCached(
    env,
    cacheKey(
      "source",
      "raid-battle-usage",
      1,
      cacheQuery({ raidType: request.raidType, season: request.jpSeason, defenseType: request.defenseType }),
    ),
    async () => {
      const raw = await fetchRaidBattleUsage({
        raidType: request.raidType,
        season: request.jpSeason,
        defenseType: request.defenseType as Defense,
      });
      const sampleSize = Object.values(raw.clearLevels).reduce((sum, count) => sum + count, 0);
      return { clearLevels: raw.clearLevels, studentCounts: compactStudentCounts(raw.studentCounts, sampleSize) };
    },
    battleFreshTtl(request, now),
    forceRefresh,
  );
  return { seasonKey: request.seasonKey, defenseType: request.defenseType, ...usage };
}

async function loadBattlesUncached(env: Env, requests: BattleRequest[], now: string, forceRefresh: boolean) {
  const results = await mapWithConcurrencyLimit(requests, BATTLE_FETCH_CONCURRENCY, async (request) => {
    try {
      return await loadBattle(env, request, now, forceRefresh);
    } catch {
      return null;
    }
  });
  const battles = results.filter((battle): battle is RaidPortalBattle => battle !== null);
  const failedCount = results.length - battles.length;
  const status: RaidPortalLoadStatus =
    requests.length === 0 ? "unavailable" : battles.length === 0 ? "error" : failedCount > 0 ? "partial" : "ready";
  return { battles, status };
}

async function loadBattles(
  env: Env,
  ctx: ExecutionContext | undefined,
  requests: BattleRequest[],
  now: string,
  forceRefresh: boolean,
): Promise<{ battles: RaidPortalBattle[]; status: RaidPortalLoadStatus }> {
  const load = () => loadBattlesUncached(env, requests, now, forceRefresh);
  try {
    // The whole set in one read for most visits. A season entering or leaving the window shows at the set's next
    // refresh, as the route cache refreshes it every few minutes.
    return await fetchRouteCached(
      env,
      ctx,
      cacheKey("route", "raid-portal-battles", 1, cacheQuery({})),
      load,
      forceRefresh,
    );
  } catch {
    // A cold set can take longer than the route cache waits; the battles' own caches carry on from where it stopped.
    return load();
  }
}

async function loadRecentPartyVideos(
  env: Env,
  ctx: ExecutionContext | undefined,
  raid: RaidScheduleListItem,
  forceRefresh: boolean,
): Promise<RaidPortalVideos> {
  try {
    return await fetchRouteCached(
      env,
      ctx,
      cacheKey("route", "raid-portal-videos", 3, cacheQuery({ uid: raid.uid })),
      async () => {
        const dateRange = await getVideoDateRange(env, raid, forceRefresh);
        if (!dateRange) {
          return { videos: [], status: "unavailable" as const };
        }

        const result = await getRaidVideos(
          env,
          {
            raidType: raid.raidType,
            boss: raid.raidBoss.uid,
            from: dateRange.from,
            to: dateRange.to,
            limit: RECENT_VIDEO_FETCH_LIMIT,
            offset: 0,
            sort: "published_at_desc",
          },
          { ctx },
        );
        return {
          videos: result.videos.filter((video) => getRaidVideoParties(video).length > 0).slice(0, RECENT_VIDEO_LIMIT),
          status: "ready" as const,
        };
      },
      forceRefresh,
    );
  } catch {
    return { videos: [], status: "error" };
  }
}

export async function getRaidPortalData(
  env: Env,
  ctx?: ExecutionContext,
  forceRefresh = false,
  language: SiteLanguage = "ko",
): Promise<RaidPortalData> {
  const now = nowUtcIso();
  const [allSchedules, allStudents, studentForms, nameBoss, nameStudents] = await Promise.all([
    // Every season here links to its season page, so a forecast season without a season number is left out.
    getNumberedKoreanRaidSchedules(env, { forceRefresh, ctx }),
    getAllStudentsMap(env, forceRefresh),
    getStudentForms(env),
    loadRaidBossNaming(env, language),
    loadRaidStudentNaming(env, language),
  ]);
  const raids = allSchedules.filter((raid) => SUPPORTED_RAID_TYPES.has(raid.raidType)).map(nameBoss);
  const seasons = raids
    .map(toPortalSeason)
    .filter((season): season is RaidPortalSeason => season !== null)
    .sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt));
  const featured = pickFeaturedSeason(seasons, now);
  const featuredRaid = featured ? raids.find((raid) => toPortalSeason(raid)?.key === featured.key) : undefined;

  const [featuredVideos, battleResult] = await Promise.all([
    featuredRaid
      ? loadRecentPartyVideos(env, ctx, featuredRaid, forceRefresh)
      : Promise.resolve<RaidPortalVideos>({ videos: [], status: "unavailable" }),
    loadBattles(env, ctx, battleRequests(raids, now), now, forceRefresh),
  ]);

  const studentUids = new Set<string>();
  for (const battle of battleResult.battles) {
    for (const studentUid of Object.keys(battle.studentCounts)) studentUids.add(studentUid);
  }
  for (const video of featuredVideos.videos) {
    for (const party of getRaidVideoParties(video)) {
      for (const slot of party.slots) if (slot.studentUid) studentUids.add(slot.studentUid);
    }
  }
  const namedStudents = nameStudents(buildRaidPartyStudentMap(allStudents, studentForms));
  const students: Record<string, RaidPortalStudent> = {};
  for (const studentUid of studentUids) {
    // Party records and statistics can name a student's other form, which the student catalog leaves out.
    const form = studentForms[studentUid];
    const student = form ?? allStudents[studentUid];
    if (student) {
      students[studentUid] = {
        name: namedStudents[studentUid].name,
        nameLanguage: namedStudents[studentUid].nameLanguage,
        role: student.role,
        // Usage of other forms stays out until statistics are aggregated by representative student (MLLG-159).
        representative: form === undefined || form.primaryUid === studentUid,
      };
    }
  }

  return {
    now,
    seasons,
    featuredSeasonKey: featured?.key ?? null,
    featuredVideos,
    battles: battleResult.battles,
    battleStatus: battleResult.status,
    students,
  };
}
