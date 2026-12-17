import {
  addRaidVideoChannels,
  fillRaidVideoDetails,
  findOpenRaidVideoCollectionRun,
  findRaidVideoTexts,
  findStoredRaidVideos,
  listRaidVideoChannels,
  listRaidVideosForDescriptionParties,
  listRaidVideosToClassify,
  listRaidVideosToRankMatch,
  type NewRaidVideo,
  type RaidVideoClassificationUpdate,
  type RaidVideoCollectionRun,
  type RaidVideoRankMatchResult,
  type RaidVideoText,
  type RaidVideoToRankMatch,
  saveRaidVideoClassifications,
  saveRaidVideoCollectionProgress,
  saveRaidVideoDescriptionParties,
  saveRaidVideoRankMatches,
  saveRaidVideoTlSearchBlock,
  startRaidVideoCollectionRun,
  updateRaidVideoChannelUploads,
  upsertRaidVideos,
} from "~/db/postgres/raid-videos";
import {
  RAID_VIDEO_SEARCH_QUERIES,
  type RaidVideoBatchFailure,
  type RaidVideoBatchProgress,
  type RaidVideoBatchRequest,
  type RaidVideoBatchTask,
  type RaidVideoCandidateDetails,
  type RaidVideoCandidateOrigin,
  type RaidVideoClassification,
  type RaidVideoClassifyCandidate,
  type RaidVideoCollectionProgress,
  type RaidVideoMessageBatch,
  type RaidVideoPartyStudentUids,
  type RaidVideoSearchCandidate,
  type RaidVideoTlSearchVariantKey,
} from "~/domain/raid-video";
import { cacheKey, cacheQuery, isKvCacheWindowFresh, markKvCacheWindow } from "~/lib/cache";
import { getLogger } from "~/lib/observability.server";
import {
  addUsage,
  createMessageBatch,
  emptyUsage,
  fetchMessageBatchResults,
  type MessageBatchRequest,
  type MessageBatchResult,
  messageUsage,
  parseStructuredResponse,
  RaidVideoAnthropicError,
  requireAnthropicCredentials,
  retrieveMessageBatch,
} from "~/lib/raid-videos/anthropic.server";
import { approximateClassificationScore } from "~/lib/raid-videos/approximate-score.server";
import { fetchRaidVideoStudentNames } from "~/lib/raid-videos/baql.server";
import {
  buildUidByJaName,
  DESCRIPTION_PARTIES_VIDEOS_PER_REQUEST,
  descriptionPartiesRequestParams,
  parseDescriptionParties,
  type RaidVideoStudentName,
} from "~/lib/raid-videos/description-parties.server";
import {
  isRankMatchRequestable,
  RANK_MATCH_BATCH_SIZE,
  type RankMatchRequestVideo,
  requestRankMatches,
} from "~/lib/raid-videos/rank-match.server";
import {
  acceptedClassificationScore,
  CLASSIFICATION_PROMPT_VERSION,
  CLASSIFICATION_VERSIONS_CURRENT_WITHOUT_AUTO,
  CLASSIFICATION_VIDEOS_PER_REQUEST,
  type ClassificationInput,
  classificationRequestParams,
  defenseTypeFromClassification,
  isCollectedClassification,
  parseClassifications,
  type RaidVideoBoss,
} from "~/lib/raid-videos/title-classifier.server";
import {
  fetchTlSearchVariant,
  isTlSearchBlockStatus,
  mergeTlSearchVideo,
  resolveTlSearchFormations,
  type TlSearchBoss,
  TlSearchError,
  type TlSearchVideo,
  tlSearchVariantsFor,
} from "~/lib/raid-videos/tl-search.server";
import {
  fetchYoutubeUploadsPlaylists,
  fetchYoutubeVideoDetails,
  listYoutubeUploads,
  RaidVideoYoutubeError,
  requireYoutubeApiKey,
  searchYoutubeVideos,
  YOUTUBE_PAGE_SIZE,
  YOUTUBE_SEARCH_PAGE_UNITS,
  type YoutubeVideoDetails,
} from "~/lib/raid-videos/youtube.server";
import { getAllRaidSchedules, type RaidScheduleListItem } from "~/models/raid";

// The daily raid video collection (coordinator decisions/mollulog-video-pipeline.md). A run starts at most once a day
// and moves forward a bounded amount of work on each 10-minute cron tick, saving its progress, until every step is
// done. A failed tick leaves the run open, so the next tick retries from the saved progress.

const COLLECTION_WINDOW_SECONDS = 24 * 60 * 60;
const COLLECTION_MARKER_KEY = cacheKey("source", "cron-raid-video-collection", 1, cacheQuery({ name: "raid-videos" }));

/**
 * New work starts only this long after the tick starts; one unit of work (a search page, a message batch submitted
 * or read back) takes at most about 25s more.
 */
const TICK_WORK_BUDGET_MS = 15_000;
export const SEARCH_UNITS_PER_DAY = 3_000;
const SEARCH_OVERLAP_MS = 2 * 24 * 60 * 60 * 1000;
const FIRST_SEARCH_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;
const FIRST_UPLOADS_LOOKBACK_MS = 30 * 24 * 60 * 60 * 1000;
const UPLOADS_MAX_PAGES = 4;
/** ranks cmd/backfill BACKFILL_MONTHS. */
const TL_SEARCH_MONTHS = 6;
const MOCK_TITLE_PATTERN = /模擬|모의/;
const COLLECTED_RAID_TYPES = new Set(["total_assault", "elimination"]);
/**
 * Videos one message batch carries: 20 classification requests, or 50 description parties requests. A batch body stays
 * at a few MB, and one tick submits two or three batches.
 */
const CLASSIFY_VIDEOS_PER_BATCH = 500;
const DESCRIPTION_PARTIES_VIDEOS_PER_BATCH = 250;
/**
 * Submissions of one request, the first included, before a server error, expiry, cancellation or an output that does
 * not parse fails the request for good. Its videos wait for the next run, and the run ends as failed.
 */
export const MESSAGE_BATCH_MAX_ATTEMPTS = 3;

/** The prompt version of classify batches submitted before batches recorded theirs (2026-12-12). */
const PRE_VERSIONED_CLASSIFY_BATCH_PROMPT_VERSION = "title-description-2026-12-v2";

type CollectionEnv = Env;

export type RaidVideoCollectionOptions = {
  ctx?: ExecutionContext;
  /** Milliseconds clock; tests replace it. */
  now?: () => number;
};

export type RaidVideoCollectionTickResult =
  | { status: "skipped" }
  | { status: "in_progress"; runId: number; step: RaidVideoCollectionProgress["step"] }
  | { status: "completed"; runId: number }
  | { status: "superseded"; runId: number };

/** Another tick saved the run after this one read it; this tick stops without saving over it. */
class SupersededTickError extends Error {
  constructor(readonly runId: number) {
    super(`Raid video collection run ${runId} was saved by another tick`);
  }
}

export function initialRaidVideoCollectionProgress(): RaidVideoCollectionProgress {
  return {
    step: "search",
    searchUnits: 0,
    searchedUntil: {},
    searchedQueries: [],
    searchResume: null,
    checkedChannelIds: [],
    pending: null,
    tlSearchDone: [],
    tlSearchPending: [],
    tlSearchBlocked: null,
    classifyCandidates: [],
    batches: initialBatchProgress(),
  };
}

function initialBatchProgress(): RaidVideoBatchProgress {
  return {
    inFlight: [],
    resubmit: [],
    classifyAfterId: null,
    classifyListed: false,
    descriptionPartiesAfterId: null,
    descriptionPartiesListed: false,
    usage: emptyUsage(),
    youtubeDetailsBlocked: null,
  };
}

class Tick {
  readonly startedAtMs: number;
  private bosses: RaidVideoBoss[] | null = null;
  private students: RaidVideoStudentName[] | null = null;
  private jpSchedules: RaidScheduleListItem[] | null = null;
  private glSchedules: RaidScheduleListItem[] | null = null;
  private youtubeApiKey: string | null = null;
  /** The run's progress as last read or saved by this tick; a save applies only over it. */
  private storedProgress: string;

  constructor(
    readonly env: CollectionEnv,
    readonly run: RaidVideoCollectionRun,
    readonly options: RaidVideoCollectionOptions,
  ) {
    this.startedAtMs = this.nowMs();
    this.storedProgress = JSON.stringify(run.progress);
  }

  get progress() {
    return this.run.progress;
  }

  /** The run's message batch state; a run started before message batches gets it on first use. */
  batches(): RaidVideoBatchProgress {
    this.progress.batches ??= initialBatchProgress();
    return this.progress.batches;
  }

  /** Whether a message batch request of the run failed for good. */
  hasBatchFailures() {
    return (this.batches().failures?.length ?? 0) > 0;
  }

  classifyCandidates(): RaidVideoClassifyCandidate[] {
    this.progress.classifyCandidates ??= [];
    return this.progress.classifyCandidates;
  }

  logger() {
    return getLogger(this.env, this.options.ctx, { job: "collectRaidVideos" });
  }

  nowMs() {
    return this.options.now?.() ?? Date.now();
  }

  nowIso() {
    return new Date(this.nowMs()).toISOString();
  }

  hasTime() {
    return this.nowMs() - this.startedAtMs < TICK_WORK_BUDGET_MS;
  }

  db() {
    return { ctx: this.options.ctx };
  }

  /** Throws {@link SupersededTickError} when another tick saved this run after this one read it. */
  async save(completedAt: string | null = null) {
    if (!(await this.trySave(completedAt))) throw new SupersededTickError(this.run.id);
  }

  /** Keeps the block even when this tick lost to another one, so no later tick of the run asks TL Search again. */
  async saveTlSearchBlock(block: NonNullable<RaidVideoCollectionProgress["tlSearchBlocked"]>) {
    this.progress.tlSearchBlocked = block;
    if (await this.trySave(null)) return;
    await saveRaidVideoTlSearchBlock(this.env, this.run.id, block, this.db());
    throw new SupersededTickError(this.run.id);
  }

  private async trySave(completedAt: string | null) {
    const progress = JSON.stringify(this.progress);
    const saved = await saveRaidVideoCollectionProgress(
      this.env,
      this.run.id,
      this.storedProgress,
      this.progress,
      completedAt,
      this.db(),
    );
    if (saved) this.storedProgress = progress;
    return saved;
  }

  youtubeKey() {
    this.youtubeApiKey ??= requireYoutubeApiKey(this.env);
    return this.youtubeApiKey;
  }

  async schedules(region: "jp" | "gl") {
    if (region === "jp") {
      this.jpSchedules ??= await getAllRaidSchedules(this.env, false, { region: "jp" });
      return this.jpSchedules;
    }
    this.glSchedules ??= await getAllRaidSchedules(this.env, false, { region: "gl" });
    return this.glSchedules;
  }

  /** Every boss of a JP or Korean-server raid schedule, for the classifier's boss list. */
  async classifierBosses(): Promise<RaidVideoBoss[]> {
    if (this.bosses) return this.bosses;
    const byUid = new Map<string, RaidVideoBoss>();
    for (const schedule of [...(await this.schedules("jp")), ...(await this.schedules("gl"))]) {
      if (schedule.raidType === "allied") continue;
      const boss = schedule.raidBoss;
      if (!boss?.uid || byUid.has(boss.uid)) continue;
      const nameJa = boss.nameJa ?? "";
      byUid.set(boss.uid, { uid: boss.uid, name: boss.name ?? nameJa, nameJa });
    }
    this.bosses = [...byUid.values()];
    return this.bosses;
  }

  async studentNames(): Promise<RaidVideoStudentName[]> {
    this.students ??= await fetchRaidVideoStudentNames();
    return this.students;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Candidates from search and channel uploads

/** Queues new videos for the classify step, once each, keeping the first query or channel that found them. */
function queueCandidates(tick: Tick, origin: RaidVideoCandidateOrigin, candidates: RaidVideoSearchCandidate[]) {
  const queue = tick.classifyCandidates();
  const queued = new Set(queue.map((candidate) => candidate.youtubeId));
  for (const candidate of candidates) {
    if (queued.has(candidate.youtubeId)) continue;
    queued.add(candidate.youtubeId);
    queue.push({
      ...candidate,
      source: origin.kind === "search" ? "youtube_search" : "youtube_channel",
      searchQuery: origin.kind === "search" ? origin.query : null,
    });
  }
}

async function finishPending(tick: Tick, origin: RaidVideoCandidateOrigin) {
  if (origin.kind === "search") {
    if (origin.nextPageToken) {
      // The tick's time ran out between pages: the next tick reads the query on from this page.
      tick.progress.searchResume = { query: origin.query, pageToken: origin.nextPageToken };
    } else {
      // A query the day's units cut short keeps its "searched until" time, so the next run covers what it missed.
      if (origin.complete) tick.progress.searchedUntil[origin.query] = tick.run.startedAt;
      tick.progress.searchedQueries.push(origin.query);
      tick.progress.searchResume = null;
    }
  } else {
    await updateRaidVideoChannelUploads(
      tick.env,
      origin.channelRowId,
      { uploadsPlaylistId: origin.playlistId, uploadsCheckedUntil: tick.run.startedAt },
      tick.db(),
    );
    tick.progress.checkedChannelIds.push(origin.channelRowId);
  }
  tick.progress.pending = null;
  await tick.save();
}

function detailsFill(detail: YoutubeVideoDetails) {
  return {
    youtubeId: detail.youtubeId,
    description: detail.description,
    channelId: detail.channelId,
    channelTitle: detail.channelTitle,
  };
}

/**
 * Fills YouTube's details into stored videos found again without a description, so the classify and description
 * party steps read them.
 */
async function fillStoredDetails(tick: Tick, youtubeIds: string[]) {
  const details = await fetchYoutubeVideoDetails(tick.youtubeKey(), youtubeIds);
  await fillRaidVideoDetails(tick.env, [...details.values()].map(detailsFill), tick.db());
}

/**
 * Queues the read query's or channel's new videos for the classify step, which sends them in a message batch, and
 * fills its stored videos' details. Returns true when nothing of it is left.
 */
async function drainPending(tick: Tick): Promise<boolean> {
  const pending = tick.progress.pending;
  if (!pending) return true;
  if (pending.candidates.length > 0) {
    // Runs started before message batches may hold candidates here.
    queueCandidates(tick, pending.origin, pending.candidates);
    pending.candidates = [];
    await tick.save();
  }
  while (pending.refill.length > 0) {
    if (!tick.hasTime()) return false;
    const batch = pending.refill.slice(0, YOUTUBE_PAGE_SIZE);
    await fillStoredDetails(tick, batch);
    pending.refill = pending.refill.slice(batch.length);
    await tick.save();
  }
  await finishPending(tick, pending.origin);
  return true;
}

/** New videos to classify (not stored, not already queued), and stored videos without a description to fill. */
async function sortCandidates(tick: Tick, candidates: RaidVideoSearchCandidate[]) {
  const queued = new Set(tick.classifyCandidates().map((candidate) => candidate.youtubeId));
  const unique = [
    ...new Map(
      candidates
        .filter((candidate) => !queued.has(candidate.youtubeId))
        .map((candidate) => [candidate.youtubeId, candidate]),
    ).values(),
  ];
  const stored = await findStoredRaidVideos(
    tick.env,
    unique.map((candidate) => candidate.youtubeId),
    tick.db(),
  );
  return {
    candidates: unique.filter((candidate) => !stored.has(candidate.youtubeId)),
    refill: unique.flatMap((candidate) =>
      stored.get(candidate.youtubeId)?.hasDescription === false ? [candidate.youtubeId] : [],
    ),
  };
}

function lookbackStart(checkedUntil: string | null, runStartedAt: string, firstLookbackMs: number) {
  const base = checkedUntil ? Date.parse(checkedUntil) - SEARCH_OVERLAP_MS : Date.parse(runStartedAt) - firstLookbackMs;
  return new Date(base).toISOString().replace(/\.\d{3}Z$/, "Z");
}

// ---------------------------------------------------------------------------------------------------------------------
// Steps

async function runSearchStep(tick: Tick): Promise<boolean> {
  if (!(await drainPending(tick))) return false;
  for (const query of RAID_VIDEO_SEARCH_QUERIES) {
    if (tick.progress.searchedQueries.includes(query)) continue;
    if (!tick.hasTime()) return false;

    const publishedAfter = lookbackStart(
      tick.progress.searchedUntil[query] ?? null,
      tick.run.startedAt,
      FIRST_SEARCH_LOOKBACK_MS,
    );
    const resume = tick.progress.searchResume;
    const candidates: RaidVideoSearchCandidate[] = [];
    let pageToken = resume?.query === query ? resume.pageToken : undefined;
    let complete = true;
    let nextPageToken: string | null = null;
    for (let page = 0; ; page += 1) {
      if (tick.progress.searchUnits + YOUTUBE_SEARCH_PAGE_UNITS > SEARCH_UNITS_PER_DAY) {
        complete = false;
        break;
      }
      // Each page needs time left in the tick; past the first, an exhausted budget hands the page to the next tick.
      if (page > 0 && !tick.hasTime()) {
        nextPageToken = pageToken ?? null;
        break;
      }
      // Count the page before it is spent, so a tick that fails after the request still counts it.
      tick.progress.searchUnits += YOUTUBE_SEARCH_PAGE_UNITS;
      await tick.save();
      const result = await searchYoutubeVideos(tick.youtubeKey(), { query, publishedAfter, pageToken });
      candidates.push(...result.candidates);
      if (!result.nextPageToken) break;
      pageToken = result.nextPageToken;
    }

    tick.progress.pending = {
      origin: { kind: "search", query, complete, nextPageToken },
      ...(await sortCandidates(tick, candidates)),
    };
    await tick.save();
    if (!(await drainPending(tick))) return false;
    // The query stopped between pages for time; the next tick reads it on.
    if (tick.progress.searchResume) return false;
  }
  return true;
}

async function runChannelsStep(tick: Tick): Promise<boolean> {
  if (!(await drainPending(tick))) return false;
  const channels = (await listRaidVideoChannels(tick.env, tick.db())).filter(
    (channel) => !tick.progress.checkedChannelIds.includes(channel.id),
  );
  if (channels.length === 0) return true;

  const missingPlaylists = channels.filter((channel) => !channel.uploadsPlaylistId).map((channel) => channel.channelId);
  const playlists =
    missingPlaylists.length > 0 ? await fetchYoutubeUploadsPlaylists(tick.youtubeKey(), missingPlaylists) : new Map();

  for (const channel of channels) {
    if (!tick.hasTime()) return false;
    const playlistId = channel.uploadsPlaylistId ?? playlists.get(channel.channelId);
    if (!playlistId) {
      // YouTube no longer has the channel: nothing to read today.
      tick.progress.checkedChannelIds.push(channel.id);
      await tick.save();
      continue;
    }
    const uploads = await listYoutubeUploads(tick.youtubeKey(), {
      playlistId,
      channelId: channel.channelId,
      since: lookbackStart(channel.uploadsCheckedUntil, tick.run.startedAt, FIRST_UPLOADS_LOOKBACK_MS),
      maxPages: UPLOADS_MAX_PAGES,
    });
    tick.progress.pending = {
      origin: { kind: "channel", channelRowId: channel.id, playlistId },
      ...(await sortCandidates(tick, uploads)),
    };
    await tick.save();
    if (!(await drainPending(tick))) return false;
  }
  return true;
}

/**
 * ranks cmd/backfill groupBackfillBosses over FetchRecentBosses: bosses of JP and Korean-server schedules (not allied)
 * that overlap the last six months and have started, one entry per boss with its earliest start. A boss with both
 * total assault and elimination schedules searches with raid type "". Unlimit bosses are left out: MolluLog keeps
 * total assault and elimination videos only.
 */
export function tlSearchBossesFromSchedules(schedules: RaidScheduleListItem[], nowMs: number): TlSearchBoss[] {
  const since = new Date(nowMs);
  since.setUTCMonth(since.getUTCMonth() - TL_SEARCH_MONTHS);
  const byUid = new Map<string, { boss: TlSearchBoss; raidTypes: Set<string> }>();
  for (const schedule of schedules) {
    if (schedule.raidType === "allied" || !schedule.startAt || !schedule.endAt) continue;
    const startsAt = Date.parse(schedule.startAt);
    if (Date.parse(schedule.endAt) < since.getTime() || startsAt > nowMs) continue;
    const uid = schedule.raidBoss?.uid;
    const nameJa = schedule.raidBoss?.nameJa;
    if (!uid || !nameJa) continue;
    const entry = byUid.get(uid);
    if (!entry) {
      byUid.set(uid, {
        boss: { uid, nameJa, raidType: schedule.raidType, terrain: null, startsAt: schedule.startAt },
        raidTypes: new Set([schedule.raidType]),
      });
      continue;
    }
    entry.raidTypes.add(schedule.raidType);
    if (startsAt < Date.parse(entry.boss.startsAt)) entry.boss.startsAt = schedule.startAt;
  }
  const bosses: TlSearchBoss[] = [];
  for (const { boss, raidTypes } of byUid.values()) {
    if (raidTypes.has("total_assault") && raidTypes.has("elimination")) boss.raidType = "";
    if (boss.raidType !== "" && !COLLECTED_RAID_TYPES.has(boss.raidType)) continue;
    bosses.push(boss);
  }
  return bosses.sort((a, b) => a.uid.localeCompare(b.uid));
}

/**
 * The raid type of the JP season a video belongs to: the latest JP schedule of the boss that started at or before the
 * video and less than a month before it (ranks resolveMatchSeasons). Null outside every season window.
 */
export function jpSeasonRaidType(
  jpSchedules: RaidScheduleListItem[],
  bossUid: string,
  publishedAt: string,
): string | null {
  const published = Date.parse(publishedAt);
  let latest: { startsAt: number; raidType: string } | null = null;
  for (const schedule of jpSchedules) {
    if (schedule.raidBoss?.uid !== bossUid || !schedule.startAt) continue;
    const startsAt = Date.parse(schedule.startAt);
    const windowEnd = new Date(startsAt);
    windowEnd.setUTCMonth(windowEnd.getUTCMonth() + 1);
    if (startsAt > published || published >= windowEnd.getTime()) continue;
    if (!latest || startsAt > latest.startsAt) latest = { startsAt, raidType: schedule.raidType };
  }
  return latest?.raidType ?? null;
}

function tlSearchNewVideo(
  boss: TlSearchBoss,
  raidType: string,
  video: TlSearchVideo,
  detail: YoutubeVideoDetails,
  parties: string[][] | null,
): NewRaidVideo {
  return {
    youtubeId: video.youtubeId,
    title: detail.title || video.title,
    description: detail.description,
    channelId: detail.channelId || null,
    channelTitle: detail.channelTitle,
    thumbnailUrl: video.thumbnailUrl || detail.thumbnailUrl,
    publishedAt: detail.publishedAt,
    raidType,
    boss: boss.uid,
    defenseType: video.defenseType || "unknown",
    terrain: null,
    score: null,
    approximateScore: null,
    // Until the title is classified, as in the copy from ranks.
    isMock: MOCK_TITLE_PATTERN.test(detail.title || video.title),
    source: "tl_search",
    searchQuery: video.searchQuery,
    classification: null,
    classifiedAt: null,
    tlSearchParties: parties,
  };
}

async function storeTlSearchVideos(tick: Tick, boss: TlSearchBoss, videos: TlSearchVideo[]) {
  if (videos.length === 0) return;
  const details = await fetchYoutubeVideoDetails(
    tick.youtubeKey(),
    videos.map((video) => video.youtubeId),
  );
  const jpSchedules = await tick.schedules("jp");
  const uidByJaName = buildUidByJaName(await tick.studentNames());
  const rows: NewRaidVideo[] = [];
  for (const video of videos) {
    const detail = details.get(video.youtubeId);
    if (!detail) continue;
    const raidType = boss.raidType || jpSeasonRaidType(jpSchedules, boss.uid, detail.publishedAt);
    // A video of a boss with both raid types and outside every JP season window has no raid type to show under.
    if (!raidType || !COLLECTED_RAID_TYPES.has(raidType)) continue;
    rows.push(
      tlSearchNewVideo(boss, raidType, video, detail, resolveTlSearchFormations(video.formations, uidByJaName)),
    );
  }
  await upsertRaidVideos(tick.env, rows, tick.db());
}

/** Stores TL Search results already read, so a failed videos.list call never sends TL Search the same request again. */
async function drainTlSearchPending(tick: Tick): Promise<boolean> {
  while (tick.progress.tlSearchPending.length > 0) {
    if (!tick.hasTime()) return false;
    const [pending] = tick.progress.tlSearchPending;
    await storeTlSearchVideos(tick, pending.boss, pending.videos);
    tick.progress.tlSearchPending = tick.progress.tlSearchPending.slice(1);
    await tick.save();
  }
  return true;
}

function logTlSearchBlocked(tick: Tick) {
  getLogger(tick.env, tick.options.ctx, { job: "collectRaidVideos" }).error(
    "TL Search answered 403/429; this run sends it nothing more and the next day's run tries again",
    { runId: tick.run.id, ...tick.progress.tlSearchBlocked },
  );
}

async function runTlSearchStep(tick: Tick): Promise<boolean> {
  if (!(await drainTlSearchPending(tick))) return false;
  if (tick.progress.tlSearchBlocked) {
    logTlSearchBlocked(tick);
    return true;
  }
  const schedules = [...(await tick.schedules("jp")), ...(await tick.schedules("gl"))];
  const failures: string[] = [];
  bosses: for (const boss of tlSearchBossesFromSchedules(schedules, tick.nowMs())) {
    for (const variant of tlSearchVariantsFor(boss.raidType)) {
      const key: RaidVideoTlSearchVariantKey = `${boss.uid}:${variant.armorId}`;
      if (tick.progress.tlSearchDone.includes(key)) continue;
      if (!tick.hasTime()) {
        if (failures.length > 0) throw new TlSearchError(`TL Search failed: ${failures.join("; ")}`);
        return false;
      }
      let found: TlSearchVideo[];
      try {
        found = await fetchTlSearchVariant(boss, variant);
      } catch (error) {
        // No retry: the request counts as done for this run whatever the answer was.
        tick.progress.tlSearchDone.push(key);
        const status = error instanceof TlSearchError ? error.status : undefined;
        const message = error instanceof Error ? error.message : String(error);
        if (isTlSearchBlockStatus(status)) {
          // The rest of this run sends TL Search nothing; the next day's run tries again.
          await tick.saveTlSearchBlock({ status: status!, message, at: tick.nowIso() });
          logTlSearchBlocked(tick);
          break bosses;
        }
        failures.push(`${key}: ${message}`);
        await tick.save();
        continue;
      }
      const merged = new Map<string, TlSearchVideo>();
      for (const video of found) {
        const existing = merged.get(video.youtubeId);
        merged.set(video.youtubeId, existing ? mergeTlSearchVideo(existing, video) : video);
      }
      // Saved before YouTube is asked for details, so the request is never repeated.
      if (merged.size > 0) tick.progress.tlSearchPending.push({ boss, videos: [...merged.values()] });
      tick.progress.tlSearchDone.push(key);
      await tick.save();
      if (!(await drainTlSearchPending(tick))) {
        if (failures.length > 0) throw new TlSearchError(`TL Search failed: ${failures.join("; ")}`);
        return false;
      }
    }
  }
  if (failures.length > 0) {
    tick.progress.step = "classify";
    await tick.save();
    throw new TlSearchError(`TL Search failed: ${failures.join("; ")}`);
  }
  return true;
}

// ---------------------------------------------------------------------------------------------------------------------
// Message batches (classify and description parties)
//
// A batch step submits its work as message batches and reads each one back once it has ended, matching results to
// videos by custom_id. The step, and with it the run, stays open while any of its batches is in flight. A submission
// changes the run's progress (cursor, resubmit queue, candidates' details) only in the save that records its batch id.
// A request that fails for good is recorded and the rest of its batch is stored. The run goes on with every other
// video and every later step, and ends as failed; the next day's run picks the failed videos up again (stored ones
// from the table, new ones carried over from this run's candidates).

type BatchRequestDraft = Omit<RaidVideoBatchRequest, "customId"> & {
  params: MessageBatchRequest["params"];
};

/** What one submission takes from the run's progress, applied only in the save that records its batch. */
type SubmissionPlan = {
  drafts: BatchRequestDraft[];
  /** Entries of `batches.resubmit` this submission sends again (or leaves for the next run, see storedItems). */
  resubmits: RaidVideoBatchProgress["resubmit"];
  /** The stored videos' cursor after this submission, or null when it read none. */
  cursor: { afterId: number | null; listed: boolean } | null;
  /** YouTube's details of new candidates, read for this submission. */
  candidateDetails: Map<string, RaidVideoCandidateDetails>;
  /** New candidates YouTube no longer returns: dropped, as before classification. */
  gone: Set<string>;
};

function emptyPlan(): SubmissionPlan {
  return { drafts: [], resubmits: [], cursor: null, candidateDetails: new Map(), gone: new Set() };
}

const TASK_LABELS: Record<RaidVideoBatchTask, string> = {
  classify: "classification",
  description_parties: "description parties",
};

/** The task's videos in flight, waiting to be sent again, or whose request failed for good in this run. */
function plannedYoutubeIds(tick: Tick, task: RaidVideoBatchTask): Set<string> {
  const batches = tick.batches();
  return new Set([
    ...batches.inFlight
      .filter((batch) => batch.task === task)
      .flatMap((batch) => batch.requests.flatMap((r) => r.youtubeIds)),
    ...batches.resubmit.filter((request) => request.task === task).flatMap((request) => request.youtubeIds),
    ...(batches.failures ?? []).filter((failure) => failure.task === task).flatMap((failure) => failure.youtubeIds),
  ]);
}

/**
 * Submits the plan's batch, if it has requests, and applies the plan to the run's progress in the save that records
 * the batch id. Returns false when the plan changes nothing.
 */
async function commitSubmission(tick: Tick, task: RaidVideoBatchTask, plan: SubmissionPlan): Promise<boolean> {
  if (plan.drafts.length === 0 && plan.resubmits.length === 0 && !plan.cursor && plan.gone.size === 0) return false;
  const batches = tick.batches();
  let batch: RaidVideoMessageBatch | null = null;
  if (plan.drafts.length > 0) {
    const requests: RaidVideoBatchRequest[] = plan.drafts.map((draft, index) => ({
      customId: `${task === "classify" ? "c" : "d"}${index}`,
      youtubeIds: draft.youtubeIds,
      attempt: draft.attempt,
      youtubeMissing: draft.youtubeMissing,
    }));
    const created = await createMessageBatch(
      tick.env,
      plan.drafts.map((draft, index) => ({ customId: requests[index]!.customId, params: draft.params })),
    );
    batch = {
      id: created.id,
      task,
      submittedAt: tick.nowIso(),
      requests,
      ...(task === "classify" ? { promptVersion: CLASSIFICATION_PROMPT_VERSION } : {}),
    };
    batches.inFlight.push(batch);
  }
  const taken = new Set(plan.resubmits);
  batches.resubmit = batches.resubmit.filter((request) => !taken.has(request));
  if (plan.cursor && task === "classify") {
    batches.classifyAfterId = plan.cursor.afterId;
    batches.classifyListed = plan.cursor.listed;
  } else if (plan.cursor) {
    batches.descriptionPartiesAfterId = plan.cursor.afterId;
    batches.descriptionPartiesListed = plan.cursor.listed;
  }
  if (plan.candidateDetails.size > 0 || plan.gone.size > 0) {
    tick.progress.classifyCandidates = tick.classifyCandidates().flatMap((candidate) => {
      if (plan.gone.has(candidate.youtubeId)) return [];
      const details = plan.candidateDetails.get(candidate.youtubeId);
      return [details ? { ...candidate, details } : candidate];
    });
  }
  await tick.save();
  if (batch) {
    tick.logger().info("Raid video message batch submitted", {
      runId: tick.run.id,
      batchId: batch.id,
      task,
      requests: batch.requests.length,
      videos: batch.requests.reduce((sum, request) => sum + request.youtubeIds.length, 0),
    });
  }
  if (plan.gone.size > 0) {
    tick.logger().warn("Raid video candidates dropped before classification: no longer on YouTube", {
      runId: tick.run.id,
      count: plan.gone.size,
    });
  }
  return true;
}

/**
 * YouTube's details for `youtubeIds`, or null after videos.list answered 403/429 (quota). The run then asks it
 * nothing more; only the block is saved here, never part of a submission still being prepared.
 */
async function fetchDetailsForBatch(
  tick: Tick,
  youtubeIds: string[],
): Promise<Map<string, YoutubeVideoDetails> | null> {
  const batches = tick.batches();
  if (batches.youtubeDetailsBlocked) return null;
  if (youtubeIds.length === 0) return new Map();
  try {
    return await fetchYoutubeVideoDetails(tick.youtubeKey(), youtubeIds);
  } catch (error) {
    if (!(error instanceof RaidVideoYoutubeError) || (error.status !== 403 && error.status !== 429)) throw error;
    batches.youtubeDetailsBlocked = { status: error.status, message: error.message, at: tick.nowIso() };
    await tick.save();
    tick
      .logger()
      .error("YouTube videos.list answered 403/429; this run classifies only videos it has descriptions for", {
        runId: tick.run.id,
        ...batches.youtubeDetailsBlocked,
      });
    return null;
  }
}

/** The task's requests to send again, about `maxVideos` videos' worth (at least one request), oldest first. */
function pickResubmits(tick: Tick, task: RaidVideoBatchTask, maxVideos: number) {
  const picked: RaidVideoBatchProgress["resubmit"] = [];
  let videos = 0;
  for (const request of tick.batches().resubmit) {
    if (request.task !== task) continue;
    if (picked.length > 0 && videos + request.youtubeIds.length > maxVideos) break;
    picked.push(request);
    videos += request.youtubeIds.length;
  }
  return picked;
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let start = 0; start < items.length; start += size) chunks.push(items.slice(start, start + size));
  return chunks;
}

type ClassifyItem = ClassificationInput & { youtubeId: string; youtubeMissing: boolean };

function classifyDrafts(bosses: RaidVideoBoss[], items: ClassifyItem[], attempt: number): BatchRequestDraft[] {
  return chunk(items, CLASSIFICATION_VIDEOS_PER_REQUEST).map((group) => ({
    youtubeIds: group.map((item) => item.youtubeId),
    attempt,
    youtubeMissing: group.filter((item) => item.youtubeMissing).map((item) => item.youtubeId),
    params: classificationRequestParams(bosses, group),
  }));
}

function candidateDetails(
  detail: YoutubeVideoDetails,
  candidate: RaidVideoClassifyCandidate,
): RaidVideoCandidateDetails {
  return {
    title: detail.title || candidate.title,
    description: detail.description,
    channelId: detail.channelId || candidate.channelId,
    channelTitle: detail.channelTitle || candidate.channelTitle,
    thumbnailUrl: detail.thumbnailUrl || candidate.thumbnailUrl,
    publishedAt: detail.publishedAt,
  };
}

/**
 * One page (at most one videos.list call) of stored videos as classification items. One without a description gets
 * YouTube's details stored first, in one statement (only empty values are filled); one YouTube no longer returns is
 * classified from its title and marked. While videos.list is blocked, videos without a description are left for the
 * next run.
 */
async function storedItems(tick: Tick, rows: RaidVideoText[], missingBefore: Set<string>): Promise<ClassifyItem[]> {
  const undescribed = rows.filter((row) => row.description === null && !missingBefore.has(row.youtubeId));
  const details = await fetchDetailsForBatch(
    tick,
    undescribed.map((row) => row.youtubeId),
  );
  if (details && details.size > 0) {
    await fillRaidVideoDetails(tick.env, [...details.values()].map(detailsFill), tick.db());
  }
  return rows.flatMap((row): ClassifyItem[] => {
    if (row.description !== null) return [{ ...row, youtubeMissing: false }];
    if (missingBefore.has(row.youtubeId)) return [{ ...row, youtubeMissing: true }];
    if (!details) return [];
    const detail = details.get(row.youtubeId);
    return [
      detail
        ? { youtubeId: row.youtubeId, title: row.title, description: detail.description, youtubeMissing: false }
        : { youtubeId: row.youtubeId, title: row.title, description: null, youtubeMissing: true },
    ];
  });
}

/**
 * Candidates as classification items. One stored meanwhile (TL Search found it) is classified as a stored video and
 * stays queued, so the query that found it can add its channel. A new one is classified from YouTube's details, read
 * once and kept in the plan; while videos.list is blocked, one without them waits in the queue.
 */
async function candidateItems(
  tick: Tick,
  candidates: RaidVideoClassifyCandidate[],
  plan: SubmissionPlan,
): Promise<ClassifyItem[]> {
  if (candidates.length === 0) return [];
  const stored = await findStoredRaidVideos(
    tick.env,
    candidates.map((candidate) => candidate.youtubeId),
    tick.db(),
  );
  const storedIds = candidates.map((candidate) => candidate.youtubeId).filter((id) => stored.has(id));
  const storedRows =
    storedIds.length > 0 ? await findRaidVideoTexts(tick.env, storedIds, tick.db()) : ([] as RaidVideoText[]);
  const items = await storedItems(tick, storedRows, new Set());

  // YouTube's details a videos.list page at a time while the tick has time; candidates not read stay queued.
  const fresh = candidates.filter((candidate) => !stored.has(candidate.youtubeId));
  const unread = fresh.filter((candidate) => !candidate.details);
  const details = new Map<string, YoutubeVideoDetails>();
  const read = new Set<string>();
  for (const [index, page] of chunk(unread, YOUTUBE_PAGE_SIZE).entries()) {
    if (index > 0 && !tick.hasTime()) break;
    const pageIds = page.map((candidate) => candidate.youtubeId);
    const pageDetails = await fetchDetailsForBatch(tick, pageIds);
    if (!pageDetails) break;
    for (const id of pageIds) read.add(id);
    for (const [id, detail] of pageDetails) details.set(id, detail);
  }
  for (const candidate of fresh) {
    let known = candidate.details;
    if (!known && read.has(candidate.youtubeId)) {
      const detail = details.get(candidate.youtubeId);
      if (!detail) {
        plan.gone.add(candidate.youtubeId);
        continue;
      }
      known = candidateDetails(detail, candidate);
      plan.candidateDetails.set(candidate.youtubeId, known);
    }
    if (!known) continue;
    items.push({
      youtubeId: candidate.youtubeId,
      title: known.title,
      description: known.description,
      youtubeMissing: false,
    });
  }
  return items;
}

/** Plans and submits the next classification batch. Returns false when nothing is left to submit. */
async function submitClassifyBatch(tick: Tick): Promise<boolean> {
  const batches = tick.batches();
  const bosses = await tick.classifierBosses();
  const plan = emptyPlan();
  const queued = new Map(tick.classifyCandidates().map((candidate) => [candidate.youtubeId, candidate]));
  // A candidate whose request failed for good stays queued for the next run, not sent again in this one.
  const planned = plannedYoutubeIds(tick, "classify");
  let videos = 0;

  // Requests to send again, rebuilt from their videos, up to a batch's worth. A request is at most 25 videos, one
  // videos.list page.
  plan.resubmits = pickResubmits(tick, "classify", CLASSIFY_VIDEOS_PER_BATCH);
  for (const request of plan.resubmits) {
    const fromCandidates = await candidateItems(
      tick,
      request.youtubeIds.flatMap((id) => queued.get(id) ?? []),
      plan,
    );
    const rows = await findRaidVideoTexts(
      tick.env,
      request.youtubeIds.filter((id) => !queued.has(id)),
      tick.db(),
    );
    const items = [...fromCandidates, ...(await storedItems(tick, rows, new Set(request.youtubeMissing)))];
    plan.drafts.push(...classifyDrafts(bosses, items, request.attempt));
    videos += items.length;
  }

  // New videos from search and channel uploads; while videos.list is blocked, ones already read go first.
  const waiting = [...queued.values()]
    .filter((candidate) => !planned.has(candidate.youtubeId))
    .sort((a, b) => (batches.youtubeDetailsBlocked ? Number(!a.details) - Number(!b.details) : 0))
    .slice(0, Math.max(0, CLASSIFY_VIDEOS_PER_BATCH - videos));
  if (waiting.length > 0) {
    const items = await candidateItems(tick, waiting, plan);
    plan.drafts.push(...classifyDrafts(bosses, items, 1));
    videos += items.length;
  }
  for (const candidate of waiting) planned.add(candidate.youtubeId);

  // Stored videos without a current classification, in id order, a videos.list page at a time while the tick has
  // time; the cursor moves only past the pages read.
  if (!batches.classifyListed && videos < CLASSIFY_VIDEOS_PER_BATCH) {
    const rows = await listRaidVideosToClassify(
      tick.env,
      {
        afterId: batches.classifyAfterId ?? 0,
        promptVersion: CLASSIFICATION_PROMPT_VERSION,
        currentWithoutAuto: CLASSIFICATION_VERSIONS_CURRENT_WITHOUT_AUTO,
        limit: CLASSIFY_VIDEOS_PER_BATCH - videos,
      },
      tick.db(),
    );
    if (rows.length === 0) {
      plan.cursor = { afterId: batches.classifyAfterId, listed: true };
    } else {
      const items: ClassifyItem[] = [];
      let afterId: number | null = null;
      for (const page of chunk(rows, YOUTUBE_PAGE_SIZE)) {
        if (afterId !== null && !tick.hasTime()) break;
        items.push(
          ...(await storedItems(
            tick,
            page.filter((row) => !planned.has(row.youtubeId)),
            new Set(),
          )),
        );
        afterId = page[page.length - 1]!.id;
      }
      plan.drafts.push(...classifyDrafts(bosses, items, 1));
      plan.cursor = { afterId, listed: false };
    }
  }

  return commitSubmission(tick, "classify", plan);
}

/** Plans and submits the next description parties batch. Returns false when nothing is left to submit. */
async function submitDescriptionPartiesBatch(tick: Tick): Promise<boolean> {
  const batches = tick.batches();
  const students = await tick.studentNames();
  const plan = emptyPlan();
  let videos = 0;
  const draftsFor = (rows: RaidVideoText[], attempt: number) =>
    chunk(
      rows.map((row) => ({ youtubeId: row.youtubeId, title: row.title, description: row.description ?? "" })),
      DESCRIPTION_PARTIES_VIDEOS_PER_REQUEST,
    ).map((group) => ({
      youtubeIds: group.map((input) => input.youtubeId),
      attempt,
      youtubeMissing: [],
      params: descriptionPartiesRequestParams(students, group),
    }));

  plan.resubmits = pickResubmits(tick, "description_parties", DESCRIPTION_PARTIES_VIDEOS_PER_BATCH);
  for (const request of plan.resubmits) {
    const rows = await findRaidVideoTexts(tick.env, request.youtubeIds, tick.db());
    plan.drafts.push(...draftsFor(rows, request.attempt));
    videos += rows.length;
  }

  if (!batches.descriptionPartiesListed && videos < DESCRIPTION_PARTIES_VIDEOS_PER_BATCH) {
    const rows = await listRaidVideosForDescriptionParties(
      tick.env,
      { afterId: batches.descriptionPartiesAfterId ?? 0, limit: DESCRIPTION_PARTIES_VIDEOS_PER_BATCH - videos },
      tick.db(),
    );
    plan.cursor =
      rows.length === 0
        ? { afterId: batches.descriptionPartiesAfterId, listed: true }
        : { afterId: rows[rows.length - 1]!.id, listed: false };
    plan.drafts.push(...draftsFor(rows, 1));
  }

  return commitSubmission(tick, "description_parties", plan);
}

function batchFailure(
  batch: RaidVideoMessageBatch,
  request: RaidVideoBatchRequest,
  errorType: string,
  message: string,
): RaidVideoBatchFailure {
  return {
    batchId: batch.id,
    task: batch.task,
    customId: request.customId,
    youtubeIds: request.youtubeIds,
    errorType,
    message: message.slice(0, 300),
    attempt: request.attempt,
  };
}

/**
 * Sorts every result of an ended batch: parsed outputs to store; server errors, expired and canceled requests and
 * outputs that do not parse (such as a classification missing an item) to send again; and requests that failed for
 * good: rejected as invalid, missing, or out of attempts.
 */
function checkBatchResults<T>(
  batch: RaidVideoMessageBatch,
  results: Map<string, MessageBatchResult>,
  parse: (request: RaidVideoBatchRequest, parsed: Record<string, unknown>) => T,
) {
  const succeeded: Array<{ request: RaidVideoBatchRequest; value: T }> = [];
  const resubmit: RaidVideoBatchProgress["resubmit"] = [];
  const failures: RaidVideoBatchFailure[] = [];
  let usage = emptyUsage();
  for (const request of batch.requests) {
    const where = `message batch ${batch.id} request ${request.customId}`;
    const result = results.get(request.customId);
    if (!result) {
      failures.push(batchFailure(batch, request, "missing_result", `Anthropic returned no result for ${where}`));
      continue;
    }
    let errorType: string;
    let lastAttemptMessage: string;
    if (result.type === "succeeded") {
      usage = addUsage(usage, messageUsage(result.message));
      try {
        const parsed = parseStructuredResponse(result.message, `${TASK_LABELS[batch.task]} (${where})`);
        succeeded.push({ request, value: parse(request, parsed) });
        continue;
      } catch (error) {
        if (!(error instanceof RaidVideoAnthropicError)) throw error;
        errorType = "invalid_output";
        lastAttemptMessage = `${error.message} (${where}) after ${request.attempt} attempts`;
      }
    } else {
      errorType = result.type === "errored" ? result.errorType : result.type;
      const errorMessage = result.type === "errored" ? result.errorMessage : result.type;
      if (errorType === "invalid_request_error") {
        failures.push(
          batchFailure(batch, request, errorType, `Anthropic rejected ${where} as invalid: ${errorMessage}`),
        );
        continue;
      }
      lastAttemptMessage = `Anthropic ${where} ${errorMessage} after ${request.attempt} attempts`;
    }
    if (request.attempt >= MESSAGE_BATCH_MAX_ATTEMPTS) {
      failures.push(batchFailure(batch, request, errorType, lastAttemptMessage));
      continue;
    }
    resubmit.push({
      task: batch.task,
      youtubeIds: request.youtubeIds,
      attempt: request.attempt + 1,
      youtubeMissing: request.youtubeMissing,
    });
  }
  return { succeeded, resubmit, failures, usage };
}

/** Stores new videos whose classification joins the collection, from the details read at submission. */
async function storeNewCandidates(
  tick: Tick,
  classified: Array<{
    candidate: RaidVideoClassifyCandidate;
    classification: RaidVideoClassification;
    score: number | null;
    approximateScore: number | null;
  }>,
): Promise<Set<string>> {
  const kept = new Set<string>();
  const classifiedAt = tick.nowIso();
  const videos: NewRaidVideo[] = [];
  for (const { candidate, classification, score, approximateScore } of classified) {
    if (!isCollectedClassification(classification)) continue;
    const details = candidate.details;
    if (!details) {
      // Not expected: a new candidate is submitted only with its details.
      kept.add(candidate.youtubeId);
      continue;
    }
    videos.push({
      youtubeId: candidate.youtubeId,
      title: details.title,
      description: details.description,
      channelId: details.channelId,
      channelTitle: details.channelTitle,
      thumbnailUrl: details.thumbnailUrl,
      publishedAt: details.publishedAt,
      raidType: classification.raidType,
      boss: classification.boss,
      defenseType: defenseTypeFromClassification(classification),
      terrain: classification.terrain,
      score,
      approximateScore,
      isMock: classification.mock,
      source: candidate.source,
      searchQuery: candidate.searchQuery,
      classification,
      classifiedAt,
      tlSearchParties: null,
    });
  }
  await upsertRaidVideos(tick.env, videos, tick.db());
  if (kept.size > 0) {
    tick.logger().warn("Raid video candidates classified without YouTube details; kept for the run's end", {
      runId: tick.run.id,
      count: kept.size,
    });
  }
  return kept;
}

/**
 * A channel joins the known list once one of its videos found by search is a raid run or guide, whatever source
 * stored the video.
 */
async function addSearchChannels(
  tick: Tick,
  classified: Array<{ candidate: RaidVideoClassifyCandidate; classification: RaidVideoClassification }>,
) {
  const channels = new Map<string, { title: string; youtubeId: string; query: string }>();
  for (const { candidate, classification } of classified) {
    const channelId = candidate.details?.channelId || candidate.channelId;
    if (candidate.source !== "youtube_search" || !candidate.searchQuery || !channelId) continue;
    if (!isCollectedClassification(classification) || channels.has(channelId)) continue;
    channels.set(channelId, {
      title: candidate.details?.channelTitle || candidate.channelTitle,
      youtubeId: candidate.youtubeId,
      query: candidate.searchQuery,
    });
  }
  await addRaidVideoChannels(
    tick.env,
    [...channels].map(([channelId, { title, youtubeId, query }]) => ({
      channelId,
      title,
      foundBy: "search" as const,
      foundByQuery: query,
      foundByYoutubeId: youtubeId,
    })),
    tick.db(),
  );
}

/**
 * The stored row's update: the classification fills only empty values (see saveRaidVideoClassifications); the raid
 * type only from a type MolluLog collects. `score` is the classification's score as accepted by
 * acceptedClassificationScore, `approximateScore` its abbreviated score as approximateClassificationScore read it.
 */
export function classificationUpdate(
  youtubeId: string,
  classification: RaidVideoClassification,
  score: number | null,
  approximateScore: number | null = null,
): RaidVideoClassificationUpdate {
  const defenseType = defenseTypeFromClassification(classification);
  return {
    youtubeId,
    classification,
    raidType: COLLECTED_RAID_TYPES.has(classification.raidType) ? classification.raidType : null,
    isMock: classification.mock,
    score,
    approximateScore,
    terrain: classification.terrain,
    defenseType: defenseType === "unknown" ? null : defenseType,
  };
}

/**
 * The title and description of each classified video, as its score is checked against them: a stored video's from
 * the table, a new candidate's from the details read at submission.
 */
async function classifiedTexts(
  tick: Tick,
  youtubeIds: string[],
  queued: Map<string, RaidVideoClassifyCandidate>,
): Promise<Map<string, ClassificationInput>> {
  const texts = new Map<string, ClassificationInput>();
  for (const row of await findRaidVideoTexts(tick.env, youtubeIds, tick.db())) texts.set(row.youtubeId, row);
  for (const id of youtubeIds) {
    const details = queued.get(id)?.details;
    if (!texts.has(id) && details) texts.set(id, { title: details.title, description: details.description });
  }
  return texts;
}

async function storeClassifyResults(
  tick: Tick,
  batch: RaidVideoMessageBatch,
  results: Map<string, MessageBatchResult>,
) {
  const bossUids = new Set((await tick.classifierBosses()).map((boss) => boss.uid));
  // A batch sent before a prompt change is stored as the version it was sent with, so the next run picks it up again.
  const promptVersion = batch.promptVersion ?? PRE_VERSIONED_CLASSIFY_BATCH_PROMPT_VERSION;
  const checked = checkBatchResults(batch, results, (request, parsed) => {
    const missing = new Set(request.youtubeMissing);
    return parseClassifications(parsed, request.youtubeIds.length, bossUids).map((classification, index) => {
      const youtubeId = request.youtubeIds[index]!;
      const stored = { ...classification, promptVersion };
      return {
        youtubeId,
        classification: missing.has(youtubeId) ? { ...stored, youtubeMissing: true as const } : stored,
      };
    });
  });
  const queued = new Map(tick.classifyCandidates().map((candidate) => [candidate.youtubeId, candidate]));
  const answers = checked.succeeded.flatMap(({ value }) => value);
  const texts = await classifiedTexts(
    tick,
    answers.map(({ youtubeId }) => youtubeId),
    queued,
  );
  const classified = answers.map((answer) => {
    const text = texts.get(answer.youtubeId) ?? null;
    return {
      ...answer,
      score: acceptedClassificationScore(answer.classification, text),
      approximateScore: approximateClassificationScore(answer.classification, text),
    };
  });
  const rejected = classified.filter(
    ({ classification, score, approximateScore }) =>
      classification.score !== null && score === null && approximateScore === null,
  );
  if (rejected.length > 0) {
    tick.logger().info("Raid video classifier scores not taken", { runId: tick.run.id, count: rejected.length });
  }
  const candidateIds = classified.flatMap(({ youtubeId }) => (queued.has(youtubeId) ? [youtubeId] : []));
  // A candidate TL Search stored meanwhile is updated like any stored video.
  const stored = candidateIds.length > 0 ? await findStoredRaidVideos(tick.env, candidateIds, tick.db()) : new Map();
  await saveRaidVideoClassifications(
    tick.env,
    classified
      .filter(({ youtubeId }) => !queued.has(youtubeId) || stored.has(youtubeId))
      .map(({ youtubeId, classification, score, approximateScore }) =>
        classificationUpdate(youtubeId, classification, score, approximateScore),
      ),
    tick.nowIso(),
    tick.db(),
  );
  const ofCandidates = classified.flatMap(({ youtubeId, classification, score, approximateScore }) => {
    const candidate = queued.get(youtubeId);
    return candidate ? [{ candidate, classification, score, approximateScore }] : [];
  });
  const kept = await storeNewCandidates(
    tick,
    ofCandidates.filter(({ candidate }) => !stored.has(candidate.youtubeId)),
  );
  await addSearchChannels(
    tick,
    ofCandidates.filter(({ candidate }) => !kept.has(candidate.youtubeId)),
  );
  const done = new Set(classified.map(({ youtubeId }) => youtubeId).filter((id) => !kept.has(id)));
  tick.progress.classifyCandidates = tick.classifyCandidates().filter((candidate) => !done.has(candidate.youtubeId));
  return checked;
}

async function storeDescriptionPartiesResults(
  tick: Tick,
  batch: RaidVideoMessageBatch,
  results: Map<string, MessageBatchResult>,
) {
  const uidByJaName = buildUidByJaName(await tick.studentNames());
  const checked = checkBatchResults(batch, results, (request, parsed) =>
    parseDescriptionParties(
      parsed,
      request.youtubeIds.map((youtubeId) => ({ youtubeId, title: "", description: "" })),
      uidByJaName,
    ),
  );
  const answered: string[] = [];
  const found: Array<{ youtubeId: string; parties: RaidVideoPartyStudentUids }> = [];
  for (const { request, value } of checked.succeeded) {
    for (const [youtubeId, parties] of value) if (parties) found.push({ youtubeId, parties });
    // The answered videos are kept; only the ones the response left out go again, or fail for good.
    answered.push(...request.youtubeIds.filter((youtubeId) => value.has(youtubeId)));
    const missing = request.youtubeIds.filter((youtubeId) => !value.has(youtubeId));
    if (missing.length === 0) continue;
    if (request.attempt >= MESSAGE_BATCH_MAX_ATTEMPTS) {
      checked.failures.push(
        batchFailure(
          batch,
          { ...request, youtubeIds: missing },
          "invalid_output",
          `Anthropic description parties is missing ${missing.join(", ")} (message batch ${batch.id} request ${request.customId}) after ${request.attempt} attempts`,
        ),
      );
    } else {
      checked.resubmit.push({ task: batch.task, youtubeIds: missing, attempt: request.attempt + 1, youtubeMissing: [] });
    }
  }
  await saveRaidVideoDescriptionParties(
    tick.env,
    answered,
    found,
    tick.nowIso(),
    tick.db(),
  );
  // A partly answered request is counted by its resubmit or failure, not as a success.
  return {
    ...checked,
    succeeded: checked.succeeded.filter(({ request, value }) => request.youtubeIds.every((id) => value.has(id))),
  };
}

/** Reads back the task's ended batches. Returns false when the tick ran out of time first. */
async function collectEndedBatches(tick: Tick, task: RaidVideoBatchTask): Promise<boolean> {
  for (const batch of tick.batches().inFlight.filter((b) => b.task === task)) {
    if (!tick.hasTime()) return false;
    const status = await retrieveMessageBatch(tick.env, batch.id);
    if (status.processingStatus !== "ended") continue;
    if (!status.resultsUrl)
      throw new RaidVideoAnthropicError(`Anthropic message batch ${batch.id} ended without results`);
    const results = await fetchMessageBatchResults(tick.env, status.resultsUrl);
    const checked =
      task === "classify"
        ? await storeClassifyResults(tick, batch, results)
        : await storeDescriptionPartiesResults(tick, batch, results);
    const batches = tick.batches();
    batches.usage = addUsage(batches.usage, checked.usage);
    batches.resubmit.push(...checked.resubmit);
    if (checked.failures.length > 0) batches.failures = [...(batches.failures ?? []), ...checked.failures];
    batches.inFlight = batches.inFlight.filter((b) => b.id !== batch.id);
    await tick.save();
    tick.logger().info("Raid video message batch read", {
      runId: tick.run.id,
      batchId: batch.id,
      task,
      succeeded: checked.succeeded.length,
      resubmitted: checked.resubmit.length,
      failed: checked.failures.length,
      usage: checked.usage,
    });
    if (checked.failures.length > 0) {
      tick.logger().error("Raid video message batch requests failed for good; their videos wait for the next run", {
        runId: tick.run.id,
        batchId: batch.id,
        task,
        failures: checked.failures,
      });
    }
  }
  return true;
}

/**
 * One batch step: reads back what has ended, then submits what is left while the tick has time. Done once nothing is
 * left to submit and none of its batches is in flight; a request that failed for good stops neither.
 */
async function runBatchStep(
  tick: Tick,
  task: RaidVideoBatchTask,
  submitNext: (tick: Tick) => Promise<boolean>,
): Promise<boolean> {
  if (!(await collectEndedBatches(tick, task))) return false;
  const settled = () => !tick.batches().inFlight.some((batch) => batch.task === task);
  while (tick.hasTime()) {
    if (!(await submitNext(tick))) return settled();
  }
  return false;
}

async function runClassifyStep(tick: Tick): Promise<boolean> {
  return runBatchStep(tick, "classify", submitClassifyBatch);
}

async function runDescriptionPartiesStep(tick: Tick): Promise<boolean> {
  return runBatchStep(tick, "description_parties", submitDescriptionPartiesBatch);
}

/**
 * The one formation sent to ranks: TL Search's when there is one, else the description's. A description set with a
 * dropped party is not sent: ranks compares the whole formation with official entries (its season-wide hint needs no
 * score), so the parties left would match another clear made with fewer parties.
 */
export function rankMatchRequestVideo(video: RaidVideoToRankMatch): RankMatchRequestVideo {
  const tlSearch = video.sourceParties.find((set) => set.source === "tl_search")?.parties;
  const description = video.sourceParties.find((set) => set.source === "description")?.parties;
  const parties = tlSearch ?? (description?.every((party) => party.length > 0) ? description : undefined) ?? [];
  return {
    youtubeId: video.youtubeId,
    raidType: video.raidType,
    boss: video.boss,
    defenseType: video.defenseType,
    publishedAt: video.publishedAt,
    title: video.title,
    description: video.description,
    parties,
  };
}

async function runRankMatchStep(tick: Tick): Promise<boolean> {
  while (tick.hasTime()) {
    const videos = await listRaidVideosToRankMatch(tick.env, tick.run.startedAt, RANK_MATCH_BATCH_SIZE, tick.db());
    if (videos.length === 0) return true;
    const requests = videos.map(rankMatchRequestVideo);
    const requestable = requests.filter(isRankMatchRequestable);
    const answers = await requestRankMatches(requestable);
    const results: RaidVideoRankMatchResult[] = answers.map((answer) => ({
      youtubeId: answer.youtubeId,
      matchRaidType: answer.matchRaidType,
      matchSeason: answer.matchSeason,
      ranksLoaded: answer.ranksLoaded,
      rankMatch: answer.rankMatch,
      rankHint: answer.rankMatch ? null : answer.rankHint,
    }));
    // A video ranks would reject (a party with an unknown uid, an empty party) can never match: store it as final.
    const answered = new Set(results.map((result) => result.youtubeId));
    for (const request of requests) {
      if (answered.has(request.youtubeId)) continue;
      results.push({
        youtubeId: request.youtubeId,
        matchRaidType: null,
        matchSeason: null,
        ranksLoaded: null,
        rankMatch: null,
        rankHint: null,
      });
    }
    await saveRaidVideoRankMatches(tick.env, results, tick.nowIso(), tick.db());
  }
  return false;
}

const STEPS: Array<{
  step: Exclude<RaidVideoCollectionProgress["step"], "done" | "failed">;
  next: RaidVideoCollectionProgress["step"];
  run: (tick: Tick) => Promise<boolean>;
}> = [
  { step: "search", next: "channels", run: runSearchStep },
  { step: "channels", next: "tl_search", run: runChannelsStep },
  { step: "tl_search", next: "classify", run: runTlSearchStep },
  { step: "classify", next: "description_parties", run: runClassifyStep },
  { step: "description_parties", next: "rank_match", run: runDescriptionPartiesStep },
  { step: "rank_match", next: "done", run: runRankMatchStep },
];

/**
 * One cron tick of the daily collection. Missing YOUTUBE_API_KEY or Anthropic credentials fail before any work. Any
 * failure leaves the run open with its saved progress, except a message batch request that failed for good: the run
 * goes on through every step, then ends as failed (`step: "failed"`, completed) instead of done, and the tick that
 * completes it throws so the failure reaches monitoring. PostgreSQL decides whether a new run starts: none starts
 * while a run is open or within a day of the last start. The KV marker, set on completion and dated by the run's
 * start, only skips that check.
 */
export async function collectRaidVideos(
  env: CollectionEnv,
  options: RaidVideoCollectionOptions = {},
): Promise<RaidVideoCollectionTickResult> {
  requireYoutubeApiKey(env);
  requireAnthropicCredentials(env);

  const logger = getLogger(env, options.ctx, { job: "collectRaidVideos" });
  let run = await findOpenRaidVideoCollectionRun(env, { ctx: options.ctx });
  if (!run) {
    // KV only saves a database round trip; PostgreSQL decides whether the day's run may start.
    let fresh = false;
    try {
      fresh = await isKvCacheWindowFresh(env, COLLECTION_MARKER_KEY, COLLECTION_WINDOW_SECONDS);
    } catch (error) {
      logger.warn("Raid video collection marker could not be read; asking the database", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
    if (fresh) return { status: "skipped" };
    const startedAt = new Date(options.now?.() ?? Date.now()).toISOString();
    run = await startRaidVideoCollectionRun(
      env,
      startedAt,
      COLLECTION_WINDOW_SECONDS,
      initialRaidVideoCollectionProgress(),
      { ctx: options.ctx },
    );
    if (!run) return { status: "skipped" };
    const carried = run.progress.classifyCandidates?.filter((candidate) => candidate.carriedFromRunId !== undefined);
    if (carried && carried.length > 0) {
      logger.info("Raid video candidates carried over from the previous run", {
        runId: run.id,
        fromRunId: carried[0]!.carriedFromRunId,
        count: carried.length,
      });
    }
  }

  const tick = new Tick(env, run, options);
  try {
    for (const { step, next, run: runStep } of STEPS) {
      if (tick.progress.step !== step) continue;
      if (!(await runStep(tick))) {
        await tick.save();
        return { status: "in_progress", runId: run.id, step };
      }
      // Requests that failed for good leave their videos to the next day's run and mark the finished run as failed.
      tick.progress.step = next === "done" && tick.hasBatchFailures() ? "failed" : next;
      await tick.save();
    }

    await tick.save(tick.nowIso());
  } catch (error) {
    if (!(error instanceof SupersededTickError)) throw error;
    // Ticks overlapped: the later save stands and the next tick goes on from it.
    logger.warn("Raid video collection tick stopped; another tick saved the run first", { runId: run.id });
    return { status: "superseded", runId: run.id };
  }
  try {
    // Dated by the run's start, as PostgreSQL's one-a-day check is, so a long run does not push the next day back.
    await markKvCacheWindow(env, COLLECTION_MARKER_KEY, Date.parse(run.startedAt));
  } catch (error) {
    logger.warn("Raid video collection marker could not be written", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
  const batches = tick.batches();
  const unclassifiedCandidates = tick.classifyCandidates().length;
  if (unclassifiedCandidates > 0) {
    logger.warn("Raid video collection run ended with candidates left unclassified", {
      runId: run.id,
      count: unclassifiedCandidates,
      youtubeDetailsBlocked: batches.youtubeDetailsBlocked,
    });
  }
  if (tick.progress.step === "failed") {
    const failures = batches.failures ?? [];
    logger.error("Raid video collection run ended as failed", {
      runId: run.id,
      failures,
      anthropicUsage: batches.usage,
    });
    throw new RaidVideoAnthropicError(
      `Raid video collection run ${run.id} ended as failed: ${failures.length} message batch request(s) failed for good (${[
        ...new Set(failures.map((failure) => failure.errorType)),
      ].join(", ")})`,
    );
  }
  logger.info("Raid video collection run completed", {
    runId: run.id,
    searchUnits: tick.progress.searchUnits,
    tlSearchRequests: tick.progress.tlSearchDone.length,
    anthropicUsage: batches.usage,
  });
  return { status: "completed", runId: run.id };
}
