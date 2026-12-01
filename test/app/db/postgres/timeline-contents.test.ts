import { describe, expect, it, jest } from "@jest/globals";
import type { Client } from "pg";
import { pgTimelineContentsTable } from "~/db/postgres/schema";
import {
  getPostgresAllTimelineContentsMeta,
  getPostgresEventScheduleRows,
  getPostgresMainStoryScheduleRows,
  getPostgresRaidRows,
  getPostgresTimelineContent,
  getPostgresTimelineContentsByContentTypes,
  getPostgresTimelineContentsByContentUids,
  getPostgresTimelineContentsByRecruitmentGroupUids,
  getPostgresTimelineContentsByUids,
} from "~/db/postgres/timeline-contents";

type TimelineContentRow = typeof pgTimelineContentsTable.$inferSelect;

const defaultTimelineContentRow = {
  id: 1,
  uid: "future-event",
  startAt: new Date("2099-08-25T02:00:00.000Z"),
  endAt: new Date("2099-09-15T02:00:00.000Z"),
  rewardExchangeEndAt: null,
  endless: false,
  imageUrl: null,
  imageBlurhash: null,
  videos: [],
  contentType: "event",
  runType: "first",
  contentUid: "event-1",
  confirmed: true,
  tags: ["event"],
  occurrence: null,
  isSpoiler: false,
  earnablePyroxene: 1200,
  shopContentUid: null,
  nameI18n: { ko: "미래 이벤트" },
  featuredUntil: new Date("2026-08-01T00:00:00.000Z"),
  glRaidSeasonIndex: null,
  createdAt: new Date("2026-07-13T00:00:00.000Z"),
  updatedAt: new Date("2026-07-13T00:00:00.000Z"),
} satisfies TimelineContentRow;

/** The content's confirmed `timeline_content_recruitment_groups` row, as the read joins it; null for none. */
type ConfirmedGroup = { id: number; recruitmentGroupUid: string; studentUids: string[] | null } | null;

const defaultConfirmedGroup: ConfirmedGroup = { id: 10, recruitmentGroupUid: "group-1", studentUids: ["student-a"] };

function postgresRow(
  overrides: Partial<TimelineContentRow> = {},
  group: ConfirmedGroup = defaultConfirmedGroup,
): unknown[] {
  const row: TimelineContentRow = { ...defaultTimelineContentRow, ...overrides };
  return [
    ...Object.keys(pgTimelineContentsTable).flatMap((key) => {
      if (!(key in row)) return [];
      return [row[key as keyof TimelineContentRow]];
    }),
    group?.id ?? null,
    group?.recruitmentGroupUid ?? null,
    group?.studentUids ?? null,
  ];
}

/*
 * `rowMode: "array"` follows the selection's column order: the schema's columns, then the joined row's `id`,
 * `recruitment_group_uid` and `student_uids`. Derive the test driver's array from the typed row so adding a column
 * requires a compile-time fixture update instead of a silently shifted magic index.
 */

describe("PostgreSQL timeline contents read", () => {
  it("reads every row of the given types, whatever their dates, maps PG-native types, and releases the client", async () => {
    const connect = jest.fn(async () => undefined);
    const end = jest.fn(async () => undefined);
    const query = jest.fn(async (_query: unknown, _values: unknown[]) => ({
      rows: [postgresRow()],
      rowCount: 1,
    }));
    const client = { connect, end, query } as unknown as Client;
    const setAttribute = jest.fn();
    const ctx = {
      tracing: {
        enterSpan: jest.fn(async (_name: string, fn: (span: { setAttribute: typeof setAttribute }) => unknown) =>
          fn({ setAttribute }),
        ),
      },
    } as unknown as ExecutionContext;

    const result = await getPostgresTimelineContentsByContentTypes(
      { HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive },
      ["event", "pickup"],
      { ctx, createClient: () => client },
    );

    const [statement, values] = query.mock.calls[0] ?? [];
    const sql = (statement as { text: string; rowMode: string }).text;
    expect((statement as { rowMode: string }).rowMode).toBe("array");
    expect(sql).toContain(
      'left join "timeline_content_recruitment_groups" on ("timeline_content_recruitment_groups"."timeline_content_uid" = "timeline_contents"."uid" and "timeline_content_recruitment_groups"."recruitment_group_uid" is not null)',
    );
    expect(sql).toContain('where "timeline_contents"."content_type" in ($1, $2) order by');
    expect(sql).not.toContain('"end_at" >=');
    expect(values).toEqual(["event", "pickup"]);
    expect(result).toEqual([
      expect.objectContaining({
        uid: "future-event",
        name: "미래 이벤트",
        startAt: "2099-08-25T02:00:00.000Z",
        endAt: "2099-09-15T02:00:00.000Z",
        featuredUntil: "2026-08-01T00:00:00.000Z",
        recruitmentGroupUid: "group-1",
        recruitmentGroupStudentUids: ["student-a"],
        confirmed: true,
        tags: ["event"],
      }),
    ]);
    expect(connect).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledTimes(1);
    expect(ctx.tracing.enterSpan).toHaveBeenCalledWith("postgres.connect", expect.any(Function));
    expect(ctx.tracing.enterSpan).toHaveBeenCalledWith(
      "postgres.timeline_contents.get_by_content_types",
      expect.any(Function),
    );
    expect(ctx.tracing.enterSpan).toHaveBeenCalledWith("postgres.end", expect.any(Function));
    expect(setAttribute).toHaveBeenCalledWith("db.response.returned_rows", 1);
  });

  it("opens no client for no content types", async () => {
    const connect = jest.fn(async () => undefined);
    const client = { connect, end: jest.fn(async () => undefined), query: jest.fn() } as unknown as Client;

    await expect(
      getPostgresTimelineContentsByContentTypes(
        { HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive },
        [],
        { createClient: () => client },
      ),
    ).resolves.toEqual([]);
    expect(connect).not.toHaveBeenCalled();
  });

  it("reads every raid row with its Korean-server season number, whatever their dates", async () => {
    const query = jest.fn(async (_query: unknown, _values: unknown[]) => ({
      rows: [
        postgresRow(
          {
            uid: "raid-row",
            contentType: "raid",
            contentUid: "jp_total_assault_92",
            glRaidSeasonIndex: 89,
          },
          null,
        ),
      ],
      rowCount: 1,
    }));
    const client = { connect: jest.fn(async () => undefined), end: jest.fn(async () => undefined), query };
    const options = { createClient: () => client as unknown as Client };
    const env = { HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive };

    const [row] = await getPostgresRaidRows(env, options);
    expect(row).toMatchObject({
      uid: "raid-row",
      contentType: "raid",
      contentUid: "jp_total_assault_92",
      recruitmentGroupUid: null,
      recruitmentGroupStudentUids: null,
    });
    expect(row?.raidSeason).toEqual({ glRaidSeasonIndex: 89 });
    expect(query).toHaveBeenLastCalledWith(
      expect.objectContaining({
        text: expect.stringContaining('where "timeline_contents"."content_type" = $1 order by'),
      }),
      ["raid"],
    );
  });

  it("covers every lookup shape with deterministic PostgreSQL queries", async () => {
    const connect = jest.fn(async () => undefined);
    const end = jest.fn(async () => undefined);
    const query = jest.fn(async (_queryConfig: { text: string }) => ({ rows: [postgresRow()], rowCount: 1 }));
    const client = { connect, end, query } as unknown as Client;
    const options = { createClient: () => client };
    const env = { HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive };

    await expect(getPostgresTimelineContent(env, "future-event", options)).resolves.toMatchObject({
      uid: "future-event",
    });
    await expect(getPostgresTimelineContentsByUids(env, ["future-event"], options)).resolves.toHaveLength(1);
    await expect(getPostgresRaidRows(env, options)).resolves.toHaveLength(1);
    await expect(getPostgresTimelineContentsByContentTypes(env, ["event"], options)).resolves.toHaveLength(1);
    await expect(getPostgresTimelineContentsByContentUids(env, ["event-1"], options)).resolves.toHaveLength(1);
    await expect(getPostgresTimelineContentsByRecruitmentGroupUids(env, ["group-1"], options)).resolves.toHaveLength(1);
    await expect(getPostgresAllTimelineContentsMeta(env, options)).resolves.toHaveLength(1);

    const sqlTexts = query.mock.calls.map(([queryConfig]) => queryConfig.text);
    expect(sqlTexts).toEqual(
      expect.arrayContaining([
        expect.stringContaining('where "timeline_contents"."uid" = $1'),
        expect.stringContaining('"timeline_contents"."uid" in ($1)'),
        expect.stringContaining('"timeline_contents"."content_type" in ($1)'),
        expect.stringContaining('"timeline_contents"."content_uid" in ($1)'),
        expect.stringContaining(
          '"timeline_contents"."uid" in (select "timeline_content_uid" from "timeline_content_recruitment_groups" where "timeline_content_recruitment_groups"."recruitment_group_uid" in ($1))',
        ),
      ]),
    );
    expect(connect).toHaveBeenCalledTimes(7);
    expect(end).toHaveBeenCalledTimes(7);
  });

  it("rejects a row without a localized name", async () => {
    const unnamedRow = postgresRow({ nameI18n: {} });
    const client = {
      connect: jest.fn(async () => undefined),
      end: jest.fn(async () => undefined),
      query: jest.fn(async () => ({ rows: [unnamedRow], rowCount: 1 })),
    } as unknown as Client;

    await expect(
      getPostgresTimelineContentsByContentTypes(
        { HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive },
        ["event"],
        { createClient: () => client },
      ),
    ).rejects.toThrow("timeline content name is missing: uid=future-event");
  });
});

describe("PostgreSQL Korean-server schedule rows", () => {
  function fakeClient(rows: unknown[]) {
    const connect = jest.fn(async () => undefined);
    const end = jest.fn(async () => undefined);
    const query = jest.fn(async (_text: unknown, _values: unknown[]) => ({ rows, rowCount: rows.length }));
    return { connect, end, query, client: { connect, end, query } as unknown as Client };
  }
  const env = { HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive };

  it("reads the rows naming the events with the package's statement on one released client", async () => {
    const { connect, end, query, client } = fakeClient([
      {
        uid: "mainstory-s2-ex-3-1",
        content_type: "main_story",
        run_type: "first",
        content_uid: "2-ex-3-1",
        shop_content_uid: "863",
        start_at: "2027-02-02T02:00:00.000Z",
        end_at: "2027-02-09T02:00:00.000Z",
        endless: true,
      },
    ]);

    await expect(getPostgresEventScheduleRows(env, ["863", "863"], { createClient: () => client })).resolves.toEqual([
      {
        uid: "mainstory-s2-ex-3-1",
        contentType: "main_story",
        runType: "first",
        contentUid: "2-ex-3-1",
        shopContentUid: "863",
        startAt: "2027-02-02T02:00:00.000Z",
        endAt: "2027-02-09T02:00:00.000Z",
        endless: true,
      },
    ]);
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][0]).toEqual(expect.stringContaining("or tc.shop_content_uid = any($1::text[])"));
    expect(query.mock.calls[0][1]).toEqual([["863"]]);
    expect(connect).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it("opens no client for an empty event list", async () => {
    const { connect, client } = fakeClient([]);

    await expect(getPostgresEventScheduleRows(env, [], { createClient: () => client })).resolves.toEqual([]);
    expect(connect).not.toHaveBeenCalled();
  });

  it("reads the main story rows and releases the client when the statement fails", async () => {
    const { end, query, client } = fakeClient([]);
    query.mockRejectedValueOnce(new Error("statement failed"));

    await expect(getPostgresMainStoryScheduleRows(env, { createClient: () => client })).rejects.toThrow(
      "statement failed",
    );
    expect(query.mock.calls[0][0]).toEqual(expect.stringContaining("where tc.content_type = 'main_story'"));
    expect(end).toHaveBeenCalledTimes(1);
  });

  it("maps the main story rows", async () => {
    const { client } = fakeClient([
      {
        uid: "mainstory-s2-2-1-1",
        content_type: "main_story",
        content_uid: "2-2-1-1",
        start_at: "2026-12-08T02:00:00.000Z",
      },
    ]);

    await expect(getPostgresMainStoryScheduleRows(env, { createClient: () => client })).resolves.toEqual([
      {
        uid: "mainstory-s2-2-1-1",
        contentType: "main_story",
        contentUid: "2-2-1-1",
        startAt: "2026-12-08T02:00:00.000Z",
      },
    ]);
  });
});
