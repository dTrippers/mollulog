import {
  type EventScheduleRow,
  type MainStoryScheduleRow,
  type RaidRowSeason,
  readEventScheduleRows,
  readMainStoryScheduleRows,
  type SqlQuery,
} from "@dtrippers/mollulog-sdk";
import { and, asc, type Column, eq, gt, inArray, isNotNull, isNull, or, type SQL, sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { pgTimelineContentRecruitmentGroupsTable, pgTimelineContentsTable } from "~/db/postgres/schema";
import type {
  TimelineAutoSyncExistingRow,
  TimelineAutoSyncPlan,
  TimelineAutoSyncSchedule,
  TimelineAutoSyncUpdateMatch,
} from "~/domain/timeline-auto-sync";
import {
  type RunType,
  type TimelineContent,
  type TimelineContentType,
  toTimelineContent,
} from "~/domain/timeline-content";
import { normalizeTimelineContentNames } from "~/domain/timeline-content-name-i18n";
import { normalizeInstant, type UtcIsoString } from "~/lib/date-time";
import { createPostgresClient, type PostgresClientFactory, withPostgresClient } from "~/lib/postgres.server";

type PostgresTimelineContentRow = typeof pgTimelineContentsTable.$inferSelect;

/** A content's confirmed `timeline_content_recruitment_groups` row, as `selectContents` reads it. */
type ConfirmedGroupColumns = { id: number | null; recruitmentGroupUid: string | null; studentUids: string[] | null };

type ContentWithConfirmedGroup = { content: PostgresTimelineContentRow; group: ConfirmedGroupColumns };

export type PostgresTimelineContentsOptions = {
  ctx?: ExecutionContext;
  createClient?: PostgresClientFactory;
};

/** A raid row with its raid columns, which the general row shape leaves out. */
export type TimelineRaidRow = TimelineContent & { raidSeason: RaidRowSeason };

function normalizePostgresInstant(value: string | Date): UtcIsoString {
  return normalizeInstant(value instanceof Date ? value.toISOString() : value);
}

function toDomain({ content: row, group }: ContentWithConfirmedGroup): TimelineContent {
  return toTimelineContent({
    uid: row.uid,
    nameI18n: normalizeTimelineContentNames(row.nameI18n),
    startAt: normalizePostgresInstant(row.startAt),
    endAt: row.endAt ? normalizePostgresInstant(row.endAt) : null,
    endless: row.endless,
    imageUrl: row.imageUrl,
    imageBlurhash: row.imageBlurhash,
    videos: row.videos,
    contentType: row.contentType as TimelineContentType,
    runType: row.runType as RunType,
    occurrence: row.occurrence,
    contentUid: row.contentUid,
    shopContentUid: row.shopContentUid,
    recruitmentGroupUid: group.recruitmentGroupUid,
    recruitmentGroupStudentUids: group.recruitmentGroupUid === null ? null : group.studentUids,
    confirmed: row.confirmed,
    isSpoiler: row.isSpoiler,
    tags: row.tags,
    earnablePyroxene: row.earnablePyroxene,
    featuredUntil: row.featuredUntil ? normalizePostgresInstant(row.featuredUntil) : null,
  });
}

/**
 * The rows of `timeline_contents` that match `where`, each with its confirmed `timeline_content_recruitment_groups`
 * row (a row with a `recruitment_group_uid`), in start and uid order. A content's confirmed group is read only from
 * that table. A content with more than one confirmed row breaks the rule Yuuka's form keeps, and the read fails.
 */
async function selectContents(db: NodePgDatabase, where: SQL | undefined): Promise<ContentWithConfirmedGroup[]> {
  const table = pgTimelineContentsTable;
  const link = pgTimelineContentRecruitmentGroupsTable;
  const rows = await db
    .select({
      content: table,
      group: { id: link.id, recruitmentGroupUid: link.recruitmentGroupUid, studentUids: link.studentUids },
    })
    .from(table)
    .leftJoin(link, and(eq(link.timelineContentUid, table.uid), isNotNull(link.recruitmentGroupUid)))
    .where(where)
    .orderBy(asc(table.startAt), asc(table.uid), asc(link.id));
  const byUid = new Map<string, ContentWithConfirmedGroup>();
  for (const row of rows) {
    const group = row.group ?? { id: null, recruitmentGroupUid: null, studentUids: null };
    const existing = byUid.get(row.content.uid);
    if (existing) {
      throw new Error(
        `timeline content ${row.content.uid} has more than one confirmed timeline_content_recruitment_groups row: ${existing.group.id}, ${group.id}`,
      );
    }
    byUid.set(row.content.uid, { content: row.content, group });
  }
  return [...byUid.values()];
}

async function selectRows<T>(
  env: Pick<Env, "HYPERDRIVE">,
  queryName: string,
  select: (db: NodePgDatabase) => Promise<T[]>,
  options: PostgresTimelineContentsOptions = {},
): Promise<T[]> {
  const { ctx, createClient = createPostgresClient } = options;
  return withPostgresClient(
    env,
    async (client) => {
      const execute = async (span?: { setAttribute(name: string, value: string | number | boolean): void }) => {
        span?.setAttribute("db.system.name", "postgresql");
        span?.setAttribute("db.operation.name", "select");
        span?.setAttribute("db.collection.name", "timeline_contents");
        span?.setAttribute("timeline.query_name", queryName);
        const rows = await select(drizzle(client));
        span?.setAttribute("db.response.returned_rows", rows.length);
        return rows;
      };
      return ctx ? ctx.tracing.enterSpan(`postgres.timeline_contents.${queryName}`, execute) : execute();
    },
    createClient,
    ctx,
  );
}

/** Runs one of the package's `timeline_contents` readers on one client, traced like `selectRows`. */
async function readWithPackage<T extends unknown[]>(
  env: Pick<Env, "HYPERDRIVE">,
  queryName: string,
  read: (query: SqlQuery) => Promise<T>,
  options: PostgresTimelineContentsOptions = {},
): Promise<T> {
  const { ctx, createClient = createPostgresClient } = options;
  return withPostgresClient(
    env,
    async (client) => {
      const query: SqlQuery = async (text, params) => (await client.query(text, [...params])).rows;
      const execute = async (span?: { setAttribute(name: string, value: string | number | boolean): void }) => {
        span?.setAttribute("db.system.name", "postgresql");
        span?.setAttribute("db.operation.name", "select");
        span?.setAttribute("db.collection.name", "timeline_contents");
        span?.setAttribute("timeline.query_name", queryName);
        const rows = await read(query);
        span?.setAttribute("db.response.returned_rows", rows.length);
        return rows;
      };
      return ctx ? ctx.tracing.enterSpan(`postgres.timeline_contents.${queryName}`, execute) : execute();
    },
    createClient,
    ctx,
  );
}

function mapRows(rows: ContentWithConfirmedGroup[]): TimelineContent[] {
  return rows.map(toDomain);
}

export async function getPostgresTimelineContent(
  env: Pick<Env, "HYPERDRIVE">,
  uid: string,
  options: PostgresTimelineContentsOptions = {},
): Promise<TimelineContent | null> {
  const rows = await selectRows(
    env,
    "get_by_uid",
    (db) => selectContents(db, eq(pgTimelineContentsTable.uid, uid)),
    options,
  );
  return rows[0] ? toDomain(rows[0]) : null;
}

export async function getPostgresTimelineContentsByUids(
  env: Pick<Env, "HYPERDRIVE">,
  uids: string[],
  options: PostgresTimelineContentsOptions = {},
): Promise<TimelineContent[]> {
  const uniqueUids = [...new Set(uids)];
  if (uniqueUids.length === 0) return [];
  return mapRows(
    await selectRows(
      env,
      "get_by_uids",
      (db) => selectContents(db, inArray(pgTimelineContentsTable.uid, uniqueUids)),
      options,
    ),
  );
}

/** Every raid row with its raid columns. A reader of a period applies it to the dates the rule gives. */
export async function getPostgresRaidRows(
  env: Pick<Env, "HYPERDRIVE">,
  options: PostgresTimelineContentsOptions = {},
): Promise<TimelineRaidRow[]> {
  const table = pgTimelineContentsTable;
  const rows = await selectRows(
    env,
    "get_raid_rows",
    (db) => selectContents(db, eq(table.contentType, "raid")),
    options,
  );
  return rows.map((row) => ({
    ...toDomain(row),
    raidSeason: { glRaidSeasonIndex: row.content.glRaidSeasonIndex },
  }));
}

/** Every row of `contentTypes`. A reader of a period applies it to the dates the rule gives. */
export async function getPostgresTimelineContentsByContentTypes(
  env: Pick<Env, "HYPERDRIVE">,
  contentTypes: TimelineContentType[],
  options: PostgresTimelineContentsOptions = {},
): Promise<TimelineContent[]> {
  if (contentTypes.length === 0) return [];
  return mapRows(
    await selectRows(
      env,
      "get_by_content_types",
      (db) => selectContents(db, inArray(pgTimelineContentsTable.contentType, contentTypes)),
      options,
    ),
  );
}

export async function getPostgresTimelineContentsByContentUids(
  env: Pick<Env, "HYPERDRIVE">,
  contentUids: string[],
  options: PostgresTimelineContentsOptions = {},
): Promise<TimelineContent[]> {
  const uniqueContentUids = [...new Set(contentUids)];
  if (uniqueContentUids.length === 0) return [];
  return mapRows(
    await selectRows(
      env,
      "get_by_content_uids",
      (db) => selectContents(db, inArray(pgTimelineContentsTable.contentUid, uniqueContentUids)),
      options,
    ),
  );
}

/**
 * The contents whose confirmed `timeline_content_recruitment_groups` row names any of `recruitmentGroupUids`.
 */
export async function getPostgresTimelineContentsByRecruitmentGroupUids(
  env: Pick<Env, "HYPERDRIVE">,
  recruitmentGroupUids: string[],
  options: PostgresTimelineContentsOptions = {},
): Promise<TimelineContent[]> {
  const uniqueUids = [...new Set(recruitmentGroupUids)];
  if (uniqueUids.length === 0) return [];
  return mapRows(
    await selectRows(
      env,
      "get_by_recruitment_group_uids",
      (db) =>
        selectContents(
          db,
          inArray(
            pgTimelineContentsTable.uid,
            db
              .select({ uid: pgTimelineContentRecruitmentGroupsTable.timelineContentUid })
              .from(pgTimelineContentRecruitmentGroupsTable)
              .where(inArray(pgTimelineContentRecruitmentGroupsTable.recruitmentGroupUid, uniqueUids)),
          ),
        ),
      options,
    ),
  );
}

export async function getPostgresAllTimelineContentsMeta(
  env: Pick<Env, "HYPERDRIVE">,
  options: PostgresTimelineContentsOptions = {},
): Promise<TimelineContent[]> {
  return mapRows(await selectRows(env, "get_all_meta", (db) => selectContents(db, undefined), options));
}

/** Rows the auto sync compares against: every row of the content type, and the rows holding `uids`. */
export async function getPostgresTimelineAutoSyncRows(
  env: Pick<Env, "HYPERDRIVE">,
  contentType: TimelineContentType,
  uids: readonly string[],
  options: PostgresTimelineContentsOptions = {},
): Promise<TimelineAutoSyncExistingRow[]> {
  const ofType = eq(pgTimelineContentsTable.contentType, contentType);
  const rows = await selectRows(
    env,
    "get_auto_sync_rows",
    (db) =>
      db
        .select({
          uid: pgTimelineContentsTable.uid,
          contentType: pgTimelineContentsTable.contentType,
          contentUid: pgTimelineContentsTable.contentUid,
          runType: pgTimelineContentsTable.runType,
          occurrence: pgTimelineContentsTable.occurrence,
          startAt: pgTimelineContentsTable.startAt,
          endAt: pgTimelineContentsTable.endAt,
          endless: pgTimelineContentsTable.endless,
        })
        .from(pgTimelineContentsTable)
        .where(uids.length > 0 ? or(ofType, inArray(pgTimelineContentsTable.uid, [...uids])) : ofType),
    options,
  );
  return rows.map((row) => ({
    ...row,
    startAt: normalizePostgresInstant(row.startAt),
    endAt: row.endAt ? normalizePostgresInstant(row.endAt) : null,
  }));
}

/** The row is updated only while it still has the key the sync found it by. */
function updateMatchCondition(match: TimelineAutoSyncUpdateMatch) {
  const table = pgTimelineContentsTable;
  return and(
    eq(table.contentType, match.contentType),
    eq(table.contentUid, match.contentUid),
    eq(table.runType, match.runType),
    match.occurrence === null ? isNull(table.occurrence) : eq(table.occurrence, match.occurrence),
  );
}

/**
 * The row is updated only while it still has the schedule the plan was computed from. Compared at millisecond
 * precision, the precision the read keeps.
 */
function readScheduleCondition(schedule: TimelineAutoSyncSchedule) {
  const table = pgTimelineContentsTable;
  const sameInstant = (column: Column, value: UtcIsoString) =>
    sql`date_trunc('milliseconds', ${column}) = ${new Date(value).toISOString()}::timestamptz`;
  return and(
    sameInstant(table.startAt, schedule.startAt),
    schedule.endAt === null ? isNull(table.endAt) : sameInstant(table.endAt, schedule.endAt),
    eq(table.endless, schedule.endless),
  );
}

/** Applies a plan and returns the uids of the rows it actually created and updated. */
export async function applyPostgresTimelineAutoSyncPlan(
  env: Pick<Env, "HYPERDRIVE">,
  plan: Pick<TimelineAutoSyncPlan, "creates" | "updates" | "updateStartedRows">,
  now: UtcIsoString,
  options: PostgresTimelineContentsOptions = {},
): Promise<{ createdUids: string[]; updatedUids: string[] }> {
  if (plan.creates.length === 0 && plan.updates.length === 0) {
    return { createdUids: [], updatedUids: [] };
  }

  const { ctx, createClient = createPostgresClient } = options;
  const writtenAt = new Date(now);
  return withPostgresClient(
    env,
    (client) =>
      drizzle(client).transaction(async (tx) => {
        const { creates } = plan;
        let createdUids: string[] = [];
        if (creates.length > 0) {
          const inserted = await tx
            .insert(pgTimelineContentsTable)
            .values(
              creates.map((row) => ({
                uid: row.uid,
                contentType: row.contentType,
                contentUid: row.contentUid,
                runType: row.runType,
                occurrence: row.occurrence,
                nameI18n: row.nameI18n,
                startAt: new Date(row.startAt),
                endAt: row.endAt ? new Date(row.endAt) : null,
                endless: row.endless,
                confirmed: row.confirmed,
                createdAt: writtenAt,
                updatedAt: writtenAt,
              })),
            )
            // An admin may create a row between the read and this write, with the same uid or with another uid for the
            // same BAQL record (`timeline_contents_content_run_uidx`); their row wins either way, and the rest of the
            // run is written.
            .onConflictDoNothing()
            .returning({ uid: pgTimelineContentsTable.uid });
          createdUids = inserted.map((row) => row.uid);
        }

        const updatedUids: string[] = [];
        for (const row of plan.updates) {
          const conditions = [
            eq(pgTimelineContentsTable.uid, row.uid),
            updateMatchCondition(row.match),
            readScheduleCondition(row.readSchedule),
          ];
          // Unless the source updates started rows, a row that started meanwhile is history and stays as it is.
          if (!plan.updateStartedRows) conditions.push(gt(pgTimelineContentsTable.startAt, writtenAt));
          const updated = await tx
            .update(pgTimelineContentsTable)
            .set({
              startAt: new Date(row.startAt),
              endAt: row.endAt ? new Date(row.endAt) : null,
              endless: row.endless,
              updatedAt: writtenAt,
            })
            .where(and(...conditions))
            .returning({ uid: pgTimelineContentsTable.uid });
          updatedUids.push(...updated.map((updatedRow) => updatedRow.uid));
        }
        return { createdUids, updatedUids };
      }),
    createClient,
    ctx,
  );
}

/**
 * The rows that name one of `eventUids` as a Korean-server event schedule source (`readEventScheduleRows` of
 * `@dtrippers/mollulog-sdk`): `event` rows with that `content_uid`, and any row with that `shop_content_uid`.
 */
export async function getPostgresEventScheduleRows(
  env: Pick<Env, "HYPERDRIVE">,
  eventUids: readonly string[],
  options: PostgresTimelineContentsOptions = {},
): Promise<EventScheduleRow[]> {
  if (eventUids.length === 0) return [];
  return readWithPackage(env, "get_event_schedule_rows", (query) => readEventScheduleRows(query, { eventUids }), options);
}

/** Every row that names an event (`readEventScheduleRows` of `@dtrippers/mollulog-sdk`, unfiltered). */
export async function getPostgresAllEventScheduleRows(
  env: Pick<Env, "HYPERDRIVE">,
  options: PostgresTimelineContentsOptions = {},
): Promise<EventScheduleRow[]> {
  return readWithPackage(env, "get_all_event_schedule_rows", (query) => readEventScheduleRows(query), options);
}

/** The `main_story` rows with a `content_uid` (`readMainStoryScheduleRows` of `@dtrippers/mollulog-sdk`). */
export async function getPostgresMainStoryScheduleRows(
  env: Pick<Env, "HYPERDRIVE">,
  options: PostgresTimelineContentsOptions = {},
): Promise<MainStoryScheduleRow[]> {
  return readWithPackage(env, "get_main_story_schedule_rows", (query) => readMainStoryScheduleRows(query), options);
}
