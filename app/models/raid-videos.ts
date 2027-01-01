import dayjs from "dayjs";
import type { Defense } from "~/graphql/graphql";
import { formatInstantDateKey } from "~/lib/date-time";
import type { ParsedRaidRankDocument } from "~/lib/ranks/ranks";
import type { SiteLanguage } from "~/lib/site-language";
import { getRaidSchedule } from "~/models/raid";

type RaidSchedule = NonNullable<Awaited<ReturnType<typeof getRaidSchedule>>>;

export type VideoSort = "published_at_desc" | "score_desc";

export const DEFAULT_VIDEO_SORT: VideoSort = "score_desc";
export const RAID_VIDEOS_PAGE_SIZE = 20;
const YOUTUBE_SEARCH_TIME_ZONE = "Asia/Tokyo";
const YOUTUBE_SEARCH_END_PADDING_DAYS = 3;

const raidTypeSearchName: Record<string, string> = {
  total_assault: "総力戦",
  elimination: "大決戦",
  unlimit: "制約解除決戦",
};

const defenseTypeSearchName: Partial<Record<Defense, string>> = {
  light: "軽装備",
  heavy: "重装甲",
  special: "特殊装甲",
  elastic: "弾力装甲",
};

export type RaidVideoRankMatch = {
  rank: number;
  finalRank: number;
  parties: ParsedRaidRankDocument["parties"];
};

export type RaidVideoSourceParties = {
  source: string;
  parties: ParsedRaidRankDocument["parties"];
};

export type RaidVideoRankHint = {
  rank: number;
};

export type RaidVideoItem = {
  title: string;
  channelTitle: string;
  score?: number;
  /** The abbreviated score the title or description states, when there is no exact score. */
  approximateScore?: number;
  youtubeId: string;
  thumbnailUrl: string;
  publishedAt: string;
  defenseType?: Defense;
  sourceParties?: RaidVideoSourceParties[];
  rankMatch?: RaidVideoRankMatch;
  rankHint?: RaidVideoRankHint;
};

export type RaidVideosData = {
  videos: RaidVideoItem[];
  total: number;
  hasMore: boolean;
} | null;

export function isVideoSort(value: string | null | undefined): value is VideoSort {
  return value === "published_at_desc" || value === "score_desc";
}

export function parseVideoSort(value: string | null | undefined): VideoSort {
  return isVideoSort(value) ? value : DEFAULT_VIDEO_SORT;
}

/**
 * The score a video card shows: the exact score in full ("26,097,123점"), or the approximate score in 만 as the title
 * states it, marked as approximate ("약 2,609.7만 점").
 */
export function raidVideoScoreLabel(
  {
    score,
    approximateScore,
  }: {
    score?: number | null;
    approximateScore?: number | null;
  },
  language: SiteLanguage = "ko",
): string | null {
  if (typeof score === "number") return scoreWithUnit(score, false, language);
  if (typeof approximateScore === "number") return scoreWithUnit(approximateScore, true, language);
  return null;
}

// A score's number as `raidVideoScoreLabel` writes it, without the unit: in full, or in 만 marked as approximate.
function scoreNumber(value: number, approximate: boolean, language: SiteLanguage): string {
  // English has no unit of ten thousand, so an approximate score is written out after a tilde.
  if (language === "en") return `${approximate ? "~" : ""}${value.toLocaleString("en-US")}`;
  if (language === "ja" && approximate) {
    return `約${(value / 10_000).toLocaleString("ja-JP", { maximumFractionDigits: 4 })}万`;
  }
  return approximate
    ? `약 ${(value / 10_000).toLocaleString("ko-KR", { maximumFractionDigits: 4 })}만`
    : value.toLocaleString();
}

function scoreWithUnit(value: number, approximate: boolean, language: SiteLanguage): string {
  const number = scoreNumber(value, approximate, language);
  if (language === "en") return `${number} pts`;
  if (language === "ja") return `${number}点`;
  return `${number}${approximate ? " 점" : "점"}`;
}

/**
 * The lowest to the highest score of a formation's videos, each end written as `raidVideoScoreLabel` writes it and the
 * unit once at the end ("25,912,345 ~ 26,097,123점", "약 2,591.2만 ~ 26,097,123점"); one score when both ends are the
 * same ("26,097,123점").
 */
export function raidVideoScoreRangeLabel(
  range: {
    min: { value: number; approximate: boolean };
    max: { value: number; approximate: boolean };
  },
  language: SiteLanguage = "ko",
): string {
  const max = scoreWithUnit(range.max.value, range.max.approximate, language);
  if (range.min.value === range.max.value && range.min.approximate === range.max.approximate) return max;
  return `${scoreNumber(range.min.value, range.min.approximate, language)}${language === "ja" ? "〜" : " ~ "}${max}`;
}

export function getRaidVideoParties(
  video: Pick<RaidVideoItem, "rankMatch" | "sourceParties">,
): ParsedRaidRankDocument["parties"] {
  if ((video.rankMatch?.parties.length ?? 0) > 0) {
    return video.rankMatch?.parties ?? [];
  }

  return video.sourceParties?.find(({ parties }) => parties.length > 0)?.parties ?? [];
}

export function buildRaidYoutubeSearchUrl({
  raidType,
  bossName,
  defenseType,
  from,
  to,
}: {
  raidType: string;
  /** The Japanese name the videos use; null when BAQL has none, which makes no search. */
  bossName: string | null;
  defenseType: Defense;
  from: string;
  to: string;
}): string | null {
  const raidTypeName = raidTypeSearchName[raidType];
  const defenseTypeName = defenseTypeSearchName[defenseType];
  if (!raidTypeName || !bossName?.trim() || !defenseTypeName) {
    return null;
  }

  const url = new URL("https://www.youtube.com/results");
  url.searchParams.set(
    "search_query",
    `${raidTypeName} ${bossName.trim()} ${defenseTypeName} after:${from} before:${to}`,
  );
  return url.toString();
}

export async function getVideoDateRange(
  env: Env,
  schedule: Pick<RaidSchedule, "jpSchedule">,
  forceRefresh = false,
): Promise<{
  from: string;
  to: string;
  youtubeSearchFrom: string;
  youtubeSearchTo: string | null;
} | null> {
  const jpScheduleUid = schedule.jpSchedule?.uid;
  if (!jpScheduleUid) {
    return null;
  }

  const jpSchedule = await getRaidSchedule(env, jpScheduleUid, forceRefresh);
  if (!jpSchedule?.startAt) {
    return null;
  }

  const from = dayjs(jpSchedule.startAt);
  if (!from.isValid()) {
    return null;
  }
  const end = jpSchedule.endAt ? dayjs(jpSchedule.endAt) : null;

  return {
    from: from.toISOString(),
    to: from.add(28, "day").toISOString(),
    youtubeSearchFrom: formatInstantDateKey(jpSchedule.startAt, YOUTUBE_SEARCH_TIME_ZONE),
    youtubeSearchTo:
      end?.isValid() === true
        ? formatInstantDateKey(end.add(YOUTUBE_SEARCH_END_PADDING_DAYS, "day").toISOString(), YOUTUBE_SEARCH_TIME_ZONE)
        : null,
  };
}
