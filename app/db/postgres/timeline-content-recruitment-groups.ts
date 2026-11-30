import { type RecruitmentGroupRow, readRecruitmentGroupRows, type SqlQuery } from "@dtrippers/mollulog-sdk";
import { and, arrayContains, asc, inArray, isNotNull, type SQL } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { pgTimelineContentRecruitmentGroupsTable } from "~/db/postgres/schema";
import { createPostgresClient, type PostgresClientFactory, withPostgresClient } from "~/lib/postgres.server";

export type PostgresTimelineContentRecruitmentGroupsOptions = {
  ctx?: ExecutionContext;
  createClient?: PostgresClientFactory;
};

/** A confirmed `timeline_content_recruitment_groups` row: a timeline content that shows a BAQL group. */
export type ConfirmedRecruitmentGroupRow = {
  id: number;
  timelineContentUid: string;
  recruitmentGroupUid: string;
  /** The students the period shows as "픽업 외 모집 가능", in order; null when it shows none. */
  nonPickupStudentUids: string[] | null;
};

function selectConfirmedRows(
  env: Pick<Env, "HYPERDRIVE">,
  spanName: string,
  where: SQL | undefined,
  options: PostgresTimelineContentRecruitmentGroupsOptions,
): Promise<ConfirmedRecruitmentGroupRow[]> {
  const { ctx, createClient = createPostgresClient } = options;
  const table = pgTimelineContentRecruitmentGroupsTable;
  return withPostgresClient(
    env,
    async (client) => {
      const execute = async (span?: { setAttribute(name: string, value: string | number | boolean): void }) => {
        span?.setAttribute("db.system.name", "postgresql");
        span?.setAttribute("db.operation.name", "select");
        span?.setAttribute("db.collection.name", "timeline_content_recruitment_groups");
        const rows = await drizzle(client)
          .select({
            id: table.id,
            timelineContentUid: table.timelineContentUid,
            recruitmentGroupUid: table.recruitmentGroupUid,
            nonPickupStudentUids: table.nonPickupStudentUids,
          })
          .from(table)
          .where(and(isNotNull(table.recruitmentGroupUid), where))
          .orderBy(asc(table.id));
        span?.setAttribute("db.response.returned_rows", rows.length);
        return rows.flatMap((row) =>
          row.recruitmentGroupUid === null ? [] : [{ ...row, recruitmentGroupUid: row.recruitmentGroupUid }],
        );
      };
      return ctx ? ctx.tracing.enterSpan(spanName, execute) : execute();
    },
    createClient,
    ctx,
  );
}

/** The confirmed rows that name any of `recruitmentGroupUids`, by id. One statement; none when the list is empty. */
export async function getPostgresConfirmedRecruitmentGroupRows(
  env: Pick<Env, "HYPERDRIVE">,
  recruitmentGroupUids: readonly string[],
  options: PostgresTimelineContentRecruitmentGroupsOptions = {},
): Promise<ConfirmedRecruitmentGroupRow[]> {
  const uniqueUids = [...new Set(recruitmentGroupUids)];
  if (uniqueUids.length === 0) return [];
  return selectConfirmedRows(
    env,
    "postgres.timeline_content_recruitment_groups.get_confirmed_rows",
    inArray(pgTimelineContentRecruitmentGroupsTable.recruitmentGroupUid, uniqueUids),
    options,
  );
}

/** The confirmed rows whose "픽업 외 모집 가능" list names `studentUid`, by id. One statement. */
export async function getPostgresConfirmedRecruitmentGroupRowsListingStudent(
  env: Pick<Env, "HYPERDRIVE">,
  studentUid: string,
  options: PostgresTimelineContentRecruitmentGroupsOptions = {},
): Promise<ConfirmedRecruitmentGroupRow[]> {
  return selectConfirmedRows(
    env,
    "postgres.timeline_content_recruitment_groups.get_confirmed_rows_listing_student",
    arrayContains(pgTimelineContentRecruitmentGroupsTable.nonPickupStudentUids, [studentUid]),
    options,
  );
}

/**
 * Every `timeline_content_recruitment_groups` row as `@dtrippers/mollulog-sdk` reads it (`readRecruitmentGroupRows`):
 * link rows, forecast periods named by JP banners, and the older forecast groups, by id. One statement; a row the
 * package rejects throws.
 */
export async function getPostgresRecruitmentGroupRows(
  env: Pick<Env, "HYPERDRIVE">,
  options: PostgresTimelineContentRecruitmentGroupsOptions = {},
): Promise<RecruitmentGroupRow[]> {
  const { ctx, createClient = createPostgresClient } = options;
  return withPostgresClient(
    env,
    async (client) => {
      const query: SqlQuery = async (text, params) => (await client.query(text, [...params])).rows;
      const execute = async (span?: { setAttribute(name: string, value: string | number | boolean): void }) => {
        span?.setAttribute("db.system.name", "postgresql");
        span?.setAttribute("db.operation.name", "select");
        span?.setAttribute("db.collection.name", "timeline_content_recruitment_groups");
        const rows = await readRecruitmentGroupRows(query);
        span?.setAttribute("db.response.returned_rows", rows.length);
        return rows;
      };
      return ctx
        ? ctx.tracing.enterSpan("postgres.timeline_content_recruitment_groups.get_rows", execute)
        : execute();
    },
    createClient,
    ctx,
  );
}
