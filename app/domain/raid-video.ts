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

/** The classifier's answer for one video (from its title and description), stored as raid_videos.classification. */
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
  /**
   * True when the title or description states an auto clear, false when it states manual play, null when it says
   * neither. Absent on classifications made before the title-description prompt.
   */
  auto?: boolean | null;
  /** Set when YouTube no longer returned the video, so it was classified from its stored title alone. */
  youtubeMissing?: true;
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

/** The official rank entry ranks matched a video to exactly, stored as raid_videos.rank_match (ranks' rankMatch). */
export type RaidVideoRankMatch = {
  raidType: string;
  season: number;
  defenseType: string;
  rank: number;
  finalRank: number;
  parties: RaidVideoRankMatchParty[];
};

/** BAQL student uids, one array per party. */
export type RaidVideoPartyStudentUids = string[][];

/**
 * The YouTube search queries the daily collection runs, in this order (ranks' seeded queries). Each query's
 * "searched until" time lives in the collection run's progress.
 */
export const RAID_VIDEO_SEARCH_QUERIES = [
  "模擬総力戦",
  "総力戦",
  "大決戦",
  "制約解除決戦",
  "총력전",
  "대결전",
  "모의총력전",
  "ブルアカ 模擬",
] as const;

/** A TL Search request: one boss page with one armor filter ("" = none). */
export type RaidVideoTlSearchVariantKey = `${string}:${string}`;

export type RaidVideoCollectionStep =
  | "search"
  | "channels"
  | "tl_search"
  | "classify"
  | "description_parties"
  | "rank_match"
  | "done"
  /**
   * Ended with message batch requests that failed for good (see `batches.failures`); their videos wait for the next
   * run. Every step has run (runs before 2026-12-12 stopped at the failing step instead).
   */
  | "failed";

/** A YouTube search or upload result kept between ticks while it is classified. */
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
  | { kind: "search"; query: string; complete: boolean; nextPageToken: string | null }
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

/** YouTube's videos.list details of a new video, read once when its classification is submitted. */
export type RaidVideoCandidateDetails = {
  title: string;
  description: string;
  channelId: string;
  channelTitle: string;
  thumbnailUrl: string;
  publishedAt: string;
};

/**
 * A video found by search or a channel's uploads, waiting in the run for its classification. It stays here until its
 * classification is stored, also when TL Search stored the video meanwhile, so the query that found it can still add
 * its channel.
 */
export type RaidVideoClassifyCandidate = RaidVideoSearchCandidate & {
  source: "youtube_search" | "youtube_channel";
  searchQuery: string | null;
  /** Set when its classification is submitted, and used to store it, so storing asks YouTube nothing more. */
  details?: RaidVideoCandidateDetails;
  /**
   * The run it was left unclassified in, when the next run took it over. A candidate is carried over once: one left
   * again is not carried further.
   */
  carriedFromRunId?: number;
};

/** The two Haiku tasks of the collection, each sent through the Message Batches API. */
export type RaidVideoBatchTask = "classify" | "description_parties";

/** One request of a message batch: the videos it carries, matched to its result by `customId`. */
export type RaidVideoBatchRequest = {
  customId: string;
  youtubeIds: string[];
  /** 1 for the first submission; a resubmitted request counts up. */
  attempt: number;
  /** Videos YouTube no longer returned, classified from their stored titles alone. */
  youtubeMissing: string[];
};

/** A message batch submitted and not yet read back. */
export type RaidVideoMessageBatch = {
  id: string;
  task: RaidVideoBatchTask;
  submittedAt: string;
  requests: RaidVideoBatchRequest[];
  /**
   * The classification prompt version a classify batch was sent with, stored on its results. Classify batches
   * submitted before 2026-12-12 have none and were sent with "title-description-2026-12-v2".
   */
  promptVersion?: string;
};

/** Anthropic token usage, summed over succeeded batch results. */
export type RaidVideoAnthropicUsage = {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
};

/**
 * A batch request that failed for good: the run goes on and ends as failed, and its videos wait for the next run
 * (stored ones unclassified in the table, new ones in the carried-over candidates).
 */
export type RaidVideoBatchFailure = {
  batchId: string;
  task: RaidVideoBatchTask;
  customId: string;
  youtubeIds: string[];
  /** Anthropic's error type, `expired`/`canceled`, `missing_result` or `invalid_output`. */
  errorType: string;
  message: string;
  attempt: number;
};

/** The Haiku work of a run: what waits to be sent, what is in flight, and what it cost. */
export type RaidVideoBatchProgress = {
  /** Batches submitted and not yet read back, oldest first. */
  inFlight: RaidVideoMessageBatch[];
  /**
   * Requests whose result was a server error, expired or canceled, or an output that does not parse, waiting to be
   * submitted again.
   */
  resubmit: Array<{ task: RaidVideoBatchTask } & Omit<RaidVideoBatchRequest, "customId">>;
  /** The last raid_videos.id sent for classification in this run, or null before the first. */
  classifyAfterId: number | null;
  /** Whether every stored video to classify has been sent. */
  classifyListed: boolean;
  /** The last raid_videos.id sent for description parties in this run, or null before the first. */
  descriptionPartiesAfterId: number | null;
  descriptionPartiesListed: boolean;
  usage: RaidVideoAnthropicUsage;
  /**
   * videos.list's 403/429 answer while preparing classification. While set, the run sends no video it has no
   * description for: stored ones are left for the next run, and new ones wait in `classifyCandidates` to the run's end.
   */
  youtubeDetailsBlocked: { status: number; message: string; at: string } | null;
  /**
   * Requests that failed for good. The run sends their videos no more and goes on with the rest, then ends as failed.
   */
  failures?: RaidVideoBatchFailure[];
};

export type RaidVideoCollectionProgress = {
  step: RaidVideoCollectionStep;
  /** YouTube search.list units this run has spent (100 a page). */
  searchUnits: number;
  /**
   * Per search query, the start time of the last run whose search of it finished, from which the next search looks
   * back. A new run starts from the latest run's map.
   */
  searchedUntil: Record<string, string>;
  /** Search queries finished in this run (searched, or stopped by the unit budget). */
  searchedQueries: string[];
  /** The query a tick's time budget cut short, and the page the next tick reads first. */
  searchResume: { query: string; pageToken: string } | null;
  /** raid_video_channels ids whose uploads were read in this run. */
  checkedChannelIds: number[];
  /**
   * The query or channel being read: its already stored videos without a description (rows copied from ranks) wait
   * here for YouTube's details. Its new videos move to `classifyCandidates` (runs started before message batches may
   * still hold some in `candidates`).
   */
  pending: { origin: RaidVideoCandidateOrigin; candidates: RaidVideoSearchCandidate[]; refill: string[] } | null;
  /** TL Search requests done in this run, as `boss uid:armor id`, including ones that failed. */
  tlSearchDone: RaidVideoTlSearchVariantKey[];
  /** TL Search pages read and not yet stored. */
  tlSearchPending: RaidVideoTlSearchPending[];
  /**
   * TL Search's 403/429 answer in this run. While set, the run sends TL Search nothing more and logs an error each
   * tick that reaches the step; the next day's run starts without it and tries again.
   */
  tlSearchBlocked: { status: number; message: string; at: string } | null;
  /**
   * New videos waiting for classification, from every query and channel read in this run. Absent in runs started
   * before classification moved to message batches.
   */
  classifyCandidates?: RaidVideoClassifyCandidate[];
  /** Absent in runs started before classification moved to message batches. */
  batches?: RaidVideoBatchProgress;
};
