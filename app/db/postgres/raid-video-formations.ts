import { type SQL, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import {
  type RaidFormationParties,
  type RaidFormationScoreRange,
  type RaidFormationSort,
  type RaidFormationVideoPosition,
  raidFormationBoss,
  raidFormationBossUids,
  raidFormationId,
} from "~/domain/raid-formation";
import { LEGACY_BOSS_UIDS } from "~/domain/raid-score";
import { createPostgresClient, type PostgresClientFactory, withPostgresClient } from "~/lib/postgres.server";

export type RaidVideoFormationOptions = {
  ctx?: ExecutionContext;
  createClient?: PostgresClientFactory;
};

/**
 * A season's video window, as the season video pages pick their videos: the same raid type and boss, one of the
 * season's defense types, and an upload from the Japanese season's start until 28 days later.
 */
export type RaidVideoSeasonWindow = {
  raidType: string;
  boss: string;
  defenseTypes: string[];
  terrain: string;
  from: string;
  to: string;
};

export type RaidVideoFormationFilters = {
  boss?: string | null;
  defenseType?: string | null;
  /** Matches a video's terrain (`effectiveTerrain`). */
  terrain?: string | null;
  /** The seasons a video's terrain is read from first; without them, a video's terrain comes from the video alone. */
  seasonWindows?: RaidVideoSeasonWindow[];
  autoOnly?: boolean;
  /** A score range for a difficulty; null leaves every video out (a difficulty without a score rule). */
  score?: { gte?: number; lt?: number } | null;
};

export type RaidVideoFormationRow = {
  boss: string;
  /** The videos' terrain (`effectiveTerrain`), or null when none of its sources tells it. */
  terrain: string | null;
  defenseType: string;
  key: string;
  /** The latest real upload date, or null. */
  latestAt: string | null;
  /** The best video score (`videoScore`), or null when no video has one. */
  bestScore: number | null;
  /** The lowest and highest video scores, or null when no video has one. */
  scoreRange: RaidFormationScoreRange | null;
  videoCount: number;
};

export type RaidFormationVideo = {
  youtubeId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  /** Null when YouTube gave no real date (stored as 0001-01-01). */
  publishedAt: string | null;
  raidType: string;
  score: number | null;
  /** The score read from the title, rounded as it states it; shown only when the exact score is unknown. */
  approximateScore: number | null;
  /** The official rank the video matched, or null. */
  rank: number | null;
  parties: RaidFormationParties;
  /**
   * The total tier (1–9) each slot of `parties` was cleared with, in the same order, or null when the parties did not
   * come from the official rank entry. A slot whose tier the entry did not give is null.
   */
  partyTiers: (number | null)[][] | null;
};

// A real upload date is after this; the collector stores 0001-01-01 when YouTube gave none.
const REAL_DATE_FLOOR = "2000-01-01T00:00:00Z";

function toIso(value: string | Date | null): string | null {
  return value === null ? null : new Date(value).toISOString();
}

/**
 * The score a formation's videos filter, sort, and range by: the exact score, else the approximate one, as the raid
 * video pages use it.
 */
const videoScore = sql`COALESCE(v.score, v.approximate_score)`;

// The video's boss as formations group it (`raidFormationBoss`): an older uid becomes the boss's own.
const normalizedBoss = sql`(CASE v.boss ${sql.join(
  Object.entries(LEGACY_BOSS_UIDS).map(([legacy, boss]) => sql`WHEN ${legacy}::text THEN ${boss}::text`),
  sql` `,
)} ELSE v.boss END)`;

/**
 * A video's terrain: the terrain of the latest season window it falls in (the same raid type and boss, one of the
 * season's defense types, published within the window), else the terrain the title classifier read from it, else the
 * stored terrain. The stored terrain of a copied row can be wrong where the classifier read the title right, so it
 * comes last. Null when none of them tells it.
 */
function effectiveTerrain(seasonWindows: RaidVideoSeasonWindow[]): SQL {
  const windows = JSON.stringify(
    seasonWindows.map((window) => ({
      raid_type: window.raidType,
      boss: raidFormationBoss(window.boss),
      defense_types: window.defenseTypes,
      terrain: window.terrain,
      starts_at: window.from,
      ends_at: window.to,
    })),
  );
  return sql`COALESCE((
      SELECT s.terrain
      FROM jsonb_to_recordset(${windows}::jsonb)
        AS s(raid_type text, boss text, defense_types text[], terrain text, starts_at timestamptz, ends_at timestamptz)
      WHERE s.raid_type = v.raid_type AND s.boss = ${normalizedBoss} AND v.defense_type = ANY(s.defense_types)
        AND v.published_at >= s.starts_at AND v.published_at < s.ends_at
      ORDER BY s.starts_at DESC
      LIMIT 1
    ), NULLIF(v.classification->>'terrain', ''), NULLIF(v.terrain, ''))`;
}

/**
 * The videos with parties that pass the filters, each with its terrain and formation key. Parties come from the
 * official rank entry first, then the description, then TL Search, as the raid video pages read them. Keys sort with
 * the C collation so they match `raidFormationKey`.
 */
function keyedVideos(filters: RaidVideoFormationFilters, extraCondition?: SQL): SQL {
  const conditions: SQL[] = [sql`TRUE`];
  if (filters.boss) {
    const uids = raidFormationBossUids(filters.boss);
    conditions.push(
      sql`v.boss IN (${sql.join(
        uids.map((uid) => sql`${uid}`),
        sql`, `,
      )})`,
    );
  }
  if (filters.defenseType) conditions.push(sql`v.defense_type = ${filters.defenseType}`);
  if (filters.autoOnly) conditions.push(sql`(v.classification->>'auto')::boolean IS TRUE`);
  if (filters.score === null) conditions.push(sql`FALSE`);
  if (filters.score?.gte !== undefined) conditions.push(sql`${videoScore} >= ${filters.score.gte}`);
  if (filters.score?.lt !== undefined) conditions.push(sql`${videoScore} < ${filters.score.lt}`);
  if (extraCondition) conditions.push(extraCondition);
  // The terrain is worked out once per video in `src` and filtered on in `keyed`.
  const terrainCondition = filters.terrain ? sql`src.terrain = ${filters.terrain}` : sql`TRUE`;
  return sql`
    src AS (
      SELECT v.youtube_id, v.title, v.channel_title, v.thumbnail_url, v.raid_type, ${normalizedBoss} AS boss,
        v.defense_type, ${effectiveTerrain(filters.seasonWindows ?? [])} AS terrain, v.score, v.approximate_score,
        ${videoScore} AS video_score,
        CASE
          WHEN v.published_at > ${REAL_DATE_FLOOR}::timestamptz THEN date_trunc('milliseconds', v.published_at)
        END AS published_at,
        (v.rank_match->>'finalRank')::int AS rank,
        CASE
          WHEN jsonb_array_length(COALESCE(v.rank_match->'parties', '[]'::jsonb)) > 0 THEN (
            SELECT jsonb_agg((
              SELECT COALESCE(jsonb_agg(s->'uid'), '[]'::jsonb)
              FROM jsonb_array_elements(p->'students') s
              WHERE jsonb_typeof(s) = 'object'
            ))
            FROM jsonb_array_elements(v.rank_match->'parties') p
          )
          WHEN jsonb_array_length(COALESCE(v.description_parties, '[]'::jsonb)) > 0 THEN v.description_parties
          ELSE v.tl_search_parties
        END AS parties,
        -- The total tier of each slot of the parties, in the same order, when they come from the official rank entry;
        -- the description and TL Search give no tiers.
        CASE
          WHEN jsonb_array_length(COALESCE(v.rank_match->'parties', '[]'::jsonb)) > 0 THEN (
            SELECT jsonb_agg((
              SELECT COALESCE(jsonb_agg(to_jsonb(
                (s->>'tier')::int + COALESCE((s->>'weaponTier')::int, 0)
              ) ORDER BY si), '[]'::jsonb)
              FROM jsonb_array_elements(p->'students') WITH ORDINALITY AS st(s, si)
              WHERE jsonb_typeof(s) = 'object'
            ) ORDER BY pi)
            FROM jsonb_array_elements(v.rank_match->'parties') WITH ORDINALITY AS pt(p, pi)
          )
        END AS party_tiers
      FROM raid_videos v
      WHERE ${sql.join(conditions, sql` AND `)}
    ),
    keyed AS (
      SELECT src.*, (
        SELECT string_agg(pk, '|' ORDER BY pk COLLATE "C")
        FROM (
          SELECT string_agg(u, ',' ORDER BY u COLLATE "C") AS pk
          FROM jsonb_array_elements(src.parties) WITH ORDINALITY AS p(party, i), jsonb_array_elements_text(p.party) u
          GROUP BY p.i
        ) x
      ) AS fkey
      FROM src
      WHERE jsonb_array_length(COALESCE(src.parties, '[]'::jsonb)) > 0 AND ${terrainCondition}
    )`;
}

type FormationRow = {
  boss: string;
  terrain: string | null;
  defense_type: string;
  fkey: string;
  latest_at: string | Date | null;
  best_score: string | number | null;
  min_score: string | number | null;
  min_approximate: boolean | null;
  max_approximate: boolean | null;
  video_count: string | number;
};

/**
 * Every formation the filtered videos used, with its latest upload, score range, and video count. An end of the range
 * counts as approximate only when no video with that score has its exact score.
 */
export async function listRaidVideoFormationRows(
  env: Pick<Env, "HYPERDRIVE">,
  filters: RaidVideoFormationFilters,
  options: RaidVideoFormationOptions = {},
): Promise<RaidVideoFormationRow[]> {
  const { ctx, createClient = createPostgresClient } = options;
  const statement = sql`
    WITH ${keyedVideos(filters)}
    SELECT boss, terrain, defense_type, fkey, max(published_at) AS latest_at, max(video_score) AS best_score,
      min(video_score) AS min_score,
      (array_agg(score IS NULL ORDER BY video_score ASC, score IS NULL ASC) FILTER (WHERE video_score IS NOT NULL))[1]
        AS min_approximate,
      (array_agg(score IS NULL ORDER BY video_score DESC, score IS NULL ASC) FILTER (WHERE video_score IS NOT NULL))[1]
        AS max_approximate,
      count(*) AS video_count
    FROM keyed
    WHERE fkey IS NOT NULL
    GROUP BY boss, terrain, defense_type, fkey`;
  return withPostgresClient(
    env,
    async (client) => {
      const run = async () => {
        const result = await drizzle(client).execute<FormationRow>(statement);
        return result.rows.map((row): RaidVideoFormationRow => {
          const bestScore = row.best_score === null ? null : Number(row.best_score);
          return {
            boss: row.boss,
            terrain: row.terrain,
            defenseType: row.defense_type,
            key: row.fkey,
            latestAt: toIso(row.latest_at),
            bestScore,
            scoreRange:
              bestScore === null || row.min_score === null
                ? null
                : {
                    min: { value: Number(row.min_score), approximate: row.min_approximate === true },
                    max: { value: bestScore, approximate: row.max_approximate === true },
                  },
            videoCount: Number(row.video_count),
          };
        });
      };
      return ctx ? ctx.tracing.enterSpan("postgres.raid_videos.list_formations", run) : run();
    },
    createClient,
    ctx,
  );
}

type VideoRow = {
  boss: string;
  terrain: string | null;
  defense_type: string;
  fkey: string;
  youtube_id: string;
  title: string;
  channel_title: string;
  thumbnail_url: string;
  published_at: string | Date | null;
  raid_type: string;
  score: string | number | null;
  approximate_score: string | number | null;
  rank: number | null;
  parties: RaidFormationParties;
  party_tiers: (number | null)[][] | null;
};

export type RaidFormationVideosQuery = {
  /** The formations to page, each by its terrain too; a null terrain asks for the videos whose terrain is unknown. */
  formations: { boss: string; terrain: string | null; defenseType: string; key: string }[];
  sort: RaidFormationSort;
  /** The video the returned ones follow in the order (for one formation), or null for the first videos. */
  after: RaidFormationVideoPosition | null;
  limit: number;
};

export type RaidFormationVideoPage = {
  videos: RaidFormationVideo[];
  /** The last returned video's position when more follow it, or null. */
  next: RaidFormationVideoPosition | null;
};

/**
 * The filtered videos of each given formation, in the chosen order, `limit` of them after `after`, keyed by
 * `raidFormationId`. Paging by the last video's position rather than a count keeps a newly arrived video from
 * repeating or skipping one.
 */
export async function listRaidFormationVideoRows(
  env: Pick<Env, "HYPERDRIVE">,
  filters: RaidVideoFormationFilters,
  query: RaidFormationVideosQuery,
  options: RaidVideoFormationOptions = {},
): Promise<Map<string, RaidFormationVideoPage>> {
  const { ctx, createClient = createPostgresClient } = options;
  const byFormation = new Map<string, RaidFormationVideoPage>();
  if (query.formations.length === 0) return byFormation;
  const formations = JSON.stringify(
    query.formations.map((formation) => ({
      boss: raidFormationBoss(formation.boss),
      terrain: formation.terrain,
      defense_type: formation.defenseType,
      fkey: formation.key,
    })),
  );
  // The order, with a missing score or date last: as sort keys, a missing score is below every score and a missing
  // date below every date. youtube_id is unique, so it settles every tie. The score is `videoScore`, which a cursor's
  // score also is.
  const scoreKey = sql`COALESCE(k.video_score, -1)`;
  const dateKey = sql`COALESCE(k.published_at, '-infinity'::timestamptz)`;
  const videoOrder =
    query.sort === "score" ? sql`${scoreKey} DESC, ${dateKey} DESC, k.youtube_id` : sql`${dateKey} DESC, k.youtube_id`;
  const after = query.after;
  let afterCondition = sql`TRUE`;
  if (after) {
    const afterDate = sql`COALESCE(${after.publishedAt}::timestamptz, '-infinity'::timestamptz)`;
    const byDate = sql`(${dateKey} < ${afterDate} OR (${dateKey} = ${afterDate} AND k.youtube_id > ${after.youtubeId}))`;
    const afterScore = sql`COALESCE(${after.score}::bigint, -1)`;
    afterCondition =
      query.sort === "score"
        ? sql`(${scoreKey} < ${afterScore} OR (${scoreKey} = ${afterScore} AND ${byDate}))`
        : byDate;
  }
  // Only the bosses and armors of the asked formations need their keys worked out.
  const scope = sql`(${normalizedBoss}, v.defense_type) IN (
    SELECT f.boss, f.defense_type FROM jsonb_to_recordset(${formations}::jsonb) AS f(boss text, defense_type text)
  )`;
  const statement = sql`
    WITH ${keyedVideos(filters, scope)},
    wanted AS (
      SELECT DISTINCT boss, terrain, defense_type, fkey
      FROM jsonb_to_recordset(${formations}::jsonb) AS f(boss text, terrain text, defense_type text, fkey text)
    ),
    numbered AS (
      SELECT k.*,
        row_number() OVER (PARTITION BY k.boss, k.terrain, k.defense_type, k.fkey ORDER BY ${videoOrder}) AS n
      FROM keyed k JOIN wanted w ON w.boss = k.boss AND w.terrain IS NOT DISTINCT FROM k.terrain
        AND w.defense_type = k.defense_type AND w.fkey = k.fkey
      WHERE ${afterCondition}
    )
    SELECT boss, terrain, defense_type, fkey, youtube_id, title, channel_title, thumbnail_url, published_at, raid_type,
      score, approximate_score, rank, parties, party_tiers
    FROM numbered
    WHERE n <= ${query.limit + 1}
    ORDER BY boss, terrain, defense_type, fkey, n`;
  return withPostgresClient(
    env,
    async (client) => {
      const run = async () => {
        const result = await drizzle(client).execute<VideoRow>(statement);
        for (const row of result.rows) {
          const id = raidFormationId({
            boss: row.boss,
            terrain: row.terrain,
            defenseType: row.defense_type,
            key: row.fkey,
          });
          const page = byFormation.get(id) ?? { videos: [], next: null };
          byFormation.set(id, page);
          // One video past the limit only tells that more follow.
          if (page.videos.length === query.limit) {
            const last = page.videos[page.videos.length - 1];
            page.next = {
              score: last.score ?? last.approximateScore,
              publishedAt: last.publishedAt,
              youtubeId: last.youtubeId,
            };
            continue;
          }
          page.videos.push({
            youtubeId: row.youtube_id,
            title: row.title,
            channelTitle: row.channel_title,
            thumbnailUrl: row.thumbnail_url,
            publishedAt: toIso(row.published_at),
            raidType: row.raid_type,
            score: row.score === null ? null : Number(row.score),
            approximateScore: row.approximate_score === null ? null : Number(row.approximate_score),
            rank: row.rank,
            parties: row.parties,
            partyTiers: row.party_tiers,
          });
        }
        return byFormation;
      };
      return ctx ? ctx.tracing.enterSpan("postgres.raid_videos.list_formation_videos", run) : run();
    },
    createClient,
    ctx,
  );
}
