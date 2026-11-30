import {
  findKoreanRaidSeason,
  findKoreanRaidSeasonOfJpSchedule,
  findNumberedForecastRaidSeason as findPackageNumberedForecastRaidSeason,
  findRaidRowSeasonPage,
  hasRaidRowNotEnded,
  isLinkedRaidRow,
  listKoreanRaidSchedules,
  listNumberedKoreanRaidSchedules,
  type ForecastRaidSeason as PackageForecastRaidSeason,
  type KoreanRaidSeasons as PackageKoreanRaidSeasons,
  type NumberedForecastRaidSeason as PackageNumberedForecastRaidSeason,
  type RaidRowResolution as PackageRaidRowResolution,
  type RaidRowKey,
  type RaidRowSeason,
  toForecastRaidSchedule,
  toKoreanGlRaidSchedule,
  toKoreanGlRaidSchedules,
  toKoreanRaidSeasons,
  toRaidRowListSchedule as toPackageRaidRowListSchedule,
} from "@dtrippers/mollulog-sdk";
import type { UtcIsoString } from "~/lib/date-time";
import { getAllRaidSchedules, getRaidSchedule, type RaidSchedule, type RaidScheduleListItem, warmRaidCache } from "~/models/raid";
import { getAllRaidRows, type TimelineContent, type TimelineRaidRow } from "~/models/timeline-content.server";

// Korean-server raid seasons: BAQL's `gl` schedules, plus the forecast seasons of MolluLog raid rows whose JP season has
// no `gl` schedule at BAQL. The rule and the season assembly are in `@dtrippers/mollulog-sdk`; this module reads the
// raid rows and BAQL's lists (with their caches) for them, and BAQL's schedule details for the screens.
//
// A `gl` season whose JP season BAQL has shows the JP schedule's attributes (boss, terrain, attack and defense types)
// with the `gl` schedule's uid, season number and dates (decision record 1.1.5, `toKoreanGlRaidSchedule`), in the lists
// and in the details alike. A `gl` season without a JP season shows as BAQL lists it.
//
// A raid row names its JP season by its `content_uid`, the uid of BAQL's JP schedule (decision record 1.1.26): its
// `gl` season is the one whose `jpSchedule.uid` is that value. Its `raid_type` and `jp_raid_season_index` are not read.
// A raid row without a `content_uid` names no season and shows none.

/** How every reader here names a raid row's JP season (`RaidRowKey` of `@dtrippers/mollulog-sdk`). */
const RAID_ROW_KEY: RaidRowKey = "contentUid";

/**
 * `seasons` passes the Korean-server seasons a request already read, so that one request reads the raid rows and BAQL's
 * lists once.
 */
type RaidSeasonReadOptions = { forceRefresh?: boolean; ctx?: ExecutionContext; seasons?: KoreanRaidSeasons };

/** A Korean-server season in the shape of a `gl` list item. A forecast season may have no season number yet. */
export type KoreanRaidScheduleListItem = Omit<RaidScheduleListItem, "seasonIndex"> & { seasonIndex: number | null };

/** A Korean-server season in the shape of a `gl` schedule detail. A forecast season may have no season number yet. */
export type KoreanRaidSchedule = Omit<RaidSchedule, "seasonIndex"> & { seasonIndex: number | null };

/**
 * A timeline row; a raid row read with its raid columns carries them in `raidSeason`, of which only
 * `gl_raid_season_index` is read.
 */
export type RaidRowLike = TimelineContent & { raidSeason?: RaidRowSeason };

type RowDates = { startAt: UtcIsoString; endAt: UtcIsoString | null };

/** A raid row that has not ended whose JP season has no `gl` schedule at BAQL, shown from the JP schedule. */
export type ForecastRaidSeason = PackageForecastRaidSeason<RaidScheduleListItem>;

type NumberedForecastRaidSeason = PackageNumberedForecastRaidSeason<RaidScheduleListItem>;

export type RaidRowResolution = PackageRaidRowResolution<RaidScheduleListItem, RaidScheduleListItem>;

/** BAQL's `gl` schedules and the forecast seasons of the raid rows that have not ended, read once. */
export type KoreanRaidSeasons = PackageKoreanRaidSeasons<RaidScheduleListItem, RaidScheduleListItem>;

/** BAQL's `gl` list with the JP attributes of each season that has a JP season, and BAQL's JP list. */
async function loadRaidScheduleLists(
  env: Env,
  forceRefresh: boolean,
): Promise<[glSchedules: RaidScheduleListItem[], jpSchedules: RaidScheduleListItem[]]> {
  const [glSchedules, jpSchedules] = await Promise.all([
    getAllRaidSchedules(env, forceRefresh),
    getAllRaidSchedules(env, forceRefresh, { region: "jp" }),
  ]);
  return [toKoreanGlRaidSchedules(glSchedules, jpSchedules), jpSchedules];
}

/** BAQL's `gl` list as the Korean server shows it: with the JP attributes of each season that has a JP season. */
export async function getKoreanGlRaidSchedules(env: Env, forceRefresh = false): Promise<RaidScheduleListItem[]> {
  return (await loadRaidScheduleLists(env, forceRefresh))[0];
}

/**
 * The raid rows that have not ended, which make the forecast seasons (`toKoreanRaidSeasons`). They are selected by
 * their stored end: a forecast season's dates are its row's, so this is the selection the reading rule gives.
 */
async function readFutureRaidRows(env: Env, ctx: ExecutionContext | undefined): Promise<TimelineRaidRow[]> {
  const now = new Date();
  return (await getAllRaidRows(env, { ctx })).filter((row) => hasRaidRowNotEnded(row, now));
}

/**
 * Reads the Korean-server seasons: the raid rows that have not ended (or `rows`, when the caller read them), and BAQL's
 * `gl` and JP lists.
 */
export async function loadKoreanRaidSeasons(
  env: Env,
  {
    forceRefresh = false,
    ctx,
    rows,
  }: Omit<RaidSeasonReadOptions, "seasons"> & { rows?: readonly TimelineRaidRow[] } = {},
): Promise<KoreanRaidSeasons> {
  const [futureRows, [glSchedules, jpSchedules]] = await Promise.all([
    rows ?? readFutureRaidRows(env, ctx),
    loadRaidScheduleLists(env, forceRefresh),
  ]);
  return toKoreanRaidSeasons(glSchedules, jpSchedules, futureRows, { key: RAID_ROW_KEY });
}

/**
 * The detail of a `gl` schedule as the Korean server shows it: with its JP schedule's attributes when it has a JP
 * season. A `gl` schedule whose JP schedule BAQL does not return fails the read, as the lists do.
 */
async function getKoreanGlRaidScheduleDetail(
  env: Env,
  uid: string,
  forceRefresh: boolean,
): Promise<RaidSchedule | null> {
  const schedule = await getRaidSchedule(env, uid, forceRefresh);
  if (schedule?.region !== "gl" || schedule.jpSchedule === null) return schedule;
  const jpSchedule = await getRaidSchedule(env, schedule.jpSchedule.uid, forceRefresh);
  if (!jpSchedule) {
    throw new Error(`BAQL returns no JP raid schedule ${schedule.jpSchedule.uid} for the gl raid schedule ${uid}`);
  }
  return toKoreanGlRaidSchedule(schedule, jpSchedule);
}

function seasonsOf(env: Env, options: RaidSeasonReadOptions): Promise<KoreanRaidSeasons> {
  return options.seasons ? Promise.resolve(options.seasons) : loadKoreanRaidSeasons(env, options);
}

/**
 * Resolves each of `futureRows`, the raid rows that have not ended, by the rule. BAQL's lists are read only when a row
 * names a JP schedule.
 */
export async function loadRaidRowResolver(
  env: Env,
  futureRows: readonly RaidRowLike[],
  { forceRefresh = false }: Omit<RaidSeasonReadOptions, "seasons"> = {},
): Promise<{
  resolve: (row: RaidRowLike) => RaidRowResolution;
  glSchedules: RaidScheduleListItem[] | null;
}> {
  if (!futureRows.some((row) => isLinkedRaidRow(row, RAID_ROW_KEY))) {
    return { resolve: () => ({ kind: "unlinked" }), glSchedules: null };
  }
  const [glSchedules, jpSchedules] = await loadRaidScheduleLists(env, forceRefresh);
  const { resolve } = toKoreanRaidSeasons(glSchedules, jpSchedules, futureRows, { key: RAID_ROW_KEY });
  return { resolve, glSchedules };
}

/**
 * The schedule detail a raid row shows: a `gl` schedule with its JP schedule's attributes, or a forecast season, the JP
 * schedule's detail with the row's dates and the season number it owns. A row that names no JP schedule shows none.
 */
export async function getRaidRowScheduleDetail(
  env: Env,
  row: RaidRowLike,
  resolution: RaidRowResolution,
  forceRefresh = false,
): Promise<KoreanRaidSchedule | null> {
  switch (resolution.kind) {
    case "unlinked":
      return null;
    case "gl":
      return getKoreanGlRaidScheduleDetail(env, resolution.schedule.uid, forceRefresh);
    case "jp": {
      const detail = await getRaidSchedule(env, resolution.schedule.uid, forceRefresh);
      return detail ? toForecastRaidSchedule(detail, row, resolution.seasonIndex) : null;
    }
    case "unresolved":
      return null;
  }
}

/** The list item a resolved row shows, or null when the rule leaves it without one. Unlinked rows are the caller's. */
export function toRaidRowListSchedule(
  row: RowDates,
  resolution: Exclude<RaidRowResolution, { kind: "unlinked" }>,
): KoreanRaidScheduleListItem | null {
  return toPackageRaidRowListSchedule(row, resolution);
}

/** Every Korean-server season: BAQL's `gl` schedules, then the forecast seasons, with or without a number. */
export async function getKoreanRaidSchedules(
  env: Env,
  options: RaidSeasonReadOptions = {},
): Promise<KoreanRaidScheduleListItem[]> {
  return listKoreanRaidSchedules(await seasonsOf(env, options));
}

/** The Korean-server seasons that have a season page: BAQL's `gl` schedules, then the numbered forecast seasons. */
export async function getNumberedKoreanRaidSchedules(
  env: Env,
  options: RaidSeasonReadOptions = {},
): Promise<RaidScheduleListItem[]> {
  return listNumberedKoreanRaidSchedules(await seasonsOf(env, options));
}

/**
 * The forecast season that owns that raid type and Korean-server season number, or null. Its number is never a `gl`
 * season's, so a season BAQL lists has none.
 */
export async function findNumberedForecastRaidSeason(
  env: Env,
  raidType: string,
  seasonIndex: number,
  options: RaidSeasonReadOptions = {},
): Promise<NumberedForecastRaidSeason | null> {
  return findPackageNumberedForecastRaidSeason(await seasonsOf(env, options), raidType, seasonIndex);
}

async function toForecastDetail(
  env: Env,
  forecast: NumberedForecastRaidSeason,
  forceRefresh: boolean,
): Promise<RaidSchedule | null> {
  const detail = await getRaidSchedule(env, forecast.jpSchedule.uid, forceRefresh);
  return detail ? toForecastRaidSchedule(detail, forecast.row, forecast.seasonIndex) : null;
}

function parseSeasonIndex(seasonIndex: number | string): number | null {
  const parsed = typeof seasonIndex === "number" ? seasonIndex : Number.parseInt(String(seasonIndex), 10);
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * The season of `/raids/:raidType/:seasonIndex`: BAQL's `gl` season with that number, otherwise the forecast season of
 * a raid row that has not ended and owns that raid type and number.
 */
export async function getKoreanRaidScheduleByTypeAndSeason(
  env: Env,
  raidType: string,
  seasonIndex: number | string,
  options: RaidSeasonReadOptions = {},
): Promise<RaidSchedule | null> {
  const { forceRefresh = false } = options;
  const parsedSeasonIndex = parseSeasonIndex(seasonIndex);
  if (parsedSeasonIndex === null) return null;

  const glSchedules = options.seasons?.glSchedules ?? (await getAllRaidSchedules(env, forceRefresh));
  // BAQL's `gl` list alone decides a `gl` season, so the raid rows and the JP list are read only when it has none.
  const glMatch = findKoreanRaidSeason(
    toKoreanRaidSeasons(glSchedules, [], [], { key: RAID_ROW_KEY }),
    raidType,
    parsedSeasonIndex,
  );
  if (glMatch?.kind === "gl") return getKoreanGlRaidScheduleDetail(env, glMatch.schedule.uid, forceRefresh);

  // The `gl` list was read just above; read only the rest of the seasons. Which season a number names does not depend on
  // the attributes the `gl` list shows.
  const seasons =
    options.seasons ??
    toKoreanRaidSeasons(
      glSchedules,
      ...(await Promise.all([
        getAllRaidSchedules(env, forceRefresh, { region: "jp" }),
        readFutureRaidRows(env, options.ctx),
      ])),
      { key: RAID_ROW_KEY },
    );
  const match = findKoreanRaidSeason(seasons, raidType, parsedSeasonIndex);
  return match?.kind === "forecast" ? toForecastDetail(env, match.forecast, forceRefresh) : null;
}

/**
 * The season a raid uid from a season list names, such as the compare route's `?from=`. A forecast season is named by
 * its JP schedule's uid. For a JP schedule's uid this follows the rule: the `gl` schedule of that JP season, otherwise
 * the numbered forecast season shown from it, otherwise the JP schedule itself.
 */
export async function getKoreanRaidScheduleByUid(
  env: Env,
  uid: string,
  options: RaidSeasonReadOptions = {},
): Promise<RaidSchedule | null> {
  const { forceRefresh = false } = options;
  const schedule = await getRaidSchedule(env, uid, forceRefresh);
  if (schedule?.region !== "jp") return schedule ? getKoreanGlRaidScheduleDetail(env, uid, forceRefresh) : null;

  const match = findKoreanRaidSeasonOfJpSchedule(await seasonsOf(env, options), schedule);
  if (match?.kind === "gl") return getKoreanGlRaidScheduleDetail(env, match.schedule.uid, forceRefresh);
  if (match?.kind === "forecast") {
    return toForecastRaidSchedule(schedule, match.forecast.row, match.forecast.seasonIndex);
  }
  return schedule;
}

/**
 * The Korean-server season page each raid row among `contents` links to, by row uid. A row resolved to a forecast
 * season links only while that season owns its number; a row that names no JP schedule links nowhere.
 */
export async function getRaidRowSeasonPages(
  env: Env,
  contents: readonly TimelineContent[],
  { forceRefresh = false, ctx }: Omit<RaidSeasonReadOptions, "seasons"> = {},
): Promise<Map<string, { raidType: string; seasonIndex: number }>> {
  const pages = new Map<string, { raidType: string; seasonIndex: number }>();
  const raidContents = contents.filter((content) => content.contentType === "raid");
  if (raidContents.length === 0) return pages;

  const [rows, [glSchedules, jpSchedules]] = await Promise.all([
    getAllRaidRows(env, { ctx }),
    loadRaidScheduleLists(env, forceRefresh),
  ]);
  const now = new Date();
  const seasons = toKoreanRaidSeasons(
    glSchedules,
    jpSchedules,
    rows.filter((row) => hasRaidRowNotEnded(row, now)),
    { key: RAID_ROW_KEY },
  );
  const rowsByUid = new Map<string, RaidRowLike>(rows.map((row) => [row.uid, row]));

  for (const content of raidContents) {
    // The raid row as read with its raid columns, whose Korean-server season number a forecast season links by.
    const row = rowsByUid.get(content.uid) ?? content;
    const page = findRaidRowSeasonPage(seasons, row);
    if (page) pages.set(content.uid, page);
  }
  return pages;
}

/**
 * Warms BAQL's raid schedules as `warmRaidCache` does, and the JP schedule details that forecast seasons show.
 * Returns BAQL's `gl` schedules.
 */
export async function warmKoreanRaidCache(env: Env, forceRefresh = true, ctx?: ExecutionContext) {
  const schedules = await warmRaidCache(env, forceRefresh);
  // The lists were refreshed just above.
  const { forecasts } = await loadKoreanRaidSeasons(env, { ctx });
  await Promise.all(forecasts.map((forecast) => getRaidSchedule(env, forecast.jpSchedule.uid, forceRefresh)));
  return schedules;
}
