import { describe, expect, it, jest } from "@jest/globals";
import type { Client } from "pg";
import { pgTimelineContentsTable } from "~/db/postgres/schema";
import {
  getPostgresAllTimelineContentsMeta,
  getPostgresContentUidsByRecruitmentGroup,
  getPostgresEventScheduleRows,
  getPostgresHomeMainStoryContent,
  getPostgresMainStoryScheduleRows,
  getPostgresRaidRows,
  getPostgresTimelineContent,
  getPostgresTimelineContentDatesByContentUids,
  getPostgresTimelineContents,
  getPostgresTimelineContentsByContentTypes,
  getPostgresTimelineContentsByContentUids,
  getPostgresTimelineContentsByRecruitmentGroupUids,
  getPostgresTimelineContentsByUids,
  getPostgresUpcomingEvent,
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
  recruitmentGroupUid: "group-1",
  confirmed: true,
  tags: ["event"],
  occurrence: null,
  syncedAt: null,
  isSpoiler: false,
  earnablePyroxene: 1200,
  shopContentUid: null,
  nameI18n: { ko: "미래 이벤트" },
  recruitmentStudentUids: ["student-a"],
  featuredUntil: new Date("2026-08-01T00:00:00.000Z"),
  raidType: null,
  jpRaidSeasonIndex: null,
  glRaidSeasonIndex: null,
  createdAt: new Date("2026-07-13T00:00:00.000Z"),
  updatedAt: new Date("2026-07-13T00:00:00.000Z"),
} satisfies TimelineContentRow;

function postgresRow(overrides: Partial<TimelineContentRow> = {}): unknown[] {
  const row: TimelineContentRow = { ...defaultTimelineContentRow, ...overrides };
  return Object.keys(pgTimelineContentsTable).flatMap((key) => {
    if (!(key in row)) return [];
    return [row[key as keyof TimelineContentRow]];
  });
}

/*
 * `rowMode: "array"` follows the schema's column order. Derive the test
 * driver's array from the typed row so adding a column requires a compile-time
 * fixture update instead of a silently shifted magic index.
 */

describe("PostgreSQL timeline contents read", () => {
  it("queries the future window, maps PG-native types, and releases the client", async () => {
    const connect = jest.fn(async () => undefined);
    const end = jest.fn(async () => undefined);
    const query = jest.fn(async (_query: unknown, _values: unknown[]) => ({
      rows: [postgresRow()],
      rowCount: 1,
    }));
    const client = { connect, end, query } as unknown as Client;
    const now = "2099-08-01T00:00:00.000Z";
    const setAttribute = jest.fn();
    const ctx = {
      tracing: {
        enterSpan: jest.fn(async (_name: string, fn: (span: { setAttribute: typeof setAttribute }) => unknown) =>
          fn({ setAttribute }),
        ),
      },
    } as unknown as ExecutionContext;

    const result = await getPostgresTimelineContents(
      { HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive },
      now,
      { ctx, createClient: () => client },
    );

    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining('where ("timeline_contents"."end_at" is null or'),
        rowMode: "array",
      }),
      [now],
    );
    expect(result).toEqual([
      expect.objectContaining({
        uid: "future-event",
        name: "미래 이벤트",
        startAt: "2099-08-25T02:00:00.000Z",
        endAt: "2099-09-15T02:00:00.000Z",
        featuredUntil: "2026-08-01T00:00:00.000Z",
        recruitmentStudentUids: ["student-a"],
        confirmed: true,
        tags: ["event"],
      }),
    ]);
    expect(connect).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledTimes(1);
    expect(ctx.tracing.enterSpan).toHaveBeenCalledWith("postgres.connect", expect.any(Function));
    expect(ctx.tracing.enterSpan).toHaveBeenCalledWith(
      "postgres.timeline_contents.get_future_timeline_contents",
      expect.any(Function),
    );
    expect(ctx.tracing.enterSpan).toHaveBeenCalledWith("postgres.end", expect.any(Function));
    expect(setAttribute).toHaveBeenCalledWith("db.response.returned_rows", 1);
  });

  it("reads raid rows with their raid columns, only those not ended by the given time when one is given", async () => {
    const query = jest.fn(async (_query: unknown, _values: unknown[]) => ({
      rows: [
        postgresRow({
          uid: "raid-row",
          contentType: "raid",
          contentUid: "gl_total_assault_89",
          raidType: "total_assault",
          jpRaidSeasonIndex: 92,
          glRaidSeasonIndex: 89,
        }),
      ],
      rowCount: 1,
    }));
    const client = { connect: jest.fn(async () => undefined), end: jest.fn(async () => undefined), query };
    const options = { createClient: () => client as unknown as Client };
    const env = { HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive };
    const now = "2099-08-01T00:00:00.000Z";

    const [row] = await getPostgresRaidRows(env, now, options);
    expect(row).toMatchObject({ uid: "raid-row", contentType: "raid", contentUid: "gl_total_assault_89" });
    expect(row?.raidSeason).toEqual({ raidType: "total_assault", jpRaidSeasonIndex: 92, glRaidSeasonIndex: 89 });
    expect(query).toHaveBeenLastCalledWith(
      expect.objectContaining({
        text: expect.stringContaining(
          'where ("timeline_contents"."content_type" = $1 and ("timeline_contents"."end_at" is null or "timeline_contents"."end_at" >= $2))',
        ),
      }),
      ["raid", now],
    );

    await getPostgresRaidRows(env, null, options);
    expect(query).toHaveBeenLastCalledWith(
      expect.objectContaining({
        text: expect.stringContaining('where "timeline_contents"."content_type" = $1 order by'),
      }),
      ["raid"],
    );
  });

  it("covers every Phase 3.5 lookup shape with deterministic PostgreSQL queries", async () => {
    const connect = jest.fn(async () => undefined);
    const end = jest.fn(async () => undefined);
    const query = jest.fn(async (queryConfig: { text: string }) => {
      if (queryConfig.text.includes('select "content_uid", "start_at", "end_at"')) {
        return {
          rows: [["event-1", new Date("2099-08-25T02:00:00.000Z"), new Date("2099-09-15T02:00:00.000Z")]],
          rowCount: 1,
        };
      }
      if (queryConfig.text.startsWith('select "uid", "content_type", "content_uid"')) {
        return { rows: [["future-event", "event", "event-1"]], rowCount: 1 };
      }
      return { rows: [postgresRow()], rowCount: 1 };
    });
    const client = { connect, end, query } as unknown as Client;
    const options = { createClient: () => client };
    const env = { HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive };
    const now = "2099-08-01T00:00:00.000Z";

    await expect(getPostgresTimelineContent(env, "future-event", options)).resolves.toMatchObject({
      uid: "future-event",
    });
    await expect(getPostgresUpcomingEvent(env, now, options)).resolves.toMatchObject({ uid: "future-event" });
    await expect(getPostgresTimelineContentsByUids(env, ["future-event"], options)).resolves.toHaveLength(1);
    await expect(getPostgresRaidRows(env, now, options)).resolves.toHaveLength(1);
    await expect(getPostgresRaidRows(env, null, options)).resolves.toHaveLength(1);
    await expect(getPostgresTimelineContentsByContentTypes(env, ["event"], now, options)).resolves.toHaveLength(1);
    await expect(getPostgresTimelineContentsByContentUids(env, ["event-1"], options)).resolves.toHaveLength(1);
    await expect(getPostgresTimelineContentsByRecruitmentGroupUids(env, ["group-1"], options)).resolves.toHaveLength(1);
    await expect(getPostgresAllTimelineContentsMeta(env, options)).resolves.toHaveLength(1);
    await expect(getPostgresTimelineContentDatesByContentUids(env, ["event-1"], options)).resolves.toEqual(
      new Map([["event-1", { startAt: "2099-08-25T02:00:00.000Z", endAt: "2099-09-15T02:00:00.000Z" }]]),
    );
    await expect(getPostgresContentUidsByRecruitmentGroup(env, options)).resolves.toEqual(
      new Map([["future-event", { contentType: "event", contentUid: "event-1" }]]),
    );

    const sqlTexts = query.mock.calls.map(([queryConfig]) => queryConfig.text);
    expect(sqlTexts).toEqual(
      expect.arrayContaining([
        expect.stringContaining('where "timeline_contents"."uid" = $1'),
        expect.stringContaining('"timeline_contents"."run_type" <> $2'),
        expect.stringContaining('"timeline_contents"."uid" in ($1)'),
        expect.stringContaining('"timeline_contents"."content_type" in ($1)'),
        expect.stringContaining('"timeline_contents"."content_uid" in ($1)'),
        expect.stringContaining('"timeline_contents"."recruitment_group_uid" in ($1)'),
        expect.stringContaining('"timeline_contents"."recruitment_group_uid" is not null'),
      ]),
    );
    expect(connect).toHaveBeenCalledTimes(11);
    expect(end).toHaveBeenCalledTimes(11);
  });

  it("merges split date ranges and preserves an open-ended range", async () => {
    const client = {
      connect: jest.fn(async () => undefined),
      end: jest.fn(async () => undefined),
      query: jest.fn(async () => ({
        rows: [
          ["event-1", new Date("2026-05-26T02:00:00.000Z"), new Date("2026-06-09T02:00:00.000Z")],
          ["event-1", new Date("2026-06-09T02:00:00.000Z"), new Date("2026-06-29T19:00:00.000Z")],
          ["open-event", new Date("2026-05-01T02:00:00.000Z"), new Date("2026-05-08T02:00:00.000Z")],
          ["open-event", new Date("2026-05-08T02:00:00.000Z"), null],
        ],
        rowCount: 4,
      })),
    } as unknown as Client;
    const env = { HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive };

    await expect(
      getPostgresTimelineContentDatesByContentUids(env, ["event-1", "open-event"], {
        createClient: () => client,
      }),
    ).resolves.toEqual(
      new Map([
        ["event-1", { startAt: "2026-05-26T02:00:00.000Z", endAt: "2026-06-29T19:00:00.000Z" }],
        ["open-event", { startAt: "2026-05-01T02:00:00.000Z", endAt: null }],
      ]),
    );
  });

  it("rejects a row without a localized name", async () => {
    const unnamedRow = postgresRow({ nameI18n: {} });
    const client = {
      connect: jest.fn(async () => undefined),
      end: jest.fn(async () => undefined),
      query: jest.fn(async () => ({ rows: [unnamedRow], rowCount: 1 })),
    } as unknown as Client;

    await expect(
      getPostgresTimelineContents(
        { HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive },
        "2099-08-01T00:00:00.000Z",
        { createClient: () => client },
      ),
    ).rejects.toThrow("timeline content name is missing: uid=future-event");
  });

  it("returns only the latest started main story, including ended chapters", async () => {
    const connect = jest.fn(async () => undefined);
    const end = jest.fn(async () => undefined);
    const query = jest.fn(async (_query: unknown, _values: unknown[]) => ({
      rows: [
        postgresRow({
          uid: "ended-main-story",
          contentType: "main_story",
          startAt: new Date("2026-08-01T00:00:00.000Z"),
          endAt: new Date("2026-08-10T00:00:00.000Z"),
          imageUrl: "https://assets.example/main-story.webp",
          nameI18n: { ko: "끝난 챕터" },
        }),
      ],
      rowCount: 1,
    }));
    const client = { connect, end, query } as unknown as Client;
    const now = "2026-09-27T12:00:00.000Z";

    const result = await getPostgresHomeMainStoryContent(
      { HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive },
      now,
      { createClient: () => client },
    );

    const [statement, values] = query.mock.calls[0] ?? [];
    const sql = (statement as { text: string }).text;
    expect(sql).toMatch(
      /where \("timeline_contents"\."content_type" = \$1 and "timeline_contents"\."start_at" <= \$2\)/,
    );
    expect(sql).toContain('order by "timeline_contents"."start_at" desc, "timeline_contents"."uid" desc');
    expect(sql).toContain("limit $3");
    expect(sql).not.toMatch(/where .*"end_at"/);
    expect(values).toEqual(["main_story", now, 1]);
    expect(result).toEqual(
      expect.objectContaining({
        uid: "ended-main-story",
        name: "끝난 챕터",
        startAt: "2026-08-01T00:00:00.000Z",
        endAt: "2026-08-10T00:00:00.000Z",
        imageUrl: "https://assets.example/main-story.webp",
      }),
    );
    expect(connect).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledTimes(1);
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
