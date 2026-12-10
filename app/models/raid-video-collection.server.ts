import {
  addRaidVideoChannels,
  fillRaidVideoDetails,
  findOpenRaidVideoCollectionRun,
  findStoredRaidVideos,
  listRaidVideoChannels,
  listRaidVideosForDescriptionParties,
  listRaidVideosToClassify,
  listRaidVideosToRankMatch,
  type NewRaidVideo,
  type RaidVideoCollectionRun,
  type RaidVideoRankMatchResult,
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
  type RaidVideoCandidateOrigin,
  type RaidVideoCollectionProgress,
  type RaidVideoSearchCandidate,
  type RaidVideoTlSearchVariantKey,
} from "~/domain/raid-video";
import { cacheKey, cacheQuery, isKvCacheWindowFresh, markKvCacheWindow } from "~/lib/cache";
import { getLogger } from "~/lib/observability.server";
import { requireAnthropicApiKey } from "~/lib/raid-videos/anthropic.server";
import { fetchRaidVideoStudentNames } from "~/lib/raid-videos/baql.server";
import {
  buildUidByJaName,
  DESCRIPTION_PARTIES_BATCH_SIZE,
  extractDescriptionParties,
  type RaidVideoStudentName,
} from "~/lib/raid-videos/description-parties.server";
import {
  isRankMatchRequestable,
  RANK_MATCH_BATCH_SIZE,
  type RankMatchRequestVideo,
  requestRankMatches,
} from "~/lib/raid-videos/rank-match.server";
import {
  classifyRaidVideoTitles,
  defenseTypeFromClassification,
  isCollectedClassification,
  type RaidVideoBoss,
  TITLE_CLASSIFICATION_BATCH_SIZE,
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

/** New work starts only this long after the tick starts; one unit of work (a Haiku call) takes at most 25s more. */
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

  /** Every boss of a JP or Korean-server raid schedule, for the title classifier's boss list. */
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
// Storing classified YouTube videos

async function storeClassifiedCandidates(
  tick: Tick,
  origin: RaidVideoCandidateOrigin,
  batch: RaidVideoSearchCandidate[],
) {
  const classifications = await classifyRaidVideoTitles(
    tick.env,
    await tick.classifierBosses(),
    batch.map((c) => c.title),
  );
  const collected = batch
    .map((candidate, index) => ({ candidate, classification: classifications[index]! }))
    .filter(({ classification }) => isCollectedClassification(classification));
  if (collected.length === 0) return;

  const details = await fetchYoutubeVideoDetails(
    tick.youtubeKey(),
    collected.map(({ candidate }) => candidate.youtubeId),
  );
  const classifiedAt = tick.nowIso();
  const videos: NewRaidVideo[] = [];
  for (const { candidate, classification } of collected) {
    const detail = details.get(candidate.youtubeId);
    // A video YouTube no longer returns (deleted or made private since the search) is not stored.
    if (!detail) continue;
    videos.push({
      youtubeId: candidate.youtubeId,
      title: detail.title || candidate.title,
      description: detail.description,
      channelId: detail.channelId || candidate.channelId,
      channelTitle: detail.channelTitle || candidate.channelTitle,
      thumbnailUrl: detail.thumbnailUrl || candidate.thumbnailUrl,
      publishedAt: detail.publishedAt,
      raidType: classification.raidType,
      boss: classification.boss,
      defenseType: defenseTypeFromClassification(classification),
      terrain: classification.terrain,
      score: classification.score,
      isMock: classification.mock,
      source: origin.kind === "search" ? "youtube_search" : "youtube_channel",
      searchQuery: origin.kind === "search" ? origin.query : null,
      classification,
      classifiedAt,
      tlSearchParties: null,
    });
  }
  await upsertRaidVideos(tick.env, videos, tick.db());

  if (origin.kind === "search") {
    // A channel joins the known list once one of its videos is a raid run or guide.
    const channels = new Map<string, { title: string; youtubeId: string }>();
    for (const video of videos) {
      if (video.channelId && !channels.has(video.channelId)) {
        channels.set(video.channelId, { title: video.channelTitle, youtubeId: video.youtubeId });
      }
    }
    await addRaidVideoChannels(
      tick.env,
      [...channels].map(([channelId, { title, youtubeId }]) => ({
        channelId,
        title,
        foundBy: "search" as const,
        foundByQuery: origin.query,
        foundByYoutubeId: youtubeId,
      })),
      tick.db(),
    );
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

/**
 * Fills YouTube's details into stored videos found again without a description, so the description party step reads
 * them; their title classification stays as it is.
 */
async function fillStoredDetails(tick: Tick, youtubeIds: string[]) {
  const details = await fetchYoutubeVideoDetails(tick.youtubeKey(), youtubeIds);
  await fillRaidVideoDetails(
    tick.env,
    [...details.values()].map((detail) => ({
      youtubeId: detail.youtubeId,
      description: detail.description,
      channelId: detail.channelId,
      channelTitle: detail.channelTitle,
    })),
    tick.db(),
  );
}

/** Classifies waiting candidates a batch at a time. Returns true when none are left. */
async function drainPending(tick: Tick): Promise<boolean> {
  while (tick.progress.pending) {
    const pending = tick.progress.pending;
    if (pending.refill.length > 0) {
      if (!tick.hasTime()) return false;
      const batch = pending.refill.slice(0, YOUTUBE_PAGE_SIZE);
      await fillStoredDetails(tick, batch);
      pending.refill = pending.refill.slice(batch.length);
      await tick.save();
      continue;
    }
    if (pending.candidates.length === 0) {
      await finishPending(tick, pending.origin);
      return true;
    }
    if (!tick.hasTime()) return false;
    const batch = pending.candidates.slice(0, TITLE_CLASSIFICATION_BATCH_SIZE);
    await storeClassifiedCandidates(tick, pending.origin, batch);
    pending.candidates = pending.candidates.slice(batch.length);
    await tick.save();
  }
  return true;
}

/** New videos to classify, and stored videos without a description to fill from YouTube. */
async function sortCandidates(tick: Tick, candidates: RaidVideoSearchCandidate[]) {
  const unique = [...new Map(candidates.map((candidate) => [candidate.youtubeId, candidate])).values()];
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

async function runClassifyStep(tick: Tick): Promise<boolean> {
  while (tick.hasTime()) {
    const videos = await listRaidVideosToClassify(tick.env, TITLE_CLASSIFICATION_BATCH_SIZE, tick.db());
    if (videos.length === 0) return true;
    const classifications = await classifyRaidVideoTitles(
      tick.env,
      await tick.classifierBosses(),
      videos.map((video) => video.title),
    );
    await saveRaidVideoClassifications(
      tick.env,
      videos.map((video, index) => {
        const classification = classifications[index]!;
        const defenseType = defenseTypeFromClassification(classification);
        return {
          youtubeId: video.youtubeId,
          classification,
          isMock: classification.mock,
          score: classification.score,
          terrain: classification.terrain,
          defenseType: defenseType === "unknown" ? null : defenseType,
        };
      }),
      tick.nowIso(),
      tick.db(),
    );
  }
  return false;
}

async function runDescriptionPartiesStep(tick: Tick): Promise<boolean> {
  while (tick.hasTime()) {
    const videos = await listRaidVideosForDescriptionParties(tick.env, DESCRIPTION_PARTIES_BATCH_SIZE, tick.db());
    if (videos.length === 0) return true;
    const parties = await extractDescriptionParties(tick.env, await tick.studentNames(), videos);
    await saveRaidVideoDescriptionParties(
      tick.env,
      videos.map((video) => video.youtubeId),
      videos.flatMap((video) => {
        const found = parties.get(video.youtubeId);
        return found ? [{ youtubeId: video.youtubeId, parties: found }] : [];
      }),
      tick.nowIso(),
      tick.db(),
    );
  }
  return false;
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
  step: Exclude<RaidVideoCollectionProgress["step"], "done">;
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
 * One cron tick of the daily collection. Missing YOUTUBE_API_KEY or ANTHROPIC_API_KEY fails before any work. Any
 * failure leaves the run open with its saved progress. PostgreSQL decides whether a new run starts: none starts while
 * a run is open or within a day of the last start. The KV marker, set on completion and dated by the run's start, only
 * skips that check.
 */
export async function collectRaidVideos(
  env: CollectionEnv,
  options: RaidVideoCollectionOptions = {},
): Promise<RaidVideoCollectionTickResult> {
  requireYoutubeApiKey(env);
  requireAnthropicApiKey(env);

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
  }

  const tick = new Tick(env, run, options);
  try {
    for (const { step, next, run: runStep } of STEPS) {
      if (tick.progress.step !== step) continue;
      if (!(await runStep(tick))) {
        await tick.save();
        return { status: "in_progress", runId: run.id, step };
      }
      tick.progress.step = next;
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
  logger.info("Raid video collection run completed", {
    runId: run.id,
    searchUnits: tick.progress.searchUnits,
    tlSearchRequests: tick.progress.tlSearchDone.length,
  });
  return { status: "completed", runId: run.id };
}
