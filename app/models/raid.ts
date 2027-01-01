import { normalizeBossUid } from "~/domain/raid-score";
import { graphql } from "~/graphql";
import type { Defense, Difficulty as GraphqlDifficulty } from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, cacheQuery, fetchSourceCached } from "~/lib/cache";
import { compareInstantAsc, isInstantAfter, nowUtcIso, toUtcIso, type UtcIsoString } from "~/lib/date-time";
import { GAME_TEXT_LANGUAGES, type GameText, toGameText } from "~/lib/game-text";
import type { TranslatedLanguage } from "~/lib/site-language";

const ALL_RAID_SCHEDULES_CACHE_KEY = cacheKey("source", "raid-schedule", 1, cacheQuery({ region: "gl" }));

type RawRaidSchedule = NonNullable<Awaited<ReturnType<typeof runRaidScheduleDetailQuery>>>;
type RawRaidJpSchedule = NonNullable<RawRaidSchedule["jpSchedule"]>;
type NormalizedRaidJpSchedule = Omit<RawRaidJpSchedule, "startAt"> & {
  startAt: UtcIsoString | null;
};

export type RaidDefenseTypeSet = {
  difficulty: GraphqlDifficulty | null;
  defenseTypes: Defense[];
  primaryDefenseType: Defense;
  secondaryDefenseTypes: Defense[];
};

export type RaidDefenseType = {
  defenseType: Defense;
  difficulty: GraphqlDifficulty | null;
  primary: boolean;
  setIndex: number;
};

export function getRaidDefenseTypeSetKey(defenseTypeSet: {
  difficulty: string | null;
  defenseTypes: readonly Defense[];
}) {
  return `${defenseTypeSet.difficulty ?? "none"}:${defenseTypeSet.defenseTypes.join(",")}`;
}

export function getRaidDefenseTypeSetByQuery(
  defenseTypeSets: RaidDefenseTypeSet[],
  requestedDefenseTypeSet: string | null,
  requestedDefenseType: string | null,
): RaidDefenseTypeSet | null {
  if (defenseTypeSets.length === 0) {
    return null;
  }

  const requestedSet = defenseTypeSets.find(
    (defenseTypeSet) => getRaidDefenseTypeSetKey(defenseTypeSet) === requestedDefenseTypeSet,
  );
  if (requestedSet) {
    return requestedSet;
  }

  const requestedPrimaryDefense = defenseTypeSets.find(
    ({ primaryDefenseType }) => primaryDefenseType === requestedDefenseType,
  );
  return requestedPrimaryDefense ?? defenseTypeSets[0];
}

export type NormalizedRaidSchedule = Omit<RawRaidSchedule, "startAt" | "endAt" | "jpSchedule" | "defenseTypeSets"> & {
  startAt: UtcIsoString | null;
  endAt: UtcIsoString | null;
  jpSchedule: NormalizedRaidJpSchedule | null;
  defenseTypeSets: RaidDefenseTypeSet[];
  defenseTypes: RaidDefenseType[];
};

function normalizeDefenseTypeSets(
  defenseTypeSets: { difficulty: GraphqlDifficulty | null; defenseTypes: readonly Defense[] }[],
): RaidDefenseTypeSet[] {
  return defenseTypeSets.flatMap(({ difficulty, defenseTypes }) => {
    const [primaryDefenseType, ...secondaryDefenseTypes] = defenseTypes;
    if (!primaryDefenseType) {
      return [];
    }
    return [
      {
        difficulty,
        defenseTypes: [...defenseTypes],
        primaryDefenseType,
        secondaryDefenseTypes,
      },
    ];
  });
}

function flattenDefenseTypeSets(defenseTypeSets: RaidDefenseTypeSet[]): RaidDefenseType[] {
  return defenseTypeSets.flatMap(({ difficulty, defenseTypes }, setIndex) =>
    defenseTypes.map((defenseType, defenseTypeIndex) => ({
      defenseType,
      difficulty,
      primary: defenseTypeIndex === 0,
      setIndex,
    })),
  );
}

/**
 * A raid boss with the name MolluLog shows: the Korean name, else the Japanese one (a boss BAQL created from a JP notice
 * has only that until the client gives the Korean one); null with neither. `nameJa` stays BAQL's Japanese name.
 */
export function normalizeRaidBoss<B extends { name: string | null; nameJa: string | null }>(raidBoss: B): B {
  return { ...raidBoss, name: raidBoss.name ?? raidBoss.nameJa };
}

function normalizeRaidSchedule<
  T extends {
    raidBoss: { name: string | null; nameJa: string | null };
    startAt: Date | string | null;
    endAt: Date | string | null;
    jpSchedule: ({ startAt: Date | string | null } & RawRaidJpSchedule) | null;
    defenseTypeSets: { difficulty: GraphqlDifficulty | null; defenseTypes: Defense[] }[];
  },
>(
  schedule: T,
): Omit<T, "startAt" | "endAt" | "jpSchedule" | "defenseTypeSets"> & {
  startAt: UtcIsoString | null;
  endAt: UtcIsoString | null;
  jpSchedule: NormalizedRaidJpSchedule | null;
  defenseTypeSets: RaidDefenseTypeSet[];
  defenseTypes: RaidDefenseType[];
} {
  const defenseTypeSets = normalizeDefenseTypeSets(schedule.defenseTypeSets);
  return {
    ...schedule,
    raidBoss: normalizeRaidBoss(schedule.raidBoss),
    startAt: schedule.startAt ? toUtcIso(schedule.startAt) : null,
    endAt: schedule.endAt ? toUtcIso(schedule.endAt) : null,
    jpSchedule: schedule.jpSchedule
      ? {
          ...schedule.jpSchedule,
          startAt: schedule.jpSchedule.startAt ? toUtcIso(schedule.jpSchedule.startAt) : null,
        }
      : null,
    defenseTypeSets,
    defenseTypes: flattenDefenseTypeSets(defenseTypeSets),
  };
}

async function runRaidScheduleDetailQuery(_env: Env, uid: string) {
  const { data, error } = await runQuery(raidScheduleDetailQuery, { uid });
  if (error) {
    throw "failed to fetch raid schedule";
  }
  return data?.raidSchedule ?? null;
}

// ============================================================
// RaidSchedule (new API)
// ============================================================

const raidScheduleDetailQuery = graphql(`
  query RaidScheduleDetail($uid: String!) {
    raidSchedule(uid: $uid) {
      uid raidType seasonIndex region terrain startAt endAt attackType
      raidBoss {
        uid
        name
        nameJa: name(lang: "ja")
      }
      defenseTypeSets { difficulty defenseTypes }
      jpSchedule { uid seasonIndex startAt }
    }
  }
`);

export function getRaidSchedule(env: Env, uid: string, forceRefresh = false) {
  return fetchSourceCached(
    env,
    cacheKey("source", "raid-schedule", 2, cacheQuery({ uid })),
    async () => {
      const schedule = await runRaidScheduleDetailQuery(env, uid);
      return schedule ? normalizeRaidSchedule(schedule) : null;
    },
    forceRefresh,
  );
}

const allRaidSchedulesQuery = graphql(`
  query AllRaidSchedules($region: String!, $endAfter: ISO8601DateTime, $raidType: String) {
    raidSchedules(region: $region, endAfter: $endAfter, raidType: $raidType) {
      nodes {
        uid raidType seasonIndex region terrain startAt endAt attackType
        raidBoss {
          uid
          name
          nameJa: name(lang: "ja")
        }
        defenseTypeSets { difficulty defenseTypes }
        jpSchedule { uid seasonIndex startAt }
      }
    }
  }
`);

// BAQL names the Korean server's schedules "gl". A "jp" schedule carries no jpSchedule of its own.
export type RaidScheduleRegion = "gl" | "jp";

function allRaidSchedulesCacheKey(raidType: string | null, region: RaidScheduleRegion) {
  if (!raidType && region === "gl") {
    return ALL_RAID_SCHEDULES_CACHE_KEY;
  }

  return cacheKey("source", "raid-schedule", 1, cacheQuery(raidType ? { region, raidType } : { region }));
}

export function getAllRaidSchedules(
  env: Env,
  forceRefresh = false,
  { raidType = null, region = "gl" }: { raidType?: string | null; region?: RaidScheduleRegion } = {},
) {
  return fetchSourceCached(
    env,
    allRaidSchedulesCacheKey(raidType, region),
    async () => {
      const { data, error } = await runQuery(allRaidSchedulesQuery, { region, endAfter: null, raidType });
      if (error || !data) {
        throw error ?? "failed to fetch raid schedules";
      }
      return data.raidSchedules.nodes.map(normalizeRaidSchedule);
    },
    forceRefresh,
  );
}

const translatedRaidBossNamesQuery = graphql(`
  query TranslatedRaidBossNames($languages: [Language!]!) {
    raidBosses {
      nodes {
        uid
        localizedName(languages: $languages) { language value }
        japaneseName: localizedName(languages: [ja]) { language value }
      }
    }
  }
`);

/**
 * The boss names of a translated site, keyed by boss uid: BAQL's official name, else the Japanese one, and null
 * with neither. Search also finds a boss by `japaneseName`. Every boss BAQL has, also under the uid the site normalizes it to.
 */
export async function getTranslatedRaidBossNames(
  env: Env, language: TranslatedLanguage,
  forceRefresh = false,
): Promise<{ uid: string; name: GameText | null; japaneseName: string | null }[]> {
  const fetchNames = async () => {
    const { data, error } = await runQuery(translatedRaidBossNamesQuery, { languages: GAME_TEXT_LANGUAGES[language] });
    if (error || !data) {
      throw error ?? "failed to fetch raid boss names";
    }
    return data.raidBosses.nodes.map(({ uid, localizedName, japaneseName }) => ({
      uid,
      name: toGameText(localizedName, language),
      japaneseName: japaneseName?.value.trim() || null,
    }));
  };
  const key = cacheKey("source", "raid-boss-name", 2, `all:${language}`);
  const bosses = await fetchSourceCached(env, key, fetchNames, forceRefresh, { rejectOnForcedRefresh: true });
  // Some schedules name a boss by another uid than this list does, so its name is found under both.
  const uids = new Set(bosses.map(({ uid }) => uid));
  const aliases = bosses.flatMap((boss) => {
    const siteUid = normalizeBossUid(boss.uid);
    return siteUid && !uids.has(siteUid) ? [{ ...boss, uid: siteUid }] : [];
  });
  return [...bosses, ...aliases];
}

export type RaidSchedule = NonNullable<Awaited<ReturnType<typeof getRaidSchedule>>>;
export type RaidScheduleListItem = Awaited<ReturnType<typeof getAllRaidSchedules>>[number];

export async function getUpcomingRaidSchedules(env: Env, forceRefresh = false) {
  const now = nowUtcIso();
  const schedules = await getAllRaidSchedules(env, forceRefresh);
  return schedules
    .filter((schedule) => schedule.endAt && isInstantAfter(schedule.endAt, now))
    .sort((a, b) => compareInstantAsc(a.startAt ?? now, b.startAt ?? now));
}

export async function findRaidScheduleSummaryByTypeAndSeason(
  env: Env,
  raidType: string,
  seasonIndex: number | string,
  forceRefresh = false,
) {
  const parsedSeasonIndex = typeof seasonIndex === "number" ? seasonIndex : Number.parseInt(String(seasonIndex), 10);
  if (Number.isNaN(parsedSeasonIndex)) {
    return null;
  }

  const schedules = await getAllRaidSchedules(env, forceRefresh);
  return (
    schedules.find((schedule) => schedule.raidType === raidType && schedule.seasonIndex === parsedSeasonIndex) ?? null
  );
}

export async function getRaidScheduleByTypeAndSeason(
  env: Env,
  raidType: string,
  seasonIndex: number | string,
  forceRefresh = false,
) {
  const summary = await findRaidScheduleSummaryByTypeAndSeason(env, raidType, seasonIndex, forceRefresh);
  if (!summary) {
    return null;
  }

  return getRaidSchedule(env, summary.uid, forceRefresh);
}

export async function findRaidScheduleSummaryByTypeAndJpSeason(
  env: Env,
  raidType: string,
  jpSeasonIndex: number,
  forceRefresh = false,
) {
  const schedules = await getAllRaidSchedules(env, forceRefresh);
  return (
    schedules.find(
      (schedule) => schedule.raidType === raidType && schedule.jpSchedule?.seasonIndex === jpSeasonIndex,
    ) ?? null
  );
}

export async function warmRaidCache(env: Env, forceRefresh = true) {
  const now = nowUtcIso();
  const [schedules] = await Promise.all([
    getAllRaidSchedules(env, forceRefresh),
    // Raid records of the Japanese server list its own seasons.
    getAllRaidSchedules(env, forceRefresh, { region: "jp" }),
  ]);

  await Promise.all(
    schedules
      .filter((schedule) => schedule.endAt && isInstantAfter(schedule.endAt, now))
      .map((schedule) => getRaidSchedule(env, schedule.uid, forceRefresh)),
  );

  return schedules;
}
