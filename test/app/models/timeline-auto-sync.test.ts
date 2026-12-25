import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { applyPostgresTimelineAutoSyncPlan, getPostgresTimelineAutoSyncRows } from "~/db/postgres/timeline-contents";
import type { TimelineAutoSyncExistingRow } from "~/domain/timeline-auto-sync";
import { runQuery } from "~/lib/baql";
import { toUtcIso } from "~/lib/date-time";
import { syncTimelineContentsFromSources, type TimelineAutoSyncSource } from "~/models/timeline-auto-sync.server";

const mockLoggerError = jest.fn();
const mockLoggerInfo = jest.fn();

jest.mock("~/db/postgres/timeline-contents", () => ({
  applyPostgresTimelineAutoSyncPlan: jest.fn(),
  getPostgresTimelineAutoSyncRows: jest.fn(),
}));
jest.mock("~/lib/baql", () => ({ runQuery: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({
  getLogger: jest.fn(() => ({ info: mockLoggerInfo, error: mockLoggerError })),
}));

const mockedRunQuery = runQuery as unknown as jest.Mock<(...args: unknown[]) => Promise<unknown>>;
const mockedGetRows = getPostgresTimelineAutoSyncRows as jest.MockedFunction<typeof getPostgresTimelineAutoSyncRows>;
const mockedApply = applyPostgresTimelineAutoSyncPlan as jest.MockedFunction<typeof applyPostgresTimelineAutoSyncPlan>;

const env = {} as Env;

function campaign(uid: string, category: string[]) {
  return { uid, category, multiplier: 2, startAt: "2099-11-02T19:00:00Z", endAt: "2099-11-09T19:00:00Z" };
}

type BaqlResult = { data?: unknown; error?: Error };

function operationName(document: unknown): string | undefined {
  const definitions = (document as { definitions?: Array<{ name?: { value?: string } }> }).definitions;
  return definitions?.[0]?.name?.value;
}

/** Answers the campaign query; any other query fails the test. */
function mockBaql(campaigns?: BaqlResult) {
  mockedRunQuery.mockImplementation(async (document) => {
    if (operationName(document) === "TimelineAutoSyncCampaigns") return campaigns ?? { data: { campaigns: [] } };
    throw new Error(`unexpected BAQL query: ${operationName(document)}`);
  });
}

const appliedPlans = new Map<string, Parameters<typeof applyPostgresTimelineAutoSyncPlan>[1]>();

/** The plan applied for a content type, keyed by the type whose rows were read last. */
function planFor(contentType: string) {
  return appliedPlans.get(contentType);
}

function existingRow(overrides: Partial<TimelineAutoSyncExistingRow>): TimelineAutoSyncExistingRow {
  return {
    uid: "row",
    contentType: "campaign",
    contentUid: "20991103",
    runType: "first",
    occurrence: null,
    startAt: toUtcIso("2099-12-01T02:00:00Z"),
    endAt: toUtcIso("2099-12-15T02:00:00Z"),
    endless: false,
    ...overrides,
  };
}

/** Rows of each content type the sync reads; other types have none. */
function mockRows(rowsByType: Record<string, TimelineAutoSyncExistingRow[]>) {
  mockedGetRows.mockImplementation(async (_env, contentType, uids) =>
    uids.length > 0 ? [] : (rowsByType[contentType] ?? []),
  );
}

function queryVariables(name: string) {
  return mockedRunQuery.mock.calls.find((call) => operationName(call[0]) === name)?.[1];
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRows({});
  appliedPlans.clear();
  mockedApply.mockImplementation(async (_env, plan) => {
    const typeCalls = mockedGetRows.mock.calls.filter((call) => call[2].length === 0);
    const contentType = typeCalls[typeCalls.length - 1]?.[1];
    if (contentType) appliedPlans.set(contentType, plan);
    return {
      createdUids: plan.creates.map((row) => row.uid),
      updatedUids: plan.updates.map((row) => row.uid),
    };
  });
  mockBaql();
});

describe("syncTimelineContentsFromSources", () => {
  it("creates campaign rows in the existing uid and name format, asking BAQL for GL campaigns", async () => {
    mockBaql({ data: { campaigns: [campaign("20991103", ["mission_normal", "mission_hard"])] } });

    await syncTimelineContentsFromSources(env);

    expect(queryVariables("TimelineAutoSyncCampaigns")).toEqual({ region: "gl", endAfter: expect.any(Date) });
    const plan = planFor("campaign");
    expect(plan?.creates).toEqual([
      {
        uid: "campaign-20991103",
        contentType: "campaign",
        contentUid: "20991103",
        runType: "first",
        occurrence: null,
        nameI18n: { ko: "임무(Normal)/임무(Hard) 보상량 2배" },
        startAt: toUtcIso("2099-11-02T19:00:00Z"),
        endAt: toUtcIso("2099-11-09T19:00:00Z"),
        endless: false,
        confirmed: false,
      },
    ]);
  });

  it("names a virtual aptitude test campaign row", async () => {
    mockBaql({ data: { campaigns: [campaign("20991103", ["mission_normal", "virtual_aptitude_test"])] } });

    await syncTimelineContentsFromSources(env);

    expect(planFor("campaign")?.creates.map((row) => row.nameI18n)).toEqual([
      { ko: "임무(Normal)/가상적성시험 보상량 2배" },
    ]);
  });

  it("reads and writes campaign rows only", async () => {
    await syncTimelineContentsFromSources(env);

    expect(mockedGetRows.mock.calls.map((call) => call[1])).toEqual(["campaign"]);
    expect(mockedApply).toHaveBeenCalledTimes(1);
    expect(mockedRunQuery.mock.calls.map((call) => operationName(call[0]))).toEqual(["TimelineAutoSyncCampaigns"]);
  });

  it("syncs valid campaigns but fails the run for an unknown category instead of inventing a name", async () => {
    mockBaql({ data: { campaigns: [campaign("20991103", ["exp"]), campaign("20991104", ["new_category"])] } });

    await expect(syncTimelineContentsFromSources(env)).rejects.toThrow(AggregateError);

    const plan = planFor("campaign");
    expect(plan?.creates.map((row) => row.uid)).toEqual(["campaign-20991103"]);
    expect(mockLoggerError).toHaveBeenCalledWith(
      "Timeline auto sync rejected source items",
      expect.objectContaining({
        message: expect.stringContaining("20991104 (unknown campaign category: new_category)"),
      }),
      { contentType: "campaign" },
    );
  });

  it("logs a future campaign row that BAQL no longer lists, and leaves it as it is", async () => {
    mockRows({ campaign: [existingRow({ uid: "campaign-20991201", contentUid: "20991201" })] });

    await syncTimelineContentsFromSources(env);

    expect(planFor("campaign")).toEqual(expect.objectContaining({ creates: [], updates: [] }));
    expect(mockLoggerInfo).toHaveBeenCalledWith(
      "Timeline auto sync completed",
      expect.objectContaining({ contentType: "campaign", missingAtSource: ["campaign-20991201"] }),
    );
  });

  it("writes nothing and fails the run when the BAQL query fails", async () => {
    mockBaql({ error: new Error("baql down") });

    await expect(syncTimelineContentsFromSources(env)).rejects.toThrow(AggregateError);

    expect(mockedApply).not.toHaveBeenCalled();
    expect(mockLoggerError).toHaveBeenCalledWith(
      "Timeline auto sync source failed",
      expect.objectContaining({ message: "baql down" }),
      { contentType: "campaign" },
    );
  });

  it("keeps running the remaining sources after one fails", async () => {
    const failing: TimelineAutoSyncSource = {
      contentType: "campaign",
      fetchCandidates: async () => {
        throw new Error("source failed");
      },
    };
    const working: TimelineAutoSyncSource = {
      contentType: "campaign",
      fetchCandidates: async () => ({ candidates: [], rejected: [] }),
    };

    await expect(syncTimelineContentsFromSources(env, undefined, [failing, working])).rejects.toThrow(AggregateError);

    expect(mockedApply).toHaveBeenCalledTimes(1);
  });

  it("updates the row of a running campaign when its end changes", async () => {
    mockRows({
      campaign: [
        existingRow({
          uid: "campaign-20991103",
          startAt: toUtcIso("2000-11-02T19:00:00Z"),
          endAt: toUtcIso("2099-11-09T19:00:00Z"),
        }),
      ],
    });
    mockBaql({
      data: {
        campaigns: [
          { ...campaign("20991103", ["exp"]), startAt: "2000-11-02T19:00:00Z", endAt: "2099-11-10T19:00:00Z" },
        ],
      },
    });

    await syncTimelineContentsFromSources(env);

    expect(planFor("campaign")).toEqual(
      expect.objectContaining({
        updateStartedRows: true,
        creates: [],
        updates: [
          {
            uid: "campaign-20991103",
            match: { contentType: "campaign", contentUid: "20991103", runType: "first", occurrence: null },
            readSchedule: expect.any(Object),
            startAt: toUtcIso("2000-11-02T19:00:00Z"),
            endAt: toUtcIso("2099-11-10T19:00:00Z"),
            endless: false,
          },
        ],
      }),
    );
  });
});
