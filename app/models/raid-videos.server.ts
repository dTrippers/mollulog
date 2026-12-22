import {
  type PostgresRaidVideoOptions,
  queryPostgresRaidVideos,
  type StoredRaidVideo,
} from "~/db/postgres/raid-videos";
import { Defense } from "~/graphql/graphql";
import { convertRawPartySlot } from "~/lib/ranks/ranks";
import { DEFAULT_VIDEO_SORT, RAID_VIDEOS_PAGE_SIZE, type RaidVideoItem, type VideoSort } from "./raid-videos";

export type RaidVideosQuery = {
  raidType: string;
  boss: string;
  defenseType?: string;
  from?: string;
  to?: string;
  scoreGte?: number;
  scoreLt?: number;
  limit?: number;
  offset?: number;
  sort?: VideoSort;
};

const RAID_VIDEO_ITEM_DEFENSE_TYPES = new Set<Defense>([
  Defense.Light,
  Defense.Heavy,
  Defense.Special,
  Defense.Elastic,
  Defense.Composite,
  Defense.Normal,
]);

/**
 * Raid videos MolluLog collects, with the parameters, filters, order and paging ranks' GET /v1/videos had.
 * Mock (模擬) runs stay in the list, as they did in ranks.
 */
export async function getRaidVideos(
  env: Pick<Env, "HYPERDRIVE">,
  {
    raidType,
    boss,
    defenseType,
    from,
    to,
    scoreGte,
    scoreLt,
    limit = RAID_VIDEOS_PAGE_SIZE,
    offset = 0,
    sort = DEFAULT_VIDEO_SORT,
  }: RaidVideosQuery,
  options: PostgresRaidVideoOptions = {},
): Promise<{ videos: RaidVideoItem[]; total: number; hasMore: boolean }> {
  const clampedLimit = Math.min(Math.max(limit, 1), 100);
  const clampedOffset = Math.max(offset, 0);
  const { videos, total } = await queryPostgresRaidVideos(
    env,
    {
      raidType,
      boss,
      defenseType: defenseType || undefined,
      from,
      to,
      scoreGte,
      scoreLt,
      limit: clampedLimit,
      offset: clampedOffset,
      sort,
    },
    options,
  );
  return {
    videos: videos.map(toRaidVideoItem),
    total,
    hasMore: clampedOffset + videos.length < total,
  };
}

export function toRaidVideoItem(video: StoredRaidVideo): RaidVideoItem {
  const defenseType = RAID_VIDEO_ITEM_DEFENSE_TYPES.has(video.defenseType as Defense)
    ? (video.defenseType as Defense)
    : null;
  return {
    title: video.title,
    channelTitle: video.channelTitle,
    score: video.score ?? undefined,
    approximateScore: video.approximateScore ?? undefined,
    youtubeId: video.youtubeId,
    thumbnailUrl: video.thumbnailUrl,
    publishedAt: video.publishedAt,
    ...(defenseType ? { defenseType } : {}),
    // ranks left sourceParties out of a video without any.
    sourceParties:
      video.sourceParties.length === 0
        ? undefined
        : video.sourceParties.map(({ source, parties }) => ({
            source,
            // An empty party is one the description named but could not map; it only holds the later parties' place.
            parties: parties.flatMap((party, partyIndex) =>
              party.length === 0
                ? []
                : [
                    {
                      partyIndex,
                      slots: party.map((studentUid, slotIndex) => ({
                        slotIndex,
                        tier: null,
                        level: null,
                        isAssist: null,
                        studentUid,
                      })),
                    },
                  ],
            ),
          })),
    rankMatch: video.rankMatch
      ? {
          rank: video.rankMatch.rank,
          finalRank: video.rankMatch.finalRank,
          parties: video.rankMatch.parties.map((party, partyIndex) => ({
            partyIndex,
            slots: party.students.map((slot, slotIndex) => convertRawPartySlot(slot, slotIndex)),
          })),
        }
      : undefined,
    rankHint: video.rankHint && video.rankHint.rank > 0 ? { rank: video.rankHint.rank } : undefined,
  };
}
