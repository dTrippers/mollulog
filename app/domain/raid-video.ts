// Raid videos MolluLog collects (총력전/대결전 clears on YouTube). See db/postgres/migrations/*_create_raid_videos.sql.

export type RaidVideoSource = "ranks_copy" | "youtube_search" | "youtube_channel" | "tl_search";
export type RaidVideoPartySource = "tl_search" | "description";
export type RaidVideoChannelFoundBy = "seed" | "search";

export const RAID_VIDEO_DEFENSE_TYPES = ["light", "heavy", "special", "elastic"] as const;
export type RaidVideoArmor = (typeof RAID_VIDEO_DEFENSE_TYPES)[number];
export type RaidVideoDefenseType = RaidVideoArmor | "unknown";

export const RAID_VIDEO_KINDS = ["run", "guide", "stream", "non_battle", "not_raid"] as const;
export const RAID_VIDEO_CLASSIFIED_RAID_TYPES = [
  "total_assault",
  "elimination",
  "unlimit",
  "joint_firing",
  "unknown",
] as const;

/** The title classifier's answer for one video, stored as raid_videos.classification. */
export type RaidVideoClassification = {
  model: string;
  promptVersion: string;
  kind: (typeof RAID_VIDEO_KINDS)[number];
  raidType: (typeof RAID_VIDEO_CLASSIFIED_RAID_TYPES)[number];
  mock: boolean;
  boss: string;
  armors: RaidVideoArmor[];
  difficulty: string | null;
  score: number | null;
  terrain: string | null;
  region: string | null;
};

/** One party slot of an official rank entry, as ranks returns it in rankMatch. */
export type RaidVideoRankMatchSlot = {
  uid: string;
  level: number;
  tier: number;
  weaponTier: number;
  isAssist: boolean;
} | null;

export type RaidVideoRankMatchParty = { students: RaidVideoRankMatchSlot[] };

/** BAQL student uids, one array per party. */
export type RaidVideoPartyStudentUids = string[][];

/** A TL Search request: one boss page with one armor filter ("" = none). */
export type RaidVideoTlSearchVariantKey = `${string}:${string}`;

export type RaidVideoCollectionStep =
  | "search"
  | "channels"
  | "tl_search"
  | "classify"
  | "description_parties"
  | "rank_match"
  | "done";

/** A YouTube search or upload result kept between ticks while its titles are classified. */
export type RaidVideoSearchCandidate = {
  youtubeId: string;
  title: string;
  channelId: string;
  channelTitle: string;
  thumbnailUrl: string;
  publishedAt: string;
};

/**
 * Where the candidates waiting for classification came from. A search cut short by the tick's time budget keeps the
 * page token it would have asked for next, so the next tick goes on from that page.
 */
export type RaidVideoCandidateOrigin =
  | { kind: "search"; queryId: number; query: string; complete: boolean; nextPageToken: string | null }
  | { kind: "channel"; channelRowId: number; playlistId: string };

/** One TL Search boss page as read, kept until YouTube's details for its videos are stored. */
export type RaidVideoTlSearchPending = {
  boss: { uid: string; nameJa: string; raidType: string; terrain: string | null; startsAt: string };
  videos: Array<{
    youtubeId: string;
    title: string;
    thumbnailUrl: string;
    defenseType: string;
    searchQuery: string;
    formations: string[][];
  }>;
};

export type RaidVideoCollectionProgress = {
  step: RaidVideoCollectionStep;
  /** YouTube search.list units this run has spent (100 a page). */
  searchUnits: number;
  /** raid_video_search_queries ids finished in this run (searched, or stopped by the unit budget). */
  searchedQueryIds: number[];
  /** The query a tick's time budget cut short, and the page the next tick reads first. */
  searchResume: { queryId: number; pageToken: string } | null;
  /** raid_video_channels ids whose uploads were read in this run. */
  checkedChannelIds: number[];
  /**
   * The query or channel being read: its new videos wait here until their titles are classified and stored, and its
   * already stored videos without a description (rows copied from ranks) wait for YouTube's details.
   */
  pending: { origin: RaidVideoCandidateOrigin; candidates: RaidVideoSearchCandidate[]; refill: string[] } | null;
  /** TL Search requests done in this run, as `boss uid:armor id`, including ones that failed. */
  tlSearchDone: RaidVideoTlSearchVariantKey[];
  /** TL Search pages read and not yet stored. */
  tlSearchPending: RaidVideoTlSearchPending[];
};
