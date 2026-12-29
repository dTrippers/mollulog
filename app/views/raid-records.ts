import { NAME_UNAVAILABLE } from "~/domain/content-name";
import {
  computeRaidClearResult,
  getRaidRecordRankStatus,
  getRaidRecordShownTotalScore,
  isRaidRecordRaidType,
  isRaidSeasonOngoing,
  isRaidSeasonStarted,
  isScoreOnlyRaidRecord,
  RAID_RECORD_SERVERS,
  type RaidRecord,
  type RaidRecordDefenseType,
  type RaidRecordRaidType,
  type RaidRecordRankStatus,
  type RaidRecordScoreMode,
  type RaidRecordServer,
  type RaidRecordSnapshot,
} from "~/domain/raid-record";
import { isInstantBefore, nowUtcIso, type UtcIsoString } from "~/lib/date-time";
import { type GameTextLanguage, gameTextLang, gameTextValue } from "~/lib/game-text";
import { getLogger } from "~/lib/observability.server";
import type { SiteLanguage } from "~/lib/site-language";
import { getTranslatedRaidBossNames } from "~/models/raid";
import {
  getRaidRecordRecruitedSnapshots,
  getRaidRecordSeasons,
  listRaidRecords,
  type RaidRecordSeason,
} from "~/models/raid-record";
import { findNumberedForecastRaidSeason } from "~/models/raid-season.server";
import { getAllStudents } from "~/models/student";
import { getTranslatedStudentSearchNames } from "~/models/student-directory";

// What a list row, a table row, and the detail header show about a season.
export type RaidRecordSeasonView = {
  server: RaidRecordServer;
  raidType: RaidRecordRaidType;
  seasonIndex: number;
  counterpartSeasonIndex: number | null;
  // On the English site `name` is the English name, `nameLanguage` is set when it is in another language, and
  // `searchNames` are the Japanese and Korean names, which search also matches.
  boss: { uid: string; name: string | null; nameLanguage?: GameTextLanguage; searchNames?: string[] };
  terrain: RaidRecordSeason["terrain"];
  startAt: UtcIsoString;
  endAt: UtcIsoString | null;
  ongoing: boolean;
  displayDefenseTypes: RaidRecordDefenseType[];
  scoreDefenseTypes: RaidRecordSeason["scoreDefenseTypes"];
  rankConfirmAt: UtcIsoString | null;
};

type RecordStudentName = Pick<RaidRecordFormStudent, "name" | "nameLanguage" | "altNames">;

/**
 * Reads the student names of the page's language and returns a function that names a student. English search also
 * finds the Korean names. `unavailable` tells that the read failed.
 */
export async function loadRaidRecordStudentNaming(env: Env, language: SiteLanguage, ctx?: ExecutionContext) {
  let unavailable = false;
  const names =
    language === "ko"
      ? null
      : await getTranslatedStudentSearchNames(env, language).catch((error: unknown) => {
          unavailable = true;
          getLogger(env, ctx, { operation: "loadRaidRecordStudentNaming" }).error(
            "Failed to load English student names",
            error,
          );
          return new Map<string, { name: null; searchNames: string[] }>();
        });
  return {
    unavailable,
    name(student: { uid: string; name: string; altNames: string[] }): RecordStudentName {
      if (!names) return { name: student.name, altNames: student.altNames };
      const translation = names.get(student.uid);
      const name = translation?.name ?? null;
      const nameLanguage = gameTextLang(name);
      return {
        name: gameTextValue(name) ?? NAME_UNAVAILABLE[language],
        ...(nameLanguage ? { nameLanguage } : {}),
        altNames: [...new Set([...(translation?.searchNames ?? []), student.name, ...student.altNames])],
      };
    },
  };
}

export type RaidRecordScoreView = {
  defenseType: RaidRecordDefenseType;
  // Null for a defense type the record has no score for.
  score: number | null;
  // From the score and the season's boss; null without a score, for a boss the formula does not know, or for a score
  // no difficulty produces.
  difficulty: string | null;
  // Also null when the difficulty is known but the score does not tell the time.
  clearTimeMs: number | null;
};

export type RaidRecordRowView = {
  uid: string;
  season: RaidRecordSeasonView;
  scoreMode: RaidRecordScoreMode;
  // One entry per scoring defense type of the season, in BAQL order. A record that shows its total has no score here:
  // the scores it keeps are not shown.
  scores: RaidRecordScoreView[];
  // The total the record shows: the total entered alone, or the sum of the scores.
  totalScore: number;
  rank: number | null;
  rankStatus: RaidRecordRankStatus;
  // The confirmation time passed and the rank is still 잠정, so the owner can confirm it.
  canConfirmRank: boolean;
  updatedAt: UtcIsoString;
};

export function toRaidRecordSeasonView(season: RaidRecordSeason, now: UtcIsoString): RaidRecordSeasonView {
  return {
    server: season.server,
    raidType: season.raidType,
    seasonIndex: season.seasonIndex,
    counterpartSeasonIndex: season.counterpartSeasonIndex,
    boss: season.boss,
    terrain: season.terrain,
    startAt: season.startAt,
    endAt: season.endAt,
    ongoing: isRaidSeasonOngoing(season, now),
    displayDefenseTypes: season.displayDefenseTypes,
    scoreDefenseTypes: season.scoreDefenseTypes,
    rankConfirmAt: season.rankConfirmAt,
  };
}

export function toRaidRecordRowView(
  record: RaidRecord,
  season: RaidRecordSeason,
  now: UtcIsoString,
): RaidRecordRowView | null {
  const shown = record.scoreMode === "defense_type" ? record.scores : [];
  const scoreByDefenseType = new Map(shown.map((entry) => [entry.defenseType, entry]));
  const scores = season.scoreDefenseTypes.map(({ defenseType }): RaidRecordScoreView => {
    const entry = scoreByDefenseType.get(defenseType);
    const result = entry ? computeRaidClearResult(season, entry.score) : null;
    return {
      defenseType,
      score: entry?.score ?? null,
      difficulty: result?.difficulty ?? null,
      clearTimeMs: result?.clearTimeMs ?? null,
    };
  });
  // A score for a defense type the season no longer lists cannot be shown truthfully; the caller marks the record.
  const seasonDefenseTypes = new Set(season.scoreDefenseTypes.map(({ defenseType }) => defenseType));
  if (record.scores.some((entry) => !seasonDefenseTypes.has(entry.defenseType))) return null;
  const rankStatus = getRaidRecordRankStatus(record, season.rankConfirmAt);
  return {
    uid: record.uid,
    season: toRaidRecordSeasonView(season, now),
    scoreMode: record.scoreMode,
    scores,
    totalScore: getRaidRecordShownTotalScore(record),
    rank: record.rank,
    rankStatus,
    canConfirmRank:
      rankStatus === "provisional" && season.rankConfirmAt !== null && !isInstantBefore(now, season.rankConfirmAt),
    updatedAt: record.updatedAt,
  };
}

function seasonKey(raidType: string, seasonIndex: number) {
  return `${raidType}:${seasonIndex}`;
}

/** Puts the boss names of the page's language on season views. `unavailable` tells that the read of them failed. */
export async function loadRaidRecordBossNaming(env: Env, language: SiteLanguage, ctx?: ExecutionContext) {
  let unavailable = false;
  const bosses =
    language === "ko"
      ? null
      : await getTranslatedRaidBossNames(env, language).catch((error: unknown) => {
          unavailable = true;
          getLogger(env, ctx, { operation: "loadRaidRecordBossNaming" }).error(
            "Failed to load English raid boss names",
            error,
          );
          return null;
        });
  const names = new Map(bosses?.map((boss) => [boss.uid, boss]));
  return {
    unavailable,
    name<Season extends Pick<RaidRecordSeasonView, "boss">>(season: Season): Season {
      if (language === "ko") return season;
      const { uid, name: koreanName } = season.boss;
      const translation = names.get(uid);
      const name = translation?.name ?? null;
      const nameLanguage = gameTextLang(name);
      return {
        ...season,
        boss: {
          uid,
          name: unavailable ? NAME_UNAVAILABLE[language] : gameTextValue(name),
          ...(nameLanguage ? { nameLanguage } : {}),
          searchNames: [translation?.japaneseName, koreanName].filter((value): value is string => Boolean(value)),
        },
      };
    },
  };
}

export type RaidRecordListView = {
  server: RaidRecordServer;
  // null lists both raid types together.
  raidType: RaidRecordRaidType | null;
  counts: Record<RaidRecordRaidType | "all", number>;
  rows: RaidRecordRowView[];
  // Records whose season BAQL no longer lists as recorded. Each takes its own place in the list as a failure.
  unavailableRecords: { uid: string; seasonIndex: number }[];
  // Seasons of the server (and raid type, when one is chosen) that ended without a record.
  unrecordedPastSeasonCount: number;
  now: UtcIsoString;
  // English only: the read of the boss names failed.
  namesUnavailable: boolean;
};

export async function loadRaidRecordList(
  env: Env,
  userId: number,
  server: RaidRecordServer,
  raidType: RaidRecordRaidType | null,
  ctx?: ExecutionContext,
  language: SiteLanguage = "ko",
): Promise<RaidRecordListView> {
  const now = nowUtcIso();
  const [records, seasons, bossNaming] = await Promise.all([
    listRaidRecords(env, userId, { ctx }),
    getRaidRecordSeasons(env, server, { forecastCounterparts: true }),
    loadRaidRecordBossNaming(env, language, ctx),
  ]);
  const seasonByKey = new Map(seasons.map((season) => [seasonKey(season.raidType, season.seasonIndex), season]));
  const serverRecords = records.filter((record) => record.server === server);
  const counts: RaidRecordListView["counts"] = {
    all: serverRecords.length,
    total_assault: serverRecords.filter((record) => record.raidType === "total_assault").length,
    elimination: serverRecords.filter((record) => record.raidType === "elimination").length,
  };
  const rows: RaidRecordRowView[] = [];
  const unavailableRecords: RaidRecordListView["unavailableRecords"] = [];
  for (const record of serverRecords) {
    if (raidType !== null && record.raidType !== raidType) continue;
    const season = seasonByKey.get(seasonKey(record.raidType, record.seasonIndex));
    const row = season ? toRaidRecordRowView(record, season, now) : null;
    if (!row) {
      unavailableRecords.push({ uid: record.uid, seasonIndex: record.seasonIndex });
      continue;
    }
    rows.push({ ...row, season: bossNaming.name(row.season) });
  }
  // 총력전 and 대결전 number their seasons separately, so the start time orders them together.
  rows.sort(
    (left, right) =>
      right.season.startAt.localeCompare(left.season.startAt) || right.season.seasonIndex - left.season.seasonIndex,
  );
  const recordedSeasons = new Set(serverRecords.map((record) => seasonKey(record.raidType, record.seasonIndex)));
  const unrecordedPastSeasonCount = seasons.filter(
    (season) =>
      (raidType === null || season.raidType === raidType) &&
      isRaidSeasonStarted(season, now) &&
      !isRaidSeasonOngoing(season, now) &&
      !recordedSeasons.has(seasonKey(season.raidType, season.seasonIndex)),
  ).length;
  return {
    server,
    raidType,
    counts,
    rows,
    unavailableRecords,
    unrecordedPastSeasonCount,
    now,
    namesUnavailable: bossNaming.unavailable,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Form
// ---------------------------------------------------------------------------------------------------------------------

export type RaidRecordFormSeasonOption = RaidRecordSeasonView & {
  // The Sensei's record of the season, so the season menu can send them to it instead of adding a second one.
  recordUid: string | null;
};

export type RaidRecordFormStudent = {
  uid: string;
  name: string;
  // Set where the name is not in the language of the page.
  nameLanguage?: GameTextLanguage;
  // Other names the student goes by, which the party search also matches.
  altNames: string[];
  role: "striker" | "special";
  initialTier: number;
  equipmentSlots: number;
  exSkillMaxLevel?: number | null;
  // Released on the Korean server. A Japanese server record can also hold the others.
  released: boolean;
};

export type RaidRecordFormData = {
  // Started seasons only, newest first.
  seasonsByServer: Record<RaidRecordServer, RaidRecordFormSeasonOption[]>;
  students: RaidRecordFormStudent[];
  // The current growth state of each recruited student, by student uid.
  recruited: Record<string, RaidRecordSnapshot>;
  now: UtcIsoString;
  // English only: the read of the boss or student names failed.
  namesUnavailable: boolean;
};

export async function loadRaidRecordFormData(
  env: Env,
  userId: number,
  servers: readonly RaidRecordServer[] = RAID_RECORD_SERVERS,
  ctx?: ExecutionContext,
  language: SiteLanguage = "ko",
): Promise<RaidRecordFormData> {
  const now = nowUtcIso();
  const [records, seasonLists, students, recruited, bossNaming, studentNaming] = await Promise.all([
    listRaidRecords(env, userId, { ctx }),
    Promise.all(servers.map((server) => getRaidRecordSeasons(env, server, { forecastCounterparts: true }))),
    getAllStudents(env, true),
    getRaidRecordRecruitedSnapshots(env, userId),
    loadRaidRecordBossNaming(env, language, ctx),
    loadRaidRecordStudentNaming(env, language, ctx),
  ]);
  const recordUidByKey = new Map(
    records.map((record) => [`${record.server}:${seasonKey(record.raidType, record.seasonIndex)}`, record.uid]),
  );
  const seasonsByServer: Record<RaidRecordServer, RaidRecordFormSeasonOption[]> = { kr: [], jp: [] };
  servers.forEach((server, index) => {
    seasonsByServer[server] = seasonLists[index]
      .filter((season) => isRaidSeasonStarted(season, now))
      .map((season) => ({
        ...bossNaming.name(toRaidRecordSeasonView(season, now)),
        recordUid: recordUidByKey.get(`${server}:${seasonKey(season.raidType, season.seasonIndex)}`) ?? null,
      }));
  });
  return {
    seasonsByServer,
    students: students.map((student) => ({
      uid: student.uid,
      ...studentNaming.name(student),
      role: student.role === "special" ? "special" : "striker",
      initialTier: student.initialTier,
      equipmentSlots: student.equipments.length,
      exSkillMaxLevel: student.exSkillMaxLevel,
      released: student.released,
    })),
    recruited,
    now,
    namesUnavailable: bossNaming.unavailable || studentNaming.unavailable,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Table
// ---------------------------------------------------------------------------------------------------------------------

// The saved values a table row starts from. The table is the owner's, so it holds both the scores and the total, whichever
// the record shows, and keeps the other when the row switches.
export type RaidRecordTableRecordView = {
  uid: string;
  scoreMode: RaidRecordScoreMode;
  scores: { defenseType: RaidRecordDefenseType; score: number }[];
  totalScore: number | null;
  rank: number | null;
  rankStatus: RaidRecordRankStatus;
  // The record's version when the table read it, so the save can tell a change made elsewhere since.
  updatedAt: UtcIsoString;
};

export type RaidRecordTableRowView = {
  season: RaidRecordSeasonView;
  // Null for a season without a record.
  record: RaidRecordTableRecordView | null;
  // A record whose scores name a defense type the season no longer lists. The table cannot show it truthfully, so the
  // row is read-only and points to the record's edit screen.
  unavailableRecordUid: string | null;
};

export type RaidRecordTableView = {
  server: RaidRecordServer;
  raidType: RaidRecordRaidType;
  // Every started season of the server and raid type, newest first.
  rows: RaidRecordTableRowView[];
  now: UtcIsoString;
  // English only: the read of the boss names failed.
  namesUnavailable: boolean;
};

export async function loadRaidRecordTable(
  env: Env,
  userId: number,
  server: RaidRecordServer,
  raidType: RaidRecordRaidType,
  ctx?: ExecutionContext,
  language: SiteLanguage = "ko",
): Promise<RaidRecordTableView> {
  const now = nowUtcIso();
  const [records, seasons, bossNaming] = await Promise.all([
    listRaidRecords(env, userId, { ctx }),
    getRaidRecordSeasons(env, server, { forecastCounterparts: true }),
    loadRaidRecordBossNaming(env, language, ctx),
  ]);
  const recordByKey = new Map(
    records
      .filter((record) => record.server === server)
      .map((record) => [seasonKey(record.raidType, record.seasonIndex), record]),
  );
  const rows = seasons
    .filter((season) => season.raidType === raidType && isRaidSeasonStarted(season, now))
    .sort((left, right) => right.seasonIndex - left.seasonIndex)
    .map((season): RaidRecordTableRowView => {
      const record = recordByKey.get(seasonKey(season.raidType, season.seasonIndex)) ?? null;
      const row = record ? toRaidRecordRowView(record, season, now) : null;
      return {
        season: bossNaming.name(toRaidRecordSeasonView(season, now)),
        record:
          record && row
            ? {
                uid: row.uid,
                scoreMode: record.scoreMode,
                scores: record.scores.map(({ defenseType, score }) => ({ defenseType, score })),
                totalScore: record.totalScore,
                rank: row.rank,
                rankStatus: row.rankStatus,
                updatedAt: row.updatedAt,
              }
            : null,
        unavailableRecordUid: record && !row ? record.uid : null,
      };
    });
  return { server, raidType, rows, now, namesUnavailable: bossNaming.unavailable };
}

// ---------------------------------------------------------------------------------------------------------------------
// Season chart
// ---------------------------------------------------------------------------------------------------------------------

// What the season chart's "내 점수" shows about the signed-in Sensei's record of the season.
export type RaidChartRecordView = {
  uid: string;
  // Every score the record keeps, also while it shows its total: the chart's input shows the score it saved.
  scores: { defenseType: RaidRecordDefenseType; score: number }[];
  // The total the record shows.
  totalScore: number;
  rank: number | null;
  rankStatus: RaidRecordRankStatus;
  // A record with nothing but scores. Clearing a score on the chart removes it only from such a record.
  scoreOnly: boolean;
};

// One server's season that the chart can save a score to.
export type RaidChartSeasonView = {
  server: RaidRecordServer;
  seasonIndex: number;
  // Not started on the server yet: the chart keeps the score in the browser only.
  started: boolean;
  scoreDefenseTypes: RaidRecordDefenseType[];
  record: RaidChartRecordView | null;
};

export type RaidChartRecordContextView = {
  username: string;
  raidType: RaidRecordRaidType;
  kr: RaidChartSeasonView;
  // The matching Japanese season, only when the Sensei has a record of it.
  jp: RaidChartSeasonView | null;
};

export function toRaidChartRecordView(
  record: RaidRecord,
  season: Pick<RaidRecordSeason, "rankConfirmAt">,
): RaidChartRecordView {
  return {
    uid: record.uid,
    scores: record.scores.map(({ defenseType, score }) => ({ defenseType, score })),
    totalScore: getRaidRecordShownTotalScore(record),
    rank: record.rank,
    rankStatus: getRaidRecordRankStatus(record, season.rankConfirmAt),
    scoreOnly: isScoreOnlyRaidRecord(record),
  };
}

function toRaidChartSeasonView(
  season: RaidRecordSeason,
  record: RaidRecord | null,
  now: UtcIsoString,
): RaidChartSeasonView {
  return {
    server: season.server,
    seasonIndex: season.seasonIndex,
    started: isRaidSeasonStarted(season, now),
    scoreDefenseTypes: season.scoreDefenseTypes.map(({ defenseType }) => defenseType),
    record: record ? toRaidChartRecordView(record, season) : null,
  };
}

// The season chart's record context for a Korean season page. Null for a raid type that takes no records.
export async function loadRaidChartRecordContext(
  env: Env,
  user: { id: number; username: string },
  raidType: string,
  krSeasonIndex: number,
  ctx?: ExecutionContext,
): Promise<RaidChartRecordContextView | null> {
  if (!isRaidRecordRaidType(raidType)) return null;
  const now = nowUtcIso();
  const [records, krSeasons] = await Promise.all([
    listRaidRecords(env, user.id, { ctx }),
    getRaidRecordSeasons(env, "kr"),
  ]);
  const recordOf = (server: RaidRecordServer, seasonIndex: number) =>
    records.find(
      (record) => record.server === server && record.raidType === raidType && record.seasonIndex === seasonIndex,
    ) ?? null;

  const krSeason = krSeasons.find((season) => season.raidType === raidType && season.seasonIndex === krSeasonIndex);
  // A Korean season without a start time has not started.
  const kr: RaidChartSeasonView = krSeason
    ? toRaidChartSeasonView(krSeason, recordOf("kr", krSeasonIndex), now)
    : { server: "kr", seasonIndex: krSeasonIndex, started: false, scoreDefenseTypes: [], record: null };

  // A season page shown from a forecast season has no Korean season to record, but its JP season is the forecast's JP
  // schedule, so the Sensei's JP record of that season still shows.
  const jpSeasonIndex = krSeason
    ? krSeason.counterpartSeasonIndex
    : ((await findNumberedForecastRaidSeason(env, raidType, krSeasonIndex, { ctx }))?.jpSchedule.seasonIndex ?? null);
  const jpRecord = jpSeasonIndex === null ? null : recordOf("jp", jpSeasonIndex);
  let jp: RaidChartSeasonView | null = null;
  if (jpRecord) {
    const jpSeasons = await getRaidRecordSeasons(env, "jp");
    const jpSeason = jpSeasons.find((season) => season.raidType === raidType && season.seasonIndex === jpSeasonIndex);
    if (jpSeason) jp = toRaidChartSeasonView(jpSeason, jpRecord, now);
  }
  return { username: user.username, raidType, kr, jp };
}
