import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  notInArray,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type {
  RaidVideoChannelFoundBy,
  RaidVideoClassification,
  RaidVideoCollectionProgress,
  RaidVideoPartySource,
  RaidVideoPartyStudentUids,
  RaidVideoRankMatchParty,
  RaidVideoSource,
} from "~/domain/raid-video";
import { normalizeInstant } from "~/lib/date-time";
import { createPostgresClient, type PostgresClientFactory, withPostgresClient } from "~/lib/postgres.server";
import {
  pgRaidVideoChannelsTable,
  pgRaidVideoCollectionRunsTable,
  pgRaidVideoRankHintsTable,
  pgRaidVideoRankMatchesTable,
  pgRaidVideoSearchQueriesTable,
  pgRaidVideoSourceBlocksTable,
  pgRaidVideoSourcePartiesTable,
  pgRaidVideosTable,
} from "./schema";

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

export type StoredRaidVideoRankMatch = {
  raidType: string;
  season: number;
  defenseType: string;
  rank: number;
  finalRank: number;
  parties: RaidVideoRankMatchParty[];
};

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

function pageWhere(query: RaidVideoPageQuery): SQL | undefined {
  const t = pgRaidVideosTable;
  const conditions: SQL[] = [];
  if (query.raidType) conditions.push(eq(t.raidType, query.raidType));
  if (query.boss) conditions.push(eq(t.boss, query.boss));
  if (query.defenseType) conditions.push(eq(t.defenseType, query.defenseType));
  if (query.scoreGte !== undefined) conditions.push(gte(t.score, query.scoreGte));
  if (query.scoreLt !== undefined) conditions.push(lt(t.score, query.scoreLt));
  if (query.from) conditions.push(gte(t.publishedAt, query.from));
  if (query.to) conditions.push(lt(t.publishedAt, query.to));
  return conditions.length > 0 ? and(...conditions) : undefined;
}

function pageOrder(sort: RaidVideoPageQuery["sort"]): SQL[] {
  const t = pgRaidVideosTable;
  if (sort === "score_desc") {
    return [sql`${t.score} DESC NULLS LAST`, desc(t.publishedAt), desc(t.youtubeId)];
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
          isMock: pgRaidVideosTable.isMock,
        })
        .from(pgRaidVideosTable)
        .where(where)
        .orderBy(...pageOrder(query.sort))
        .limit(limit)
        .offset(offset);

      const youtubeIds = rows.map((row) => row.youtubeId);
      if (youtubeIds.length === 0) {
        return { videos: [], total: Number(totalRow?.value ?? 0) };
      }

      // One pg client runs one query at a time.
      const partyRows = await db
        .select({
          youtubeId: pgRaidVideoSourcePartiesTable.youtubeId,
          source: pgRaidVideoSourcePartiesTable.source,
          parties: pgRaidVideoSourcePartiesTable.parties,
        })
        .from(pgRaidVideoSourcePartiesTable)
        .where(inArray(pgRaidVideoSourcePartiesTable.youtubeId, youtubeIds));
      const matchRows = await db
        .select()
        .from(pgRaidVideoRankMatchesTable)
        .where(inArray(pgRaidVideoRankMatchesTable.youtubeId, youtubeIds));
      const hintRows = await db
        .select({ youtubeId: pgRaidVideoRankHintsTable.youtubeId, rank: pgRaidVideoRankHintsTable.rank })
        .from(pgRaidVideoRankHintsTable)
        .where(inArray(pgRaidVideoRankHintsTable.youtubeId, youtubeIds));

      const partiesById = new Map<string, StoredRaidVideo["sourceParties"]>();
      for (const row of partyRows) {
        if (row.parties.length === 0) continue;
        const list = partiesById.get(row.youtubeId) ?? [];
        list.push({ source: row.source, parties: row.parties });
        partiesById.set(row.youtubeId, list);
      }
      for (const list of partiesById.values()) {
        list.sort(compareSource);
      }
      const matchById = new Map(matchRows.map((row) => [row.youtubeId, row]));
      const hintById = new Map(hintRows.map((row) => [row.youtubeId, row.rank]));

      return {
        total: Number(totalRow?.value ?? 0),
        videos: rows.map((row): StoredRaidVideo => {
          const match = matchById.get(row.youtubeId);
          const hint = hintById.get(row.youtubeId);
          return {
            ...row,
            // ranks gave RFC 3339 instants in whole seconds, as YouTube publishes them.
            publishedAt: normalizeInstant(row.publishedAt).replace(/\.000Z$/, "Z"),
            sourceParties: partiesById.get(row.youtubeId) ?? [],
            rankMatch: match
              ? {
                  raidType: match.raidType,
                  season: match.season,
                  defenseType: match.defenseType,
                  rank: match.rank,
                  finalRank: match.finalRank,
                  parties: match.parties,
                }
              : null,
            rankHint: !match && hint !== undefined ? { rank: hint } : null,
          };
        }),
      };
    },
    options,
  );
}

// ranks orders a video's party sets by source name; the page shows the first non-empty one.
function compareSource(a: { source: string }, b: { source: string }): number {
  return a.source < b.source ? -1 : a.source > b.source ? 1 : 0;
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
 * under a transaction lock, so two ticks, or a lost KV marker, never start a second run in the same window.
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
        const [row] = await tx.insert(t).values({ startedAt, progress }).returning({ id: t.id });
        if (!row) throw new Error("raid video collection run insert returned no row");
        return { id: row.id, startedAt, progress };
      }),
    options,
  );
}

export async function saveRaidVideoCollectionProgress(
  env: Pick<Env, "HYPERDRIVE">,
  runId: number,
  progress: RaidVideoCollectionProgress,
  completedAt: string | null,
  options: PostgresRaidVideoOptions = {},
): Promise<void> {
  await withRaidVideoDatabase(
    env,
    "save_run_progress",
    async (db) => {
      await db
        .update(pgRaidVideoCollectionRunsTable)
        .set({ progress, completedAt, updatedAt: sql`now()` })
        .where(eq(pgRaidVideoCollectionRunsTable.id, runId));
    },
    options,
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Search queries and channels

export type RaidVideoSearchQueryRow = { id: number; query: string; searchedUntil: string | null };

export async function listRaidVideoSearchQueries(
  env: Pick<Env, "HYPERDRIVE">,
  options: PostgresRaidVideoOptions = {},
): Promise<RaidVideoSearchQueryRow[]> {
  return withRaidVideoDatabase(
    env,
    "list_search_queries",
    async (db) => {
      const rows = await db
        .select({
          id: pgRaidVideoSearchQueriesTable.id,
          query: pgRaidVideoSearchQueriesTable.query,
          searchedUntil: pgRaidVideoSearchQueriesTable.searchedUntil,
        })
        .from(pgRaidVideoSearchQueriesTable)
        .orderBy(asc(pgRaidVideoSearchQueriesTable.id));
      return rows.map((row) => ({
        ...row,
        searchedUntil: row.searchedUntil === null ? null : normalizeInstant(row.searchedUntil),
      }));
    },
    options,
  );
}

export async function markRaidVideoSearchQuerySearched(
  env: Pick<Env, "HYPERDRIVE">,
  queryId: number,
  searchedUntil: string,
  options: PostgresRaidVideoOptions = {},
): Promise<void> {
  await withRaidVideoDatabase(
    env,
    "mark_search_query",
    async (db) => {
      await db
        .update(pgRaidVideoSearchQueriesTable)
        .set({ searchedUntil, updatedAt: sql`now()` })
        .where(eq(pgRaidVideoSearchQueriesTable.id, queryId));
    },
    options,
  );
}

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
        for (const detail of details) {
          await tx
            .update(t)
            .set({
              description: detail.description,
              channelId: sql`COALESCE(${t.channelId}, ${detail.channelId || null})`,
              channelTitle: sql`CASE WHEN ${t.channelTitle} = '' THEN ${detail.channelTitle} ELSE ${t.channelTitle} END`,
              updatedAt: sql`now()`,
            })
            .where(and(eq(t.youtubeId, detail.youtubeId), isNull(t.description)));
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
  isMock: boolean;
  source: RaidVideoSource;
  searchQuery: string | null;
  classification: RaidVideoClassification | null;
  classifiedAt: string | null;
  sourceParties: Array<{ source: RaidVideoPartySource; parties: RaidVideoPartyStudentUids }>;
};

/**
 * Stores collected videos. As in ranks, a stored video keeps its values: a later sighting only fills what is still
 * empty (a description, channel, score, terrain, or an unknown defense type), and a source's first party set stays.
 * A video that gains a party set and has no exact rank match goes back to the next rank match request.
 */
export async function upsertRaidVideos(
  env: Pick<Env, "HYPERDRIVE">,
  videos: NewRaidVideo[],
  options: PostgresRaidVideoOptions = {},
): Promise<{ inserted: number; partySetsAdded: number }> {
  if (videos.length === 0) return { inserted: 0, partySetsAdded: 0 };
  return withRaidVideoDatabase(
    env,
    "upsert_videos",
    async (db) =>
      db.transaction(async (tx) => {
        const t = pgRaidVideosTable;
        const insertedRows = await tx
          .insert(t)
          .values(
            videos.map(({ sourceParties: _sourceParties, ...video }) => ({
              ...video,
            })),
          )
          .onConflictDoUpdate({
            target: t.youtubeId,
            set: {
              description: sql`COALESCE(${t.description}, excluded.description)`,
              channelId: sql`COALESCE(${t.channelId}, excluded.channel_id)`,
              channelTitle: sql`CASE WHEN ${t.channelTitle} = '' THEN excluded.channel_title ELSE ${t.channelTitle} END`,
              defenseType: sql`CASE WHEN ${t.defenseType} = 'unknown' THEN excluded.defense_type ELSE ${t.defenseType} END`,
              terrain: sql`COALESCE(${t.terrain}, excluded.terrain)`,
              score: sql`COALESCE(${t.score}, excluded.score)`,
              updatedAt: sql`now()`,
            },
          })
          .returning({ youtubeId: t.youtubeId, inserted: sql<boolean>`(xmax = 0)` });

        const partyValues = videos.flatMap((video) =>
          video.sourceParties
            .filter((set) => set.parties.length > 0)
            .map((set) => ({ youtubeId: video.youtubeId, source: set.source, parties: set.parties })),
        );
        let partySetsAdded = 0;
        if (partyValues.length > 0) {
          const added = await tx
            .insert(pgRaidVideoSourcePartiesTable)
            .values(partyValues)
            .onConflictDoNothing({
              target: [pgRaidVideoSourcePartiesTable.youtubeId, pgRaidVideoSourcePartiesTable.source],
            })
            .returning({ youtubeId: pgRaidVideoSourcePartiesTable.youtubeId });
          partySetsAdded = added.length;
          await resetRankMatchForNewParties(
            tx,
            added.map((row) => row.youtubeId),
          );
        }
        return { inserted: insertedRows.filter((row) => row.inserted).length, partySetsAdded };
      }),
    options,
  );
}

/**
 * A video that gains a party set goes back to the next rank match request unless it has an exact match or ranks'
 * answer was final without a season to match (rank_match_ranks_loaded null after an answer, which never changes).
 */
export function rankMatchResetCondition(youtubeIds: string[]) {
  const t = pgRaidVideosTable;
  return and(
    inArray(t.youtubeId, [...new Set(youtubeIds)]),
    isNotNull(t.rankMatchRanksLoaded),
    sql`NOT EXISTS (SELECT 1 FROM ${pgRaidVideoRankMatchesTable} WHERE ${pgRaidVideoRankMatchesTable.youtubeId} = ${t.youtubeId})`,
  );
}

async function resetRankMatchForNewParties(db: Pick<NodePgDatabase, "update" | "select">, youtubeIds: string[]) {
  if (youtubeIds.length === 0) return;
  await db
    .update(pgRaidVideosTable)
    .set({ rankMatchedAt: null, updatedAt: sql`now()` })
    .where(rankMatchResetCondition(youtubeIds));
}

export type RaidVideoToClassify = { youtubeId: string; title: string; raidType: string; boss: string };

/** Videos collected without a title classification (TL Search finds them by boss page). */
export async function listRaidVideosToClassify(
  env: Pick<Env, "HYPERDRIVE">,
  limit: number,
  options: PostgresRaidVideoOptions = {},
): Promise<RaidVideoToClassify[]> {
  return withRaidVideoDatabase(
    env,
    "list_to_classify",
    async (db) =>
      db
        .select({
          youtubeId: pgRaidVideosTable.youtubeId,
          title: pgRaidVideosTable.title,
          raidType: pgRaidVideosTable.raidType,
          boss: pgRaidVideosTable.boss,
        })
        .from(pgRaidVideosTable)
        .where(and(isNull(pgRaidVideosTable.classifiedAt), notInArray(pgRaidVideosTable.source, ["ranks_copy"])))
        .orderBy(asc(pgRaidVideosTable.id))
        .limit(limit),
    options,
  );
}

export type RaidVideoClassificationUpdate = {
  youtubeId: string;
  classification: RaidVideoClassification;
  isMock: boolean;
  score: number | null;
  terrain: string | null;
  /** Fills an unknown defense type only. */
  defenseType: string | null;
};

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
    async (db) =>
      db.transaction(async (tx) => {
        const t = pgRaidVideosTable;
        for (const update of updates) {
          await tx
            .update(t)
            .set({
              classification: update.classification,
              classifiedAt,
              isMock: update.isMock,
              score: sql`COALESCE(${t.score}, ${update.score})`,
              terrain: sql`COALESCE(${t.terrain}, ${update.terrain})`,
              defenseType: update.defenseType
                ? sql`CASE WHEN ${t.defenseType} = 'unknown' THEN ${update.defenseType} ELSE ${t.defenseType} END`
                : t.defenseType,
              updatedAt: sql`now()`,
            })
            .where(eq(t.youtubeId, update.youtubeId));
        }
      }),
    options,
  );
}

export type RaidVideoForDescriptionParties = { youtubeId: string; title: string; description: string };

/** Videos whose description was never read for parties and that have no TL Search formation. */
export async function listRaidVideosForDescriptionParties(
  env: Pick<Env, "HYPERDRIVE">,
  limit: number,
  options: PostgresRaidVideoOptions = {},
): Promise<RaidVideoForDescriptionParties[]> {
  return withRaidVideoDatabase(
    env,
    "list_for_description_parties",
    async (db) => {
      const rows = await db
        .select({
          youtubeId: pgRaidVideosTable.youtubeId,
          title: pgRaidVideosTable.title,
          description: pgRaidVideosTable.description,
        })
        .from(pgRaidVideosTable)
        .where(
          and(
            isNull(pgRaidVideosTable.descriptionPartiesCheckedAt),
            isNotNull(pgRaidVideosTable.description),
            sql`${pgRaidVideosTable.description} <> ''`,
            sql`NOT EXISTS (SELECT 1 FROM ${pgRaidVideoSourcePartiesTable} WHERE ${pgRaidVideoSourcePartiesTable.youtubeId} = ${pgRaidVideosTable.youtubeId} AND ${pgRaidVideoSourcePartiesTable.source} = 'tl_search')`,
          ),
        )
        .orderBy(asc(pgRaidVideosTable.id))
        .limit(limit);
      return rows.map((row) => ({ ...row, description: row.description ?? "" }));
    },
    options,
  );
}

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
        await tx
          .update(pgRaidVideosTable)
          .set({ descriptionPartiesCheckedAt: checkedAt, updatedAt: sql`now()` })
          .where(inArray(pgRaidVideosTable.youtubeId, checkedYoutubeIds));
        if (found.length === 0) return;
        const added = await tx
          .insert(pgRaidVideoSourcePartiesTable)
          .values(
            found.map((entry) => ({
              youtubeId: entry.youtubeId,
              source: "description" as const,
              parties: entry.parties,
            })),
          )
          .onConflictDoNothing({
            target: [pgRaidVideoSourcePartiesTable.youtubeId, pgRaidVideoSourcePartiesTable.source],
          })
          .returning({ youtubeId: pgRaidVideoSourcePartiesTable.youtubeId });
        await resetRankMatchForNewParties(
          tx,
          added.map((row) => row.youtubeId),
        );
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
        })
        .from(t)
        .where(
          and(
            sql`EXISTS (SELECT 1 FROM ${pgRaidVideoSourcePartiesTable} WHERE ${pgRaidVideoSourcePartiesTable.youtubeId} = ${t.youtubeId})`,
            or(isNull(t.rankMatchedAt), and(eq(t.rankMatchRanksLoaded, false), lt(t.rankMatchedAt, runStartedAt))),
          ),
        )
        .orderBy(asc(t.id))
        .limit(limit);
      if (rows.length === 0) return [];
      const partyRows = await db
        .select({
          youtubeId: pgRaidVideoSourcePartiesTable.youtubeId,
          source: pgRaidVideoSourcePartiesTable.source,
          parties: pgRaidVideoSourcePartiesTable.parties,
        })
        .from(pgRaidVideoSourcePartiesTable)
        .where(
          inArray(
            pgRaidVideoSourcePartiesTable.youtubeId,
            rows.map((row) => row.youtubeId),
          ),
        );
      return rows.map((row) => ({
        ...row,
        publishedAt: normalizeInstant(row.publishedAt),
        sourceParties: partyRows
          .filter((party) => party.youtubeId === row.youtubeId)
          .sort(compareSource)
          .map(({ source, parties }) => ({ source, parties })),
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
        const youtubeIds = results.map((result) => result.youtubeId);
        await tx.delete(pgRaidVideoRankMatchesTable).where(inArray(pgRaidVideoRankMatchesTable.youtubeId, youtubeIds));
        await tx.delete(pgRaidVideoRankHintsTable).where(inArray(pgRaidVideoRankHintsTable.youtubeId, youtubeIds));
        for (const result of results) {
          await tx
            .update(pgRaidVideosTable)
            .set({
              rankMatchRaidType: result.matchRaidType,
              rankMatchSeason: result.matchSeason,
              rankMatchRanksLoaded: result.ranksLoaded,
              rankMatchedAt: matchedAt,
              updatedAt: sql`now()`,
            })
            .where(eq(pgRaidVideosTable.youtubeId, result.youtubeId));
        }
        const matches = results.flatMap((result) =>
          result.rankMatch ? [{ youtubeId: result.youtubeId, ...result.rankMatch }] : [],
        );
        if (matches.length > 0) await tx.insert(pgRaidVideoRankMatchesTable).values(matches);
        const hints = results.flatMap((result) =>
          !result.rankMatch && result.rankHint ? [{ youtubeId: result.youtubeId, rank: result.rankHint.rank }] : [],
        );
        if (hints.length > 0) await tx.insert(pgRaidVideoRankHintsTable).values(hints);
      }),
    options,
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Source blocks

export type RaidVideoSourceBlock = { source: string; status: number; message: string; blockedAt: string };

export async function findRaidVideoSourceBlock(
  env: Pick<Env, "HYPERDRIVE">,
  source: string,
  options: PostgresRaidVideoOptions = {},
): Promise<RaidVideoSourceBlock | null> {
  return withRaidVideoDatabase(
    env,
    "find_source_block",
    async (db) => {
      const [row] = await db
        .select({
          source: pgRaidVideoSourceBlocksTable.source,
          status: pgRaidVideoSourceBlocksTable.status,
          message: pgRaidVideoSourceBlocksTable.message,
          blockedAt: pgRaidVideoSourceBlocksTable.blockedAt,
        })
        .from(pgRaidVideoSourceBlocksTable)
        .where(eq(pgRaidVideoSourceBlocksTable.source, source))
        .limit(1);
      return row ? { ...row, blockedAt: normalizeInstant(row.blockedAt) } : null;
    },
    options,
  );
}

/** Records that a source answered 403/429. An existing block keeps its first answer. */
export async function blockRaidVideoSource(
  env: Pick<Env, "HYPERDRIVE">,
  block: RaidVideoSourceBlock,
  options: PostgresRaidVideoOptions = {},
): Promise<void> {
  await withRaidVideoDatabase(
    env,
    "block_source",
    async (db) => {
      await db.insert(pgRaidVideoSourceBlocksTable).values(block).onConflictDoNothing();
    },
    options,
  );
}
