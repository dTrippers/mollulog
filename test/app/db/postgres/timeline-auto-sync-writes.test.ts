import { describe, expect, it, jest } from "@jest/globals";
import type { Client } from "pg";
import { applyPostgresTimelineAutoSyncPlan } from "~/db/postgres/timeline-contents";
import type { TimelineAutoSyncCreate } from "~/domain/timeline-auto-sync";
import { toUtcIso } from "~/lib/date-time";

type QueryConfig = string | { text: string; values?: unknown[] };
type QueryResult = { rows: unknown[]; rowCount: number };

/** Records every statement; `answer` gives a statement's rows (in `rowMode: "array"` shape for drizzle selects). */
function recordingClient(answer: (text: string) => unknown[] = () => []) {
  const query = jest.fn(async (config: QueryConfig, _values?: unknown[]): Promise<QueryResult> => {
    const rows = answer(typeof config === "string" ? config : config.text);
    return { rows, rowCount: rows.length };
  });
  const client = { connect: jest.fn(async () => undefined), end: jest.fn(async () => undefined), query };
  const statements = () =>
    query.mock.calls.map(([config, values]) =>
      typeof config === "string"
        ? { text: config, values: values ?? [] }
        : { text: config.text, values: config.values ?? values ?? [] },
    );
  return { options: { createClient: () => client as unknown as Client }, statements };
}

const env = { HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive };
const NOW = toUtcIso("2099-11-28T00:00:00Z");

function campaignCreate(overrides: Partial<TimelineAutoSyncCreate> = {}): TimelineAutoSyncCreate {
  return {
    uid: "campaign-21000210",
    contentType: "campaign",
    contentUid: "21000210",
    runType: "first",
    occurrence: null,
    nameI18n: { ko: "임무(Normal) 보상량 2배" },
    confirmed: true,
    startAt: toUtcIso("2100-02-10T02:00:00Z"),
    endAt: toUtcIso("2100-02-17T19:00:00Z"),
    endless: false,
    ...overrides,
  };
}

/** The schedule a plan was computed from: a story-like row with an exposure end. */
const READ_SCHEDULE = { startAt: toUtcIso("2099-12-01T02:00:00Z"), endAt: null, endless: true };

describe("applyPostgresTimelineAutoSyncPlan", () => {
  it("creates the planned rows with their dates, and lets a row an admin created with the same uid win", async () => {
    const { options, statements } = recordingClient((text) =>
      text.startsWith('insert into "timeline_contents"') ? [["campaign-21000210"]] : [],
    );

    const result = await applyPostgresTimelineAutoSyncPlan(
      env,
      { updateStartedRows: true, creates: [campaignCreate()], updates: [] },
      NOW,
      options,
    );

    const [insert, ...others] = statements().filter((statement) => statement.text.startsWith("insert"));
    expect(others).toEqual([]);
    expect(insert?.text).toContain('on conflict ("uid") do nothing returning "uid"');
    expect(insert?.values).toEqual(
      expect.arrayContaining([
        "campaign-21000210",
        "campaign",
        "21000210",
        "2100-02-10T02:00:00.000Z",
        "2100-02-17T19:00:00.000Z",
      ]),
    );
    expect(result).toEqual({ createdUids: ["campaign-21000210"], updatedUids: [] });
  });

  it("updates a content-key row only while it still has the matched content, comparing a null occurrence", async () => {
    const { options, statements } = recordingClient();

    await applyPostgresTimelineAutoSyncPlan(
      env,
      {
        updateStartedRows: false,
        creates: [],
        updates: [
          {
            uid: "pandemic-hazard-rerun",
            startAt: toUtcIso("2099-12-02T02:00:00Z"),
            endAt: null,
            endless: true,
            match: { contentType: "event", contentUid: "844", runType: "rerun", occurrence: null },
            readSchedule: READ_SCHEDULE,
          },
          {
            uid: "schale_settlement_20",
            startAt: toUtcIso("2099-12-02T02:00:00Z"),
            endAt: null,
            endless: true,
            match: {
              contentType: "mini_event",
              contentUid: "60000",
              runType: "first",
              occurrence: 20,
            },
            readSchedule: {
              startAt: toUtcIso("2099-12-08T02:00:00Z"),
              endAt: toUtcIso("2099-12-15T02:00:00Z"),
              endless: false,
            },
          },
        ],
      },
      NOW,
      options,
    );

    const updates = statements().filter((statement) => statement.text.startsWith("update"));
    expect(updates.map((statement) => statement.text.slice(statement.text.indexOf(" where ")))).toEqual([
      ` where ("timeline_contents"."uid" = $6 and ("timeline_contents"."content_type" = $7 and "timeline_contents"."content_uid" = $8 and "timeline_contents"."run_type" = $9 and "timeline_contents"."occurrence" is null) and (date_trunc('milliseconds', "timeline_contents"."start_at") = $10::timestamptz and "timeline_contents"."end_at" is null and "timeline_contents"."endless" = $11) and "timeline_contents"."start_at" > $12) returning "uid"`,
      ` where ("timeline_contents"."uid" = $6 and ("timeline_contents"."content_type" = $7 and "timeline_contents"."content_uid" = $8 and "timeline_contents"."run_type" = $9 and "timeline_contents"."occurrence" = $10) and (date_trunc('milliseconds', "timeline_contents"."start_at") = $11::timestamptz and date_trunc('milliseconds', "timeline_contents"."end_at") = $12::timestamptz and "timeline_contents"."endless" = $13) and "timeline_contents"."start_at" > $14) returning "uid"`,
    ]);
    expect(updates[0]?.values.slice(9, 11)).toEqual(["2099-12-01T02:00:00.000Z", true]);
    expect(updates[1]?.values.slice(5, 13)).toEqual([
      "schale_settlement_20",
      "mini_event",
      "60000",
      "first",
      20,
      "2099-12-08T02:00:00.000Z",
      "2099-12-15T02:00:00.000Z",
      false,
    ]);
  });

  it("updates a campaign row by its content key without requiring it to start after now, writing only its dates", async () => {
    const { options, statements } = recordingClient();

    await applyPostgresTimelineAutoSyncPlan(
      env,
      {
        updateStartedRows: true,
        creates: [],
        updates: [
          {
            uid: "campaign-1",
            startAt: toUtcIso("2099-11-01T02:00:00Z"),
            endAt: null,
            endless: true,
            match: { contentType: "campaign", contentUid: "1", runType: "first", occurrence: null },
            readSchedule: READ_SCHEDULE,
          },
        ],
      },
      NOW,
      options,
    );

    expect(
      statements()
        .filter((statement) => statement.text.startsWith("update"))
        .map((s) => s.text),
    ).toEqual([
      `update "timeline_contents" set "start_at" = $1, "end_at" = $2, "endless" = $3, "synced_at" = $4, "updated_at" = $5 where ("timeline_contents"."uid" = $6 and ("timeline_contents"."content_type" = $7 and "timeline_contents"."content_uid" = $8 and "timeline_contents"."run_type" = $9 and "timeline_contents"."occurrence" is null) and (date_trunc('milliseconds', "timeline_contents"."start_at") = $10::timestamptz and "timeline_contents"."end_at" is null and "timeline_contents"."endless" = $11)) returning "uid"`,
    ]);
  });

  it("reports which planned rows the write actually created and updated", async () => {
    const { options } = recordingClient((text) => {
      if (text.startsWith('insert into "timeline_contents"')) return [["campaign-21000210"]];
      return [];
    });

    const result = await applyPostgresTimelineAutoSyncPlan(
      env,
      {
        updateStartedRows: false,
        creates: [campaignCreate()],
        updates: [
          {
            uid: "changed-by-admin",
            startAt: toUtcIso("2099-12-02T02:00:00Z"),
            endAt: null,
            endless: true,
            match: { contentType: "event", contentUid: "844", runType: "rerun", occurrence: null },
            readSchedule: READ_SCHEDULE,
          },
        ],
      },
      NOW,
      options,
    );

    expect(result).toEqual({ createdUids: ["campaign-21000210"], updatedUids: [] });
  });
});
