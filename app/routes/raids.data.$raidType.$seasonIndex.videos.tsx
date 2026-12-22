import type { LoaderFunctionArgs } from "react-router";
import { raidTypeFromParam } from "~/domain/raid";
import { getFilterableRaidDifficulties, getRaidDifficultyScoreRange, parseDifficulty } from "~/domain/raid-score";
import { getRaidDefenseTypeSetByQuery } from "~/models/raid";
import { getKoreanRaidScheduleByTypeAndSeason } from "~/models/raid-season.server";
import { getRaidVideos } from "~/models/raid-videos.server";
import { parseVideoSort, RAID_VIDEOS_PAGE_SIZE, type RaidVideosData } from "~/models/raid-videos";

export type { RaidVideosData };

function createErrorResponse(message: string, status: number) {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const loader = async ({ params, request, context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const { raidType, seasonIndex } = params;
  if (!raidType || !seasonIndex) {
    throw createErrorResponse("총력전/대결전 정보를 찾을 수 없어요", 404);
  }

  const parsedSeasonIndex = Number.parseInt(seasonIndex, 10);
  if (Number.isNaN(parsedSeasonIndex)) {
    throw createErrorResponse("총력전/대결전 정보를 찾을 수 없어요", 404);
  }

  const currentRaid = await getKoreanRaidScheduleByTypeAndSeason(env, raidTypeFromParam(raidType), parsedSeasonIndex);
  if (!currentRaid) {
    throw createErrorResponse("총력전/대결전 정보를 찾을 수 없어요", 404);
  }

  const url = new URL(request.url);
  const parsedLimit = Number.parseInt(url.searchParams.get("limit") || String(RAID_VIDEOS_PAGE_SIZE), 10);
  const parsedOffset = Number.parseInt(url.searchParams.get("offset") || "0", 10);
  const limit = Number.isNaN(parsedLimit) ? RAID_VIDEOS_PAGE_SIZE : parsedLimit;
  const offset = Number.isNaN(parsedOffset) ? 0 : parsedOffset;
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
  try {
    return await getRaidVideos(
      env,
      {
        raidType: currentRaid.raidType,
        boss: currentRaid.raidBoss.uid,
        defenseType: defenseTypeSet?.primaryDefenseType,
        scoreGte: scoreRange?.gte,
        scoreLt: scoreRange?.lt,
        limit,
        offset,
        sort,
      },
      { ctx },
    );
  } catch {
    throw createErrorResponse("공략 영상을 불러오는 중 오류가 발생했어요", 500);
  }
};
