import type { RaidVideoRankMatchParty, RaidVideoPartyStudentUids } from "~/domain/raid-video";
import { RAID_VIDEO_DEFENSE_TYPES } from "~/domain/raid-video";
import { RANK_API_BASE_URL } from "~/lib/ranks/base";

// ranks POST /v1/video-rank-matches (docs/API_SPEC.md in BAQL ranks): matches videos collected here to official rank
// entries with the rules ranks' collector uses. ranks stores nothing; MolluLog keeps the answer.
export const RANK_MATCH_BATCH_SIZE = 20;
const RANK_MATCH_TIMEOUT_MS = 15_000;
const RANK_MATCH_RAID_TYPES = new Set(["total_assault", "elimination", "unlimit"]);
const NUMERIC_UID = /^\d+$/;

export class RaidVideoRankMatchError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

export type RankMatchRequestVideo = {
  youtubeId: string;
  raidType: string;
  boss: string;
  defenseType: string;
  publishedAt: string;
  title: string;
  description: string | null;
  parties: RaidVideoPartyStudentUids;
};

export type RankMatchResponseVideo = {
  youtubeId: string;
  matchRaidType: string | null;
  matchSeason: number | null;
  ranksLoaded: boolean | null;
  rankMatch: {
    raidType: string;
    season: number;
    defenseType: string;
    rank: number;
    finalRank: number;
    parties: RaidVideoRankMatchParty[];
  } | null;
  rankHint: { rank: number } | null;
};

/** ranks answers 400 for these, so they are never sent. */
export function isRankMatchRequestable(video: RankMatchRequestVideo): boolean {
  if (!video.youtubeId || !video.boss || Number.isNaN(Date.parse(video.publishedAt))) return false;
  if (video.raidType && !RANK_MATCH_RAID_TYPES.has(video.raidType)) return false;
  if (video.parties.length === 0) return false;
  return video.parties.every((party) => party.length > 0 && party.every((uid) => NUMERIC_UID.test(uid)));
}

function requestBody(video: RankMatchRequestVideo) {
  const defenseType = (RAID_VIDEO_DEFENSE_TYPES as readonly string[]).includes(video.defenseType)
    ? video.defenseType
    : undefined;
  return {
    youtubeId: video.youtubeId,
    ...(video.raidType ? { raidType: video.raidType } : {}),
    boss: video.boss,
    ...(defenseType ? { defenseType } : {}),
    publishedAt: new Date(video.publishedAt).toISOString().replace(/\.\d{3}Z$/, "Z"),
    title: video.title,
    description: video.description ?? "",
    parties: video.parties,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseResponseVideo(value: unknown): RankMatchResponseVideo {
  if (!isRecord(value) || typeof value.youtubeId !== "string") {
    throw new RaidVideoRankMatchError("ranks video rank match returned an item without youtubeId");
  }
  const ranksLoaded = value.ranksLoaded;
  if (ranksLoaded !== null && typeof ranksLoaded !== "boolean") {
    throw new RaidVideoRankMatchError(`ranks video rank match returned an invalid ranksLoaded for ${value.youtubeId}`);
  }
  const rankMatch = value.rankMatch;
  if (
    rankMatch !== null &&
    (!isRecord(rankMatch) ||
      typeof rankMatch.raidType !== "string" ||
      typeof rankMatch.season !== "number" ||
      typeof rankMatch.defenseType !== "string" ||
      typeof rankMatch.rank !== "number" ||
      typeof rankMatch.finalRank !== "number" ||
      !Array.isArray(rankMatch.parties))
  ) {
    throw new RaidVideoRankMatchError(`ranks video rank match returned an invalid rankMatch for ${value.youtubeId}`);
  }
  const rankHint = value.rankHint;
  if (rankHint !== null && (!isRecord(rankHint) || typeof rankHint.rank !== "number")) {
    throw new RaidVideoRankMatchError(`ranks video rank match returned an invalid rankHint for ${value.youtubeId}`);
  }
  return {
    youtubeId: value.youtubeId,
    matchRaidType: typeof value.matchRaidType === "string" ? value.matchRaidType : null,
    matchSeason: typeof value.matchSeason === "number" ? value.matchSeason : null,
    ranksLoaded,
    rankMatch: rankMatch as RankMatchResponseVideo["rankMatch"],
    rankHint: rankHint as RankMatchResponseVideo["rankHint"],
  };
}

/**
 * One request of at most RANK_MATCH_BATCH_SIZE requestable videos. Any non-200 answer (400, 500 when ranks cannot read
 * BAQL's schedule, 503/504 on its deadline) throws, so the caller stores nothing as "no match".
 */
export async function requestRankMatches(videos: RankMatchRequestVideo[]): Promise<RankMatchResponseVideo[]> {
  if (videos.length === 0) return [];
  if (videos.length > RANK_MATCH_BATCH_SIZE) {
    throw new RaidVideoRankMatchError(`At most ${RANK_MATCH_BATCH_SIZE} videos go in one rank match request`);
  }
  let response: Response;
  try {
    response = await fetch(`${RANK_API_BASE_URL}/v1/video-rank-matches`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ videos: videos.map(requestBody) }),
      signal: AbortSignal.timeout(RANK_MATCH_TIMEOUT_MS),
    });
  } catch (error) {
    throw new RaidVideoRankMatchError(
      `ranks video rank match request failed: ${error instanceof Error ? error.name : "error"}`,
    );
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new RaidVideoRankMatchError(`ranks video rank match returned HTTP ${response.status}`, response.status);
  }
  const body = (await response.json()) as unknown;
  if (!isRecord(body) || !Array.isArray(body.videos) || body.videos.length !== videos.length) {
    throw new RaidVideoRankMatchError("ranks video rank match returned an unexpected body");
  }
  const results = body.videos.map(parseResponseVideo);
  results.forEach((result, index) => {
    if (result.youtubeId !== videos[index].youtubeId) {
      throw new RaidVideoRankMatchError("ranks video rank match answered out of request order");
    }
  });
  return results;
}
