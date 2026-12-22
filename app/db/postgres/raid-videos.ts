import { and, asc, count, desc, eq, gt, gte, inArray, isNotNull, isNull, lt, or, type SQL, sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type {
  RaidVideoChannelFoundBy,
  RaidVideoClassification,
  RaidVideoClassifyCandidate,
  RaidVideoCollectionProgress,
  RaidVideoPartySource,
  RaidVideoPartyStudentUids,
  RaidVideoRankMatch,
  RaidVideoSource,
} from "~/domain/raid-video";
import { normalizeInstant } from "~/lib/date-time";
import { createPostgresClient, type PostgresClientFactory, withPostgresClient } from "~/lib/postgres.server";
import { pgRaidVideoChannelsTable, pgRaidVideoCollectionRunsTable, pgRaidVideosTable } from "./schema";

export type PostgresRaidVideoOptions = {
  ctx?: ExecutionContext;
  createClient?: PostgresClientFactory;
};

// ranks' /v1/videos limits: 20 by default, at most 100.
export const RAID_VIDEO_QUERY_DEFAULT_LIMIT = 20;
export const RAID_VIDEO_QUERY_MAX_LIMIT = 100;

async function withRaidVideoDatabase<T>(
  env: Pick<Env, "HYPERDRIVE">,
  queryName: string,
  operation: (db: NodePgDatabase) => Promise<T>,
  options: PostgresRaidVideoOptions = {},
): Promise<T> {
  const { ctx, createClient = createPostgresClient } = options;
  return withPostgresClient(
    env,
    async (client) => {
      const execute = async (span?: { setAttribute(name: string, value: string | number | boolean): void }) => {
        span?.setAttribute("db.system.name", "postgresql");
        span?.setAttribute("db.collection.name", "raid_videos");
        span?.setAttribute("raid_video.query_name", queryName);
        return operation(drizzle(client));
      };
      return ctx ? ctx.tracing.enterSpan(`postgres.raid_videos.${queryName}`, execute) : execute();
    },
    createClient,
    ctx,
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Page query (ranks' GET /v1/videos)

export type RaidVideoPageQuery = {
  raidType?: string;
  boss?: string;
  defenseType?: string;
  from?: string;
  to?: string;
  scoreGte?: number;
  scoreLt?: number;
  limit?: number;
  offset?: number;
  sort?: "published_at_desc" | "score_desc";
};

export type StoredRaidVideoRankMatch = RaidVideoRankMatch;

export type StoredRaidVideo = {
  youtubeId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  publishedAt: string;
  raidType: string;
  boss: string;
  defenseType: string;
  terrain: string | null;
  score: number | null;
  /** The abbreviated score the title or description states, when there is no exact score. */
  approximateScore: number | null;
  isMock: boolean;
  sourceParties: Array<{ source: RaidVideoPartySource; parties: RaidVideoPartyStudentUids }>;
  rankMatch: StoredRaidVideoRankMatch | null;
  /** Only when there is no exact match, as ranks shows it. */
  rankHint: { rank: number } | null;
};

export function normalizeRaidVideoPagination(query: Pick<RaidVideoPageQuery, "limit" | "offset">) {
  const limit =
    query.limit === undefined || query.limit <= 0
      ? RAID_VIDEO_QUERY_DEFAULT_LIMIT
      : Math.min(query.limit, RAID_VIDEO_QUERY_MAX_LIMIT);
  const offset = query.offset === undefined || query.offset < 0 ? 0 : query.offset;
  return { limit, offset };
}

/** The score the page filters and sorts by: the exact score, else the approximate one. */
function pageScore(): SQL<number | null> {
  const t = pgRaidVideosTable;
  return sql<number | null>`COALESCE(${t.score}, ${t.approximateScore})`;
}

function pageWhere(query: RaidVideoPageQuery): SQL | undefined {
  const t = pgRaidVideosTable;
  const conditions: SQL[] = [];
  if (query.raidType) conditions.push(eq(t.raidType, query.raidType));
  if (query.boss) conditions.push(eq(t.boss, query.boss));
  if (query.defenseType) conditions.push(eq(t.defenseType, query.defenseType));
  if (query.scoreGte !== undefined) conditions.push(gte(pageScore(), query.scoreGte));
  if (query.scoreLt !== undefined) conditions.push(lt(pageScore(), query.scoreLt));
  if (query.from) conditions.push(gte(t.publishedAt, query.from));
  if (query.to) conditions.push(lt(t.publishedAt, query.to));
  return conditions.length > 0 ? and(...conditions) : undefined;
}

function pageOrder(sort: RaidVideoPageQuery["sort"]): SQL[] {
  const t = pgRaidVideosTable;
  if (sort === "score_desc") {
    return [sql`${pageScore()} DESC NULLS LAST`, desc(t.publishedAt), desc(t.youtubeId)];
  }
  return [desc(t.publishedAt), desc(t.youtubeId)];
}

export async function queryPostgresRaidVideos(
  env: Pick<Env, "HYPERDRIVE">,
  query: RaidVideoPageQuery,
  options: PostgresRaidVideoOptions = {},
): Promise<{ videos: StoredRaidVideo[]; total: number }> {
  const { limit, offset } = normalizeRaidVideoPagination(query);
  return withRaidVideoDatabase(
    env,
    "query_page",
    async (db) => {
      const where = pageWhere(query);
      const [totalRow] = await db.select({ value: count() }).from(pgRaidVideosTable).where(where);
      const rows = await db
        .select({
          youtubeId: pgRaidVideosTable.youtubeId,
          title: pgRaidVideosTable.title,
          channelTitle: pgRaidVideosTable.channelTitle,
          thumbnailUrl: pgRaidVideosTable.thumbnailUrl,
          publishedAt: pgRaidVideosTable.publishedAt,
          raidType: pgRaidVideosTable.raidType,
          boss: pgRaidVideosTable.boss,
          defenseType: pgRaidVideosTable.defenseType,
          terrain: pgRaidVideosTable.terrain,
          score: pgRaidVideosTable.score,
          approximateScore: pgRaidVideosTable.approximateScore,
          isMock: pgRaidVideosTable.isMock,
          tlSearchParties: pgRaidVideosTable.tlSearchParties,
          descriptionParties: pgRaidVideosTable.descriptionParties,
          rankMatch: pgRaidVideosTable.rankMatch,
          rankHint: pgRaidVideosTable.rankHint,
        })
        .from(pgRaidVideosTable)
        .where(where)
        .orderBy(...pageOrder(query.sort))
        .limit(limit)
        .offset(offset);

      return {
        total: Number(totalRow?.value ?? 0),
        videos: rows.map(
          ({ tlSearchParties, descriptionParties, rankMatch, rankHint, ...row }): StoredRaidVideo => ({
            ...row,
            // ranks gave RFC 3339 instants in whole seconds, as YouTube publishes them.
            publishedAt: normalizeInstant(row.publishedAt).replace(/\.000Z$/, "Z"),
            sourceParties: sourcePartySets({ tlSearchParties, descriptionParties }),
            rankMatch: rankMatch
              ? {
                  raidType: rankMatch.raidType,
                  season: rankMatch.season,
                  defenseType: rankMatch.defenseType,
                  rank: rankMatch.rank,
                  finalRank: rankMatch.finalRank,
                  parties: rankMatch.parties,
                }
              : null,
            rankHint: !rankMatch && rankHint !== null ? { rank: rankHint } : null,
          }),
        ),
      };
    },
    options,
  );
}

/**
 * A video's party sets as ranks listed them: ordered by source name (description before tl_search), each source only
 * when it gave a set. The page shows the first non-empty one.
 */
function sourcePartySets(row: {
  tlSearchParties: RaidVideoPartyStudentUids | null;
  descriptionParties: RaidVideoPartyStudentUids | null;
}): Array<{ source: RaidVideoPartySource; parties: RaidVideoPartyStudentUids }> {
  const sets: Array<{ source: RaidVideoPartySource; parties: RaidVideoPartyStudentUids }> = [];
  if (row.descriptionParties && row.descriptionParties.length > 0) {
    sets.push({ source: "description", parties: row.descriptionParties });
  }
  if (row.tlSearchParties && row.tlSearchParties.length > 0) {
    sets.push({ source: "tl_search", parties: row.tlSearchParties });
  }
  return sets;
}

// ---------------------------------------------------------------------------------------------------------------------
// Collection runs

export type RaidVideoCollectionRun = {
  id: number;
  startedAt: string;
  progress: RaidVideoCollectionProgress;
};

export async function findOpenRaidVideoCollectionRun(
  env: Pick<Env, "HYPERDRIVE">,
  options: PostgresRaidVideoOptions = {},
): Promise<RaidVideoCollectionRun | null> {
  return withRaidVideoDatabase(
    env,
    "find_open_run",
    async (db) => {
      const [row] = await db
        .select({
          id: pgRaidVideoCollectionRunsTable.id,
          startedAt: pgRaidVideoCollectionRunsTable.startedAt,
          progress: pgRaidVideoCollectionRunsTable.progress,
        })
        .from(pgRaidVideoCollectionRunsTable)
        .where(isNull(pgRaidVideoCollectionRunsTable.completedAt))
        .orderBy(desc(pgRaidVideoCollectionRunsTable.id))
        .limit(1);
      return row ? { ...row, startedAt: normalizeInstant(row.startedAt) } : null;
    },
    options,
  );
}

const RUN_START_LOCK_LABEL = "raid_video_collection_runs:start";

/**
 * The run this tick works on: the open run if there is one, else a new run unless one started within
 * `windowSeconds` before `startedAt`, in which case null (the day's collection has already run). PostgreSQL decides
 * under a transaction lock, so two ticks, or a lost KV marker, never start a second run in the same window. A new run
 * takes the search queries' "searched until" times from the latest run.
 */
export async function startRaidVideoCollectionRun(
  env: Pick<Env, "HYPERDRIVE">,
  startedAt: string,
  windowSeconds: number,
  progress: RaidVideoCollectionProgress,
  options: PostgresRaidVideoOptions = {},
): Promise<RaidVideoCollectionRun | null> {
  return withRaidVideoDatabase(
    env,
    "start_run",
    async (db) =>
      db.transaction(async (tx) => {
        const t = pgRaidVideoCollectionRunsTable;
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${RUN_START_LOCK_LABEL}, 0))`);
        const [open] = await tx
          .select({ id: t.id, startedAt: t.startedAt, progress: t.progress })
          .from(t)
          .where(isNull(t.completedAt))
          .orderBy(desc(t.id))
          .limit(1);
        if (open) return { ...open, startedAt: normalizeInstant(open.startedAt) };
        const windowStart = new Date(Date.parse(startedAt) - windowSeconds * 1000).toISOString();
        const [recent] = await tx.select({ id: t.id }).from(t).where(gt(t.startedAt, windowStart)).limit(1);
        if (recent) return null;
        // Each search query looks back from where the latest run left it.
        const [latest] = await tx
          .select({ searchedUntil: sql<Record<string, string> | null>`${t.progress}->'searchedUntil'` })
          .from(t)
          .where(sql`${t.progress} ? 'searchedUntil'`)
          .orderBy(desc(t.id))
          .limit(1);
        // New videos the previous run left unclassified (videos.list blocked, or their request failed for good): the
        // next search window no longer covers them. Only that run's, and only ones not carried over before.
        const [previous] = await tx
          .select({
            id: t.id,
            classifyCandidates: sql<RaidVideoClassifyCandidate[] | null>`${t.progress}->'classifyCandidates'`,
          })
          .from(t)
          .orderBy(desc(t.id))
          .limit(1);
        const classifyCandidates = [...(progress.classifyCandidates ?? [])];
        const queued = new Set(classifyCandidates.map((candidate) => candidate.youtubeId));
        for (const candidate of previous?.classifyCandidates ?? []) {
          if (candidate.carriedFromRunId !== undefined || queued.has(candidate.youtubeId)) continue;
          queued.add(candidate.youtubeId);
          classifyCandidates.push({ ...candidate, carriedFromRunId: previous!.id });
        }
        const started = {
          ...progress,
          searchedUntil: { ...(latest?.searchedUntil ?? {}), ...progress.searchedUntil },
          classifyCandidates,
        };
        const [row] = await tx.insert(t).values({ startedAt, progress: started }).returning({ id: t.id });
        if (!row) throw new Error("raid video collection run insert returned no row");
        return { id: row.id, startedAt, progress: started };
      }),
    options,
  );
}

/**
 * Saves a tick's progress only over the progress it read (`expectedProgress`, its JSON), on a run still open. False
 * when another tick saved first, so a tick that outlived the next one never rewinds what that one stored.
 */
export async function saveRaidVideoCollectionProgress(
  env: Pick<Env, "HYPERDRIVE">,
  runId: number,
  expectedProgress: string,
  progress: RaidVideoCollectionProgress,
  completedAt: string | null,
  options: PostgresRaidVideoOptions = {},
): Promise<boolean> {
  return withRaidVideoDatabase(
    env,
    "save_run_progress",
    async (db) => {
      const t = pgRaidVideoCollectionRunsTable;
      const saved = await db
        .update(t)
        .set({ progress, completedAt, updatedAt: sql`now()` })
        .where(and(eq(t.id, runId), isNull(t.completedAt), sql`${t.progress} = ${expectedProgress}::jsonb`))
        .returning({ id: t.id });
      return saved.length > 0;
    },
    options,
  );
}

/** Sets the TL Search block on the stored progress whatever else it holds, for a tick whose own save lost. */
export async function saveRaidVideoTlSearchBlock(
  env: Pick<Env, "HYPERDRIVE">,
  runId: number,
  block: NonNullable<RaidVideoCollectionProgress["tlSearchBlocked"]>,
  options: PostgresRaidVideoOptions = {},
): Promise<void> {
  await withRaidVideoDatabase(
    env,
    "save_run_tl_search_block",
    async (db) => {
      const t = pgRaidVideoCollectionRunsTable;
      await db
        .update(t)
        .set({
          progress: sql`jsonb_set(${t.progress}, '{tlSearchBlocked}', ${JSON.stringify(block)}::jsonb)`,
          updatedAt: sql`now()`,
        })
        .where(eq(t.id, runId));
    },
    options,
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Channels

export type RaidVideoChannelRow = {
  id: number;
  channelId: string;
  title: string;
  uploadsPlaylistId: string | null;
  uploadsCheckedUntil: string | null;
};

export async function listRaidVideoChannels(
  env: Pick<Env, "HYPERDRIVE">,
  options: PostgresRaidVideoOptions = {},
): Promise<RaidVideoChannelRow[]> {
  return withRaidVideoDatabase(
    env,
    "list_channels",
    async (db) => {
      const rows = await db
        .select({
          id: pgRaidVideoChannelsTable.id,
          channelId: pgRaidVideoChannelsTable.channelId,
          title: pgRaidVideoChannelsTable.title,
          uploadsPlaylistId: pgRaidVideoChannelsTable.uploadsPlaylistId,
          uploadsCheckedUntil: pgRaidVideoChannelsTable.uploadsCheckedUntil,
        })
        .from(pgRaidVideoChannelsTable)
        .orderBy(asc(pgRaidVideoChannelsTable.id));
      return rows.map((row) => ({
        ...row,
        uploadsCheckedUntil: row.uploadsCheckedUntil === null ? null : normalizeInstant(row.uploadsCheckedUntil),
      }));
    },
    options,
  );
}

export type NewRaidVideoChannel = {
  channelId: string;
  title: string;
  foundBy: RaidVideoChannelFoundBy;
  foundByQuery: string | null;
  foundByYoutubeId: string | null;
};

/** Adds channels that are not known yet; a known channel keeps how it was first found. */
export async function addRaidVideoChannels(
  env: Pick<Env, "HYPERDRIVE">,
  channels: NewRaidVideoChannel[],
  options: PostgresRaidVideoOptions = {},
): Promise<number> {
  if (channels.length === 0) return 0;
  return withRaidVideoDatabase(
    env,
    "add_channels",
    async (db) => {
      const inserted = await db
        .insert(pgRaidVideoChannelsTable)
        .values(channels)
        .onConflictDoNothing({ target: pgRaidVideoChannelsTable.channelId })
        .returning({ id: pgRaidVideoChannelsTable.id });
      return inserted.length;
    },
    options,
  );
}

export async function updateRaidVideoChannelUploads(
  env: Pick<Env, "HYPERDRIVE">,
  channelRowId: number,
  values: { uploadsPlaylistId: string; uploadsCheckedUntil: string },
  options: PostgresRaidVideoOptions = {},
): Promise<void> {
  await withRaidVideoDatabase(
    env,
    "update_channel_uploads",
    async (db) => {
      await db
        .update(pgRaidVideoChannelsTable)
        .set({ ...values, updatedAt: sql`now()` })
        .where(eq(pgRaidVideoChannelsTable.id, channelRowId));
    },
    options,
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Videos

/** Stored videos among `youtubeIds`, each with whether it has a description (a row copied from ranks has none). */
export async function findStoredRaidVideos(
  env: Pick<Env, "HYPERDRIVE">,
  youtubeIds: string[],
  options: PostgresRaidVideoOptions = {},
): Promise<Map<string, { hasDescription: boolean }>> {
  if (youtubeIds.length === 0) return new Map();
  return withRaidVideoDatabase(
    env,
    "find_stored_videos",
    async (db) => {
      const rows = await db
        .select({ youtubeId: pgRaidVideosTable.youtubeId, hasDescription: isNotNull(pgRaidVideosTable.description) })
        .from(pgRaidVideosTable)
        .where(inArray(pgRaidVideosTable.youtubeId, [...new Set(youtubeIds)]));
      return new Map(rows.map((row) => [row.youtubeId, { hasDescription: Boolean(row.hasDescription) }]));
    },
    options,
  );
}

export type RaidVideoDetailsFill = { youtubeId: string; description: string; channelId: string; channelTitle: string };

/**
 * Fills YouTube's details into stored videos that have no description yet (rows copied from ranks), so the
 * description party step reads them. Every other value, the title classification among them, stays.
 */
const RAID_VIDEO_DETAILS_FILL_PAGE = 50;

export async function fillRaidVideoDetails(
  env: Pick<Env, "HYPERDRIVE">,
  details: RaidVideoDetailsFill[],
  options: PostgresRaidVideoOptions = {},
): Promise<void> {
  if (details.length === 0) return;
  await withRaidVideoDatabase(
    env,
    "fill_details",
    async (db) =>
      db.transaction(async (tx) => {
        const t = pgRaidVideosTable;
        // One statement per YouTube page of videos, not one per video.
        for (let start = 0; start < details.length; start += RAID_VIDEO_DETAILS_FILL_PAGE) {
          const rows = sql.join(
            details
              .slice(start, start + RAID_VIDEO_DETAILS_FILL_PAGE)
              .map(
                (detail) =>
                  sql`(${detail.youtubeId}::text, ${detail.description}::text, ${detail.channelId || null}::text, ${detail.channelTitle}::text)`,
              ),
            sql`, `,
          );
          await tx.execute(sql`
            UPDATE ${t}
            SET description = v.description,
                channel_id = COALESCE(${t.channelId}, v.channel_id),
                channel_title = CASE WHEN ${t.channelTitle} = '' THEN v.channel_title ELSE ${t.channelTitle} END,
                updated_at = now()
            FROM (VALUES ${rows}) AS v(youtube_id, description, channel_id, channel_title)
            WHERE ${t.youtubeId} = v.youtube_id AND ${t.description} IS NULL`);
        }
      }),
    options,
  );
}

export type NewRaidVideo = {
  youtubeId: string;
  title: string;
  description: string | null;
  channelId: string | null;
  channelTitle: string;
  thumbnailUrl: string;
  publishedAt: string;
  raidType: string;
  boss: string;
  defenseType: string;
  terrain: string | null;
  score: number | null;
  approximateScore: number | null;
  isMock: boolean;
  source: RaidVideoSource;
  searchQuery: string | null;
  classification: RaidVideoClassification | null;
  classifiedAt: string | null;
  /** TL Search's formation, or null when TL Search gave none. */
  tlSearchParties: RaidVideoPartyStudentUids | null;
};

/**
 * Stores collected videos. As in ranks, a stored video keeps its values: a later sighting only fills what is still
 * empty (a description, channel, score, approximate score, terrain, an unknown defense type, or a missing TL Search
 * formation). A video that gains a formation goes back to the next rank match request under the rule of
 * `rankMatchedAtOnNewParties`.
 */
export async function upsertRaidVideos(
  env: Pick<Env, "HYPERDRIVE">,
  videos: NewRaidVideo[],
  options: PostgresRaidVideoOptions = {},
): Promise<{ inserted: number }> {
  if (videos.length === 0) return { inserted: 0 };
  return withRaidVideoDatabase(
    env,
    "upsert_videos",
    async (db) => {
      const t = pgRaidVideosTable;
      const rows = await db
        .insert(t)
        .values(
          videos.map((video) => ({
            ...video,
            tlSearchParties: video.tlSearchParties && video.tlSearchParties.length > 0 ? video.tlSearchParties : null,
          })),
        )
        .onConflictDoUpdate({
          target: t.youtubeId,
          // Every expression reads the row as it was before this statement.
          set: {
            description: sql`COALESCE(${t.description}, excluded.description)`,
            channelId: sql`COALESCE(${t.channelId}, excluded.channel_id)`,
            channelTitle: sql`CASE WHEN ${t.channelTitle} = '' THEN excluded.channel_title ELSE ${t.channelTitle} END`,
            defenseType: sql`CASE WHEN ${t.defenseType} = 'unknown' THEN excluded.defense_type ELSE ${t.defenseType} END`,
            terrain: sql`COALESCE(${t.terrain}, excluded.terrain)`,
            score: sql`COALESCE(${t.score}, excluded.score)`,
            approximateScore: sql`COALESCE(${t.approximateScore}, excluded.approximate_score)`,
            tlSearchParties: sql`COALESCE(${t.tlSearchParties}, excluded.tl_search_parties)`,
            rankMatchedAt: rankMatchedAtOnNewParties(
              sql`${t.tlSearchParties} IS NULL AND excluded.tl_search_parties IS NOT NULL`,
            ),
            updatedAt: sql`now()`,
          },
        })
        .returning({ inserted: sql<boolean>`(xmax = 0)` });
      return { inserted: rows.filter((row) => row.inserted).length };
    },
    options,
  );
}

/**
 * rank_matched_at after a write that may give the video a formation it did not have (`gained`): cleared, which sends
 * the video in the next rank match request, unless it has an exact match or ranks' answer was final without a season
 * to match (rank_match_ranks_loaded null after an answer, which never changes).
 */
export function rankMatchedAtOnNewParties(gained: SQL): SQL {
  const t = pgRaidVideosTable;
  return sql`CASE WHEN (${gained}) AND ${t.rankMatch} IS NULL AND ${t.rankMatchRanksLoaded} IS NOT NULL THEN NULL ELSE ${t.rankMatchedAt} END`;
}

export type RaidVideoText = { id: number; youtubeId: string; title: string; description: string | null };

const raidVideoTextColumns = {
  id: pgRaidVideosTable.id,
  youtubeId: pgRaidVideosTable.youtubeId,
  title: pgRaidVideosTable.title,
  description: pgRaidVideosTable.description,
};

export type RaidVideosToClassifyQuery = {
  afterId: number;
  /** The current prompt version. */
  promptVersion: string;
  /** Earlier prompt versions whose classification stays current while its auto is null. */
  currentWithoutAuto: readonly string[];
  limit: number;
};

/**
 * Stored videos after `afterId` (in id order) that have no classification or one of another prompt version, rows
 * copied from ranks among them. A classification of a `currentWithoutAuto` version is taken only when its auto is set.
 */
export function raidVideosToClassifyWhere({
  afterId,
  promptVersion,
  currentWithoutAuto,
}: Omit<RaidVideosToClassifyQuery, "limit">): SQL | undefined {
  const t = pgRaidVideosTable;
  const storedVersion = sql`${t.classification}->>'promptVersion'`;
  return and(
    gt(t.id, afterId),
    or(
      isNull(t.classifiedAt),
      and(
        sql`${storedVersion} IS DISTINCT FROM ${promptVersion}`,
        currentWithoutAuto.length > 0
          ? sql`NOT COALESCE(${storedVersion} IN ${currentWithoutAuto} AND ${t.classification}->>'auto' IS NULL, false)`
          : undefined,
      ),
    ),
  );
}

export async function listRaidVideosToClassify(
  env: Pick<Env, "HYPERDRIVE">,
  { limit, ...query }: RaidVideosToClassifyQuery,
  options: PostgresRaidVideoOptions = {},
): Promise<RaidVideoText[]> {
  return withRaidVideoDatabase(
    env,
    "list_to_classify",
    async (db) =>
      db
        .select(raidVideoTextColumns)
        .from(pgRaidVideosTable)
        .where(raidVideosToClassifyWhere(query))
        .orderBy(asc(pgRaidVideosTable.id))
        .limit(limit),
    options,
  );
}

/** Stored videos' titles and descriptions, for a batch request sent again. */
export async function findRaidVideoTexts(
  env: Pick<Env, "HYPERDRIVE">,
  youtubeIds: string[],
  options: PostgresRaidVideoOptions = {},
): Promise<RaidVideoText[]> {
  if (youtubeIds.length === 0) return [];
  return withRaidVideoDatabase(
    env,
    "find_texts",
    async (db) =>
      db
        .select(raidVideoTextColumns)
        .from(pgRaidVideosTable)
        .where(inArray(pgRaidVideosTable.youtubeId, [...new Set(youtubeIds)]))
        .orderBy(asc(pgRaidVideosTable.id)),
    options,
  );
}

export type RaidVideoClassificationUpdate = {
  youtubeId: string;
  classification: RaidVideoClassification;
  /** Fills an empty raid type only; null leaves it. */
  raidType: string | null;
  /** Ors into the stored flag: a video stays a mock once anything said so. */
  isMock: boolean;
  score: number | null;
  approximateScore: number | null;
  terrain: string | null;
  /** Fills an unknown defense type only. */
  defenseType: string | null;
};

/**
 * The single statement that stores classifications: one round trip whatever the count, since a message batch's
 * results (up to CLASSIFY_VIDEOS_PER_BATCH videos) must fit in one cron tick from any Cloudflare location. The stored
 * values win: the classification fills only what is empty (raid type, score, approximate score, terrain, an unknown
 * defense type), and the mock flag is the OR of both.
 */
export function raidVideoClassificationsStatement(
  db: NodePgDatabase,
  updates: RaidVideoClassificationUpdate[],
  classifiedAt: string,
) {
  const t = pgRaidVideosTable;
  const rows = updates.map((update) => ({
    youtube_id: update.youtubeId,
    classification: update.classification,
    raid_type: update.raidType || null,
    is_mock: update.isMock,
    score: update.score,
    approximate_score: update.approximateScore,
    terrain: update.terrain,
    defense_type: update.defenseType || null,
  }));
  return db
    .update(t)
    .set({
      classification: sql`u.classification`,
      classifiedAt,
      raidType: sql`CASE WHEN ${t.raidType} = '' AND u.raid_type IS NOT NULL THEN u.raid_type ELSE ${t.raidType} END`,
      isMock: sql`${t.isMock} OR u.is_mock`,
      score: sql`COALESCE(${t.score}, u.score)`,
      approximateScore: sql`COALESCE(${t.approximateScore}, u.approximate_score)`,
      terrain: sql`COALESCE(${t.terrain}, u.terrain)`,
      defenseType: sql`CASE WHEN ${t.defenseType} = 'unknown' AND u.defense_type IS NOT NULL THEN u.defense_type ELSE ${t.defenseType} END`,
      updatedAt: sql`now()`,
    })
    .from(
      sql`jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS u(youtube_id text, classification jsonb, raid_type text, is_mock boolean, score bigint, approximate_score bigint, terrain text, defense_type text)`,
    )
    .where(sql`${t.youtubeId} = u.youtube_id`);
}

/** Stores classifications in one statement; see raidVideoClassificationsStatement. */
export async function saveRaidVideoClassifications(
  env: Pick<Env, "HYPERDRIVE">,
  updates: RaidVideoClassificationUpdate[],
  classifiedAt: string,
  options: PostgresRaidVideoOptions = {},
): Promise<void> {
  if (updates.length === 0) return;
  await withRaidVideoDatabase(
    env,
    "save_classifications",
    async (db) => raidVideoClassificationsStatement(db, updates, classifiedAt),
    options,
  );
}

/**
 * Videos after `afterId` (in id order) whose description was never read for parties and that have no TL Search
 * formation.
 */
export async function listRaidVideosForDescriptionParties(
  env: Pick<Env, "HYPERDRIVE">,
  { afterId, limit }: { afterId: number; limit: number },
  options: PostgresRaidVideoOptions = {},
): Promise<RaidVideoText[]> {
  return withRaidVideoDatabase(
    env,
    "list_for_description_parties",
    async (db) =>
      db
        .select(raidVideoTextColumns)
        .from(pgRaidVideosTable)
        .where(
          and(
            gt(pgRaidVideosTable.id, afterId),
            isNull(pgRaidVideosTable.descriptionPartiesCheckedAt),
            isNotNull(pgRaidVideosTable.description),
            sql`${pgRaidVideosTable.description} <> ''`,
            isNull(pgRaidVideosTable.tlSearchParties),
          ),
        )
        .orderBy(asc(pgRaidVideosTable.id))
        .limit(limit),
    options,
  );
}

/**
 * Marks videos' descriptions as read and stores the parties found. A video keeps the first description set it got;
 * one that gains a set goes back to the next rank match request under the rule of `rankMatchedAtOnNewParties`.
 */
export async function saveRaidVideoDescriptionParties(
  env: Pick<Env, "HYPERDRIVE">,
  checkedYoutubeIds: string[],
  found: Array<{ youtubeId: string; parties: RaidVideoPartyStudentUids }>,
  checkedAt: string,
  options: PostgresRaidVideoOptions = {},
): Promise<void> {
  if (checkedYoutubeIds.length === 0) return;
  await withRaidVideoDatabase(
    env,
    "save_description_parties",
    async (db) =>
      db.transaction(async (tx) => {
        const t = pgRaidVideosTable;
        await tx
          .update(t)
          .set({ descriptionPartiesCheckedAt: checkedAt, updatedAt: sql`now()` })
          .where(inArray(t.youtubeId, checkedYoutubeIds));
        for (const entry of found) {
          if (entry.parties.length === 0) continue;
          await tx
            .update(t)
            .set({
              descriptionParties: entry.parties,
              rankMatchedAt: rankMatchedAtOnNewParties(sql`TRUE`),
              updatedAt: sql`now()`,
            })
            .where(and(eq(t.youtubeId, entry.youtubeId), isNull(t.descriptionParties)));
        }
      }),
    options,
  );
}

export type RaidVideoToRankMatch = {
  youtubeId: string;
  raidType: string;
  boss: string;
  defenseType: string;
  publishedAt: string;
  title: string;
  description: string | null;
  sourceParties: Array<{ source: RaidVideoPartySource; parties: RaidVideoPartyStudentUids }>;
};

/**
 * Videos with a party set that ranks has not answered for yet, or that ranks answered before this run while the
 * season's official ranks were not loaded (rank_match_ranks_loaded false).
 */
export async function listRaidVideosToRankMatch(
  env: Pick<Env, "HYPERDRIVE">,
  runStartedAt: string,
  limit: number,
  options: PostgresRaidVideoOptions = {},
): Promise<RaidVideoToRankMatch[]> {
  return withRaidVideoDatabase(
    env,
    "list_to_rank_match",
    async (db) => {
      const t = pgRaidVideosTable;
      const rows = await db
        .select({
          youtubeId: t.youtubeId,
          raidType: t.raidType,
          boss: t.boss,
          defenseType: t.defenseType,
          publishedAt: t.publishedAt,
          title: t.title,
          description: t.description,
          tlSearchParties: t.tlSearchParties,
          descriptionParties: t.descriptionParties,
        })
        .from(t)
        .where(
          and(
            or(isNotNull(t.tlSearchParties), isNotNull(t.descriptionParties)),
            or(isNull(t.rankMatchedAt), and(eq(t.rankMatchRanksLoaded, false), lt(t.rankMatchedAt, runStartedAt))),
          ),
        )
        .orderBy(asc(t.id))
        .limit(limit);
      return rows.map(({ tlSearchParties, descriptionParties, ...row }) => ({
        ...row,
        publishedAt: normalizeInstant(row.publishedAt),
        sourceParties: sourcePartySets({ tlSearchParties, descriptionParties }),
      }));
    },
    options,
  );
}

export type RaidVideoRankMatchResult = {
  youtubeId: string;
  matchRaidType: string | null;
  matchSeason: number | null;
  ranksLoaded: boolean | null;
  rankMatch: StoredRaidVideoRankMatch | null;
  rankHint: { rank: number } | null;
};

/** Replaces each video's stored match and hint with ranks' answer. */
export async function saveRaidVideoRankMatches(
  env: Pick<Env, "HYPERDRIVE">,
  results: RaidVideoRankMatchResult[],
  matchedAt: string,
  options: PostgresRaidVideoOptions = {},
): Promise<void> {
  if (results.length === 0) return;
  await withRaidVideoDatabase(
    env,
    "save_rank_matches",
    async (db) =>
      db.transaction(async (tx) => {
        for (const result of results) {
          await tx
            .update(pgRaidVideosTable)
            .set({
              rankMatchRaidType: result.matchRaidType,
              rankMatchSeason: result.matchSeason,
              rankMatchRanksLoaded: result.ranksLoaded,
              rankMatchedAt: matchedAt,
              rankMatch: result.rankMatch,
              rankHint: !result.rankMatch && result.rankHint ? result.rankHint.rank : null,
              updatedAt: sql`now()`,
            })
            .where(eq(pgRaidVideosTable.youtubeId, result.youtubeId));
        }
      }),
    options,
  );
}
