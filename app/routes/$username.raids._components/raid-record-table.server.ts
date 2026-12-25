import { data } from "react-router";
import type {
  RaidRecordTableActionData,
  RaidRecordTableRowError,
} from "~/components/v2/features/raid-records/RaidRecordTable";
import {
  InvalidRaidRecordError,
  isRaidRecordRaidType,
  isRaidRecordServer,
  isRaidSeasonStarted,
  normalizeRaidRecordScores,
  parseRaidRecordRank,
  parseRaidRecordScoreMode,
  parseRaidRecordTotalScore,
  type RaidRecordScoreInput,
} from "~/domain/raid-record";
import { nowUtcIso } from "~/lib/date-time";
import { defineMessages } from "~/lib/messages";
import { getLogger } from "~/lib/observability.server";
import { parseSiteAddress } from "~/lib/site-language";
import {
  getRaidRecordSeasons,
  listRaidRecords,
  RaidRecordBatchStaleError,
  type RaidRecordTableRowInput,
  raidRecordSeasonRules,
  saveRaidRecordTable,
} from "~/models/raid-record";
import { raidRecordListPath } from "./raid-record-form.server";

// More rows than there are started seasons of one raid type is never a real table.
const MAX_ROWS = 300;
const messages = defineMessages({
  ko: {
    stale: "다른 곳에서 기록이 바뀌었어요. 새로고침한 뒤 다시 입력해 주세요.",
    invalidRequest: "요청을 확인하지 못했어요.",
    nothingToSave: "저장할 기록이 없어요.",
    tooMany: "한 번에 저장할 수 있는 기록 수를 넘었어요.",
    seasonClosed: (season: number) => `#${season}은 기록할 수 있는 시즌이 아니에요.`,
    anyScoreRequired: "방어 타입 점수를 하나 이상 입력해 주세요.",
    scoreRequired: "점수를 입력해 주세요.",
    totalScoreRequired: "합산 점수를 입력해 주세요.",
    rankRequired: "순위를 입력해 주세요.",
    saveFailed: "저장하지 못했어요. 잠시 후 다시 시도해 주세요.",
  },
  en: {
    stale: "These records were changed somewhere else. Reload the page and enter your changes again.",
    invalidRequest: "Couldn't read the request.",
    nothingToSave: "There are no records to save.",
    tooMany: "That is more records than can be saved at once.",
    seasonClosed: (season: number) => `Season #${season} can't be recorded.`,
    anyScoreRequired: "Enter a score for at least one defense type.",
    scoreRequired: "Enter a score.",
    totalScoreRequired: "Enter the total score.",
    rankRequired: "Enter a rank.",
    saveFailed: "Couldn't save. Please try again in a moment.",
  },
});

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function failure(message: string | null, rowErrors: RaidRecordTableRowError[] = [], status = 400) {
  return data({ ok: false, message, rowErrors } satisfies RaidRecordTableActionData, { status });
}

// The table screen's action: every changed row in one save, or none.
export async function handleRaidRecordTableAction({
  env,
  ctx,
  request,
  userId,
  username,
}: {
  env: Env;
  ctx: ExecutionContext;
  request: Request;
  userId: number;
  username: string;
}) {
  const logger = getLogger(env, ctx, { route: "$username.raids.table" });
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const text = messages[language];
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return failure(text.invalidRequest);
  }
  if (!isObject(body)) return failure(text.invalidRequest);
  const { server, raidType, rows } = body;
  if (!isRaidRecordServer(server) || !isRaidRecordRaidType(raidType) || !Array.isArray(rows)) {
    return failure(text.invalidRequest);
  }
  if (rows.length === 0) return failure(text.nothingToSave);
  if (rows.length > MAX_ROWS) return failure(text.tooMany);

  const now = nowUtcIso();
  const [seasons, records] = await Promise.all([
    getRaidRecordSeasons(env, server),
    listRaidRecords(env, userId, { ctx }),
  ]);
  const seasonByIndex = new Map(
    seasons
      .filter((season) => season.raidType === raidType && isRaidSeasonStarted(season, now))
      .map((season) => [season.seasonIndex, season]),
  );
  const recordBySeasonIndex = new Map(
    records
      .filter((record) => record.server === server && record.raidType === raidType)
      .map((record) => [record.seasonIndex, record]),
  );

  const rowErrors: RaidRecordTableRowError[] = [];
  const inputs: RaidRecordTableRowInput[] = [];
  const seen = new Set<number>();
  for (const row of rows) {
    if (!isObject(row) || typeof row.seasonIndex !== "number" || seen.has(row.seasonIndex)) {
      return failure(text.invalidRequest);
    }
    seen.add(row.seasonIndex);
    const seasonIndex = row.seasonIndex;
    const season = seasonByIndex.get(seasonIndex);
    if (!season) return failure(text.seasonClosed(seasonIndex));
    const current = recordBySeasonIndex.get(seasonIndex) ?? null;
    const recordUid = typeof row.recordUid === "string" ? row.recordUid : null;
    const recordUpdatedAt = typeof row.recordUpdatedAt === "string" ? row.recordUpdatedAt : null;
    // A record deleted, created, or changed elsewhere (such as the season chart in another tab) since the table read it.
    if ((current?.uid ?? null) !== recordUid || (current?.updatedAt ?? null) !== recordUpdatedAt) {
      return failure(text.stale, [], 409);
    }

    let scoreMode: RaidRecordTableRowInput["scoreMode"];
    try {
      scoreMode = parseRaidRecordScoreMode(row.scoreMode, raidType);
    } catch (error) {
      if (!(error instanceof InvalidRaidRecordError)) throw error;
      return failure(text.invalidRequest);
    }
    // The scores and the total are both kept, whichever the row shows; only the shown one is required.
    let scores: RaidRecordTableRowInput["scores"] = [];
    let scoresValid = true;
    try {
      scores = normalizeRaidRecordScores(
        Array.isArray(row.scores) ? (row.scores as RaidRecordScoreInput[]) : [],
        raidRecordSeasonRules(season),
      );
      if (scoreMode === "defense_type" && scores.length === 0) {
        scoresValid = false;
        rowErrors.push({
          seasonIndex,
          field: "score",
          message: raidType === "elimination" ? text.anyScoreRequired : text.scoreRequired,
        });
      }
    } catch (error) {
      if (!(error instanceof InvalidRaidRecordError)) throw error;
      scoresValid = false;
      rowErrors.push({ seasonIndex, field: "score", message: error.messageFor(language) });
    }
    let totalScore: number | null = null;
    let totalValid = true;
    try {
      totalScore = parseRaidRecordTotalScore(row.totalScore);
      if (raidType !== "elimination" && totalScore !== null) {
        return failure(text.invalidRequest);
      }
      if (scoreMode === "total" && totalScore === null) {
        totalValid = false;
        rowErrors.push({ seasonIndex, field: "totalScore", message: text.totalScoreRequired });
      }
    } catch (error) {
      if (!(error instanceof InvalidRaidRecordError)) throw error;
      totalValid = false;
      rowErrors.push({ seasonIndex, field: "totalScore", message: error.messageFor(language) });
    }
    let rank: number | null = null;
    try {
      rank = parseRaidRecordRank(row.rank);
      if (rank === null) rowErrors.push({ seasonIndex, field: "rank", message: text.rankRequired });
    } catch (error) {
      if (!(error instanceof InvalidRaidRecordError)) throw error;
      rowErrors.push({ seasonIndex, field: "rank", message: error.messageFor(language) });
    }
    if (rank !== null && scoresValid && totalValid)
      inputs.push({ season, current, scoreMode, scores, totalScore, rank });
  }
  if (rowErrors.length > 0) return failure(null, rowErrors);

  try {
    await saveRaidRecordTable(env, userId, inputs, { ctx });
  } catch (error) {
    if (error instanceof RaidRecordBatchStaleError) return failure(text.stale, [], 409);
    logger.error("Raid record table save failed", error, { server, raidType, rows: inputs.length });
    return failure(text.saveFailed, [], 500);
  }
  // Data rather than a redirect: the table forgets the rows it kept in the browser before it leaves.
  return data({ ok: true, redirectTo: raidRecordListPath(username, { server }) } satisfies RaidRecordTableActionData);
}
