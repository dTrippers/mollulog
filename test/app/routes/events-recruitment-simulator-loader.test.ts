import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { RecruitmentPoolSnapshot } from "~/domain/recruitment-simulator";

const mockGetTimelineContent = jest.fn<(env: unknown, uid: string, options?: unknown) => Promise<unknown>>();
const mockGetHistoricalGroups = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetRecruitmentPoolStudents = jest.fn<(...args: unknown[]) => Promise<unknown[]>>();
const mockBuildSnapshot = jest.fn<(...args: unknown[]) => RecruitmentPoolSnapshot>();
const mockGetActiveSensei = jest.fn<(...args: unknown[]) => Promise<{ id: string } | null>>();
const mockGetLatestPyroxeneOwnedResource =
  jest.fn<(...args: unknown[]) => Promise<{ recruitmentStacks?: unknown } | null>>();
const mockLoggerError = jest.fn();

jest.mock("~/models/timeline-dates.server", () => ({ getTimelineContent: mockGetTimelineContent }));
jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: mockGetActiveSensei }));
jest.mock("~/models/pyroxene-planner", () => ({ getLatestPyroxeneOwnedResource: mockGetLatestPyroxeneOwnedResource }));
jest.mock("~/lib/observability.server", () => ({ getLogger: () => ({ error: mockLoggerError }) }));
jest.mock("~/models/forecast-release-dates.server", () => ({
  getForecastReleaseDates: jest.fn(async () => new Map()),
  getKoreanRecruitmentPoolStudents: (...args: unknown[]) =>
    (
      jest.requireMock("~/models/recruitment") as { getRecruitmentPoolStudents: (...args: unknown[]) => unknown }
    ).getRecruitmentPoolStudents(...args),
  koreanReleaseAt: (releaseAt: string | null) => releaseAt,
}));
jest.mock("~/models/recruitment", () => ({
  getAllHistoricalRecruitmentGroupsOrThrow: mockGetHistoricalGroups,
  getRecruitmentPoolStudents: mockGetRecruitmentPoolStudents,
}));
jest.mock("~/domain/recruitment-simulator", () => ({
  ...jest.requireActual<typeof import("~/domain/recruitment-simulator")>("~/domain/recruitment-simulator"),
  buildRecruitmentPoolSnapshotFromBaql: mockBuildSnapshot,
}));

import { CALL_CHARGE_ANCHOR_TIMELINE_UID } from "~/domain/recruitment-cost";
import { readPageRecruitments } from "~/models/recruitment-pages.server";
import { loader } from "~/routes/events.$uid.recruitment-simulator";
import { fakeReadPageRecruitments } from "../../helpers/recruitment-pages";

jest.mock("~/models/recruitment-pages.server", () => ({
  ...jest.requireActual<typeof import("~/models/recruitment-pages.server")>("~/models/recruitment-pages.server"),
  readPageRecruitments: jest.fn(),
}));

beforeEach(() => {
  jest.mocked(readPageRecruitments).mockImplementation(fakeReadPageRecruitments());
});

const env = {} as Env;
const ctx = {} as ExecutionContext;
const ANCHOR_START = "2026-11-10T02:00:00.000Z";

let anchor: { startAt: string } | null;
let eventContent: unknown;

function snapshot(startAt: string, recruitmentType = "usual"): RecruitmentPoolSnapshot {
  return {
    recruitmentGroupUid: "group-1",
    recruitmentType: "usual" as RecruitmentPoolSnapshot["recruitmentType"],
    startAt,
    pickupStudents: [
      {
        uid: "kisaki",
        name: "키사키(수영복)",
        initialTier: 3,
        attackType: "explosive" as never,
        defenseType: "heavy_armor" as never,
        role: "striker" as never,
        recruitmentType: recruitmentType as never,
      },
    ],
    nonPickupStudentsByTier: { tier1: [], tier2: [], tier3: [] },
  };
}

function runLoader() {
  return loader({
    params: { uid: "event-1" },
    context: { cloudflare: { env, ctx } },
    request: new Request("https://mollulog.test/events/event-1/recruitment-simulator"),
  } as never);
}

beforeEach(() => {
  jest.clearAllMocks();
  anchor = { startAt: ANCHOR_START };
  eventContent = { uid: "event-1", name: "이벤트", contentType: "event", recruitmentGroupUid: "group-1", tags: [] };
  mockGetActiveSensei.mockResolvedValue(null);
  mockGetLatestPyroxeneOwnedResource.mockResolvedValue(null);
  mockGetTimelineContent.mockImplementation(async (_env, uid) =>
    uid === CALL_CHARGE_ANCHOR_TIMELINE_UID ? anchor : eventContent,
  );
  mockGetHistoricalGroups.mockResolvedValue([{ uid: "group-1", recruitments: [] }]);
  mockGetRecruitmentPoolStudents.mockResolvedValue([]);
});

describe("recruitment simulator loader", () => {
  it.each([
    ["before the anchor", "2026-11-10T01:59:59.999Z", "legacy_points"],
    ["at the anchor", ANCHOR_START, "call_charge_v1"],
    ["after the anchor", "2026-11-17T02:00:00.000Z", "call_charge_v1"],
  ])("selects the rule set for a period starting %s", async (_label, startAt, ruleSet) => {
    mockBuildSnapshot.mockReturnValue(snapshot(startAt));

    await expect(runLoader()).resolves.toMatchObject({ eventName: "이벤트", ruleSet });
    expect(mockGetTimelineContent).toHaveBeenCalledWith(env, CALL_CHARGE_ANCHOR_TIMELINE_UID, { ctx });
  });

  it("grants the free recruits the event's tag names", async () => {
    mockBuildSnapshot.mockReturnValue(snapshot(ANCHOR_START));
    eventContent = { ...(eventContent as object), tags: ["recruit_free_100"] };
    await expect(runLoader()).resolves.toMatchObject({ freePulls: 100 });

    eventContent = { ...(eventContent as object), tags: [] };
    await expect(runLoader()).resolves.toMatchObject({ freePulls: 0 });
  });

  it("fails instead of guessing the rule set when the anchor timeline is missing", async () => {
    anchor = null;
    mockBuildSnapshot.mockReturnValue(snapshot(ANCHOR_START));

    await expect(runLoader()).rejects.toThrow(
      `call-charge anchor timeline is missing: ${CALL_CHARGE_ANCHOR_TIMELINE_UID}`,
    );
  });

  it("rejects a call-charge period whose pickup has no stack kind", async () => {
    mockBuildSnapshot.mockReturnValue(snapshot(ANCHOR_START, "archive"));

    await expect(runLoader()).rejects.toThrow("pickup kisaki has no call-charge scope for type archive");
  });

  it("accepts a pickup without a stack kind under the legacy rules", async () => {
    mockBuildSnapshot.mockReturnValue(snapshot("2026-01-01T00:00:00.000Z", "archive"));

    await expect(runLoader()).resolves.toMatchObject({ ruleSet: "legacy_points" });
  });

  it("propagates an upstream failure", async () => {
    mockGetRecruitmentPoolStudents.mockRejectedValue(new Error("upstream down"));

    await expect(runLoader()).rejects.toThrow("upstream down");
    expect(mockBuildSnapshot).not.toHaveBeenCalled();
  });

  it("responds 404 when the event has no recruitment period", async () => {
    eventContent = { uid: "event-1", name: "이벤트", contentType: "event", recruitmentGroupUid: null, tags: [] };

    const error = await runLoader().catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).status).toBe(404);
  });

  it("responds 404 when BAQL lacks the event's group", async () => {
    mockGetHistoricalGroups.mockResolvedValue([]);

    const error = await runLoader().catch((thrown: unknown) => thrown);
    expect((error as Response).status).toBe(404);
  });

  it("fails, and is not a 404, when the groups cannot be read", async () => {
    mockGetHistoricalGroups.mockRejectedValue(new Error("BAQL unavailable"));

    await expect(runLoader()).rejects.toThrow("BAQL unavailable");
  });

  it("simulates a forecast period of a page without a BAQL group", async () => {
    eventContent = { uid: "event-1", name: "이벤트", contentType: "event", recruitmentGroupUid: null, tags: [] };
    const featured = {
      recruitmentType: "fes",
      pickup: true,
      rerun: false,
      since: "2026-12-01T02:00:00.000Z",
      until: "2026-12-08T02:00:00.000Z",
      studentName: "키사키(수영복)",
      student: { uid: "kisaki" },
    };
    jest.mocked(readPageRecruitments).mockImplementation(
      fakeReadPageRecruitments({
        periods: {
          "event-1": [
            {
              kind: "forecast",
              rowId: 7,
              period: {
                startAt: "2026-12-01T02:00:00.000Z",
                endAt: "2026-12-08T02:00:00.000Z",
                recruitmentType: "fes" as never,
              },
              recruitments: [featured as never],
            },
          ],
        },
      }),
    );
    mockBuildSnapshot.mockReturnValue(snapshot("2026-12-01T02:00:00.000Z", "fes"));

    await expect(runLoader()).resolves.toMatchObject({ ruleSet: "call_charge_v1" });
    expect(mockGetHistoricalGroups).not.toHaveBeenCalled();
    expect(mockBuildSnapshot.mock.calls[0]?.[0]).toMatchObject({
      recruitmentGroup: {
        uid: "forecast-period-7",
        recruitmentType: "fes",
        startAt: "2026-12-01T02:00:00.000Z",
        recruitments: [featured],
      },
    });
  });

  it("answers 404 for a period with a featured student named only by name, without building a pool", async () => {
    const named = {
      recruitmentType: "limited",
      pickup: true,
      rerun: false,
      since: "2026-12-09T02:00:00.000Z",
      until: "2026-12-23T02:00:00.000Z",
      studentName: "シミコ(マジカル)",
      student: null,
      nameKey: "featured-name gl_1 0 シミコ(マジカル)",
    };
    // A group with a student and a name (mixed).
    mockGetHistoricalGroups.mockResolvedValue([
      {
        uid: "group-1",
        recruitmentType: "limited",
        startAt: "2026-12-09T02:00:00.000Z",
        endAt: "2026-12-23T02:00:00.000Z",
        recruitments: [
          { ...named, rerun: false, studentName: "키사키(수영복)", student: { uid: "kisaki" }, nameKey: undefined },
          named,
        ],
      },
    ]);
    await expect(runLoader()).rejects.toMatchObject({ status: 404 });

    // A forecast period whose banner names its student only by name.
    eventContent = { uid: "event-1", name: "이벤트", contentType: "event", recruitmentGroupUid: null, tags: [] };
    jest.mocked(readPageRecruitments).mockImplementation(
      fakeReadPageRecruitments({
        periods: {
          "event-1": [
            {
              kind: "forecast",
              rowId: 7,
              period: {
                startAt: "2026-12-09T02:00:00.000Z",
                endAt: "2026-12-23T02:00:00.000Z",
                recruitmentType: "limited" as never,
              },
              recruitments: [named as never],
            },
          ],
        },
      }),
    );
    await expect(runLoader()).rejects.toMatchObject({ status: 404 });
    expect(mockBuildSnapshot).not.toHaveBeenCalled();
  });

  it("answers 404 for a forecast period without a recruitment type, which the simulator cannot run", async () => {
    eventContent = { uid: "event-1", name: "이벤트", contentType: "event", recruitmentGroupUid: null, tags: [] };
    jest.mocked(readPageRecruitments).mockImplementation(
      fakeReadPageRecruitments({
        periods: {
          "event-1": [
            {
              kind: "forecast",
              rowId: 7,
              period: { startAt: "2026-12-01T02:00:00.000Z", endAt: null },
              recruitments: [],
            },
          ],
        },
      }),
    );

    await expect(runLoader()).rejects.toMatchObject({ status: 404 });
  });
});

describe("recruitment simulator loader planner stacks", () => {
  beforeEach(() => {
    mockBuildSnapshot.mockReturnValue(snapshot(ANCHOR_START));
  });

  it("has no planner stacks for a signed-out visitor, without reading the planner", async () => {
    await expect(runLoader()).resolves.toMatchObject({ plannerStacks: { kind: "none" } });
    expect(mockGetLatestPyroxeneOwnedResource).not.toHaveBeenCalled();
  });

  it("hands over the stacks the signed-in user last entered in the planner", async () => {
    mockGetActiveSensei.mockResolvedValue({ id: "user-1" });
    mockGetLatestPyroxeneOwnedResource.mockResolvedValue({ recruitmentStacks: { regular: 57, limited: 23 } });

    await expect(runLoader()).resolves.toMatchObject({
      plannerStacks: { kind: "stacks", stacks: { regular: 57, limited: 23 } },
    });
    expect(mockGetLatestPyroxeneOwnedResource).toHaveBeenCalledWith(env, "user-1", { ctx });
  });

  it("has no planner stacks for a user who never entered any", async () => {
    mockGetActiveSensei.mockResolvedValue({ id: "user-1" });
    mockGetLatestPyroxeneOwnedResource.mockResolvedValue({});

    await expect(runLoader()).resolves.toMatchObject({ plannerStacks: { kind: "none" } });
  });

  it("reports a failed read as its own state and logs it, instead of stacks of 0", async () => {
    mockGetActiveSensei.mockResolvedValue({ id: "user-1" });
    mockGetLatestPyroxeneOwnedResource.mockRejectedValue(new Error("planner db down"));

    await expect(runLoader()).resolves.toMatchObject({ plannerStacks: { kind: "failed" } });
    expect(mockLoggerError).toHaveBeenCalledTimes(1);
  });

  it("reports stacks that are not a valid pair as a failed read", async () => {
    mockGetActiveSensei.mockResolvedValue({ id: "user-1" });
    mockGetLatestPyroxeneOwnedResource.mockResolvedValue({ recruitmentStacks: { regular: 500, limited: -1 } });

    await expect(runLoader()).resolves.toMatchObject({ plannerStacks: { kind: "failed" } });
  });
});

describe("recruitment simulator loader 픽업 외 모집 가능 students", () => {
  const kei = {
    uid: "10135",
    name: "케이",
    initialTier: 3,
    attackType: "mystic",
    defenseType: "composite",
    role: "striker",
    releaseAt: null,
    archiveAt: null,
    recruitments: [],
  };

  it("builds the pool from the page row's list", async () => {
    mockGetHistoricalGroups.mockResolvedValue([
      {
        uid: "group-1",
        recruitmentType: "fes",
        startAt: "2026-11-17T02:00:00Z",
        endAt: "2026-11-24T02:00:00Z",
        recruitments: [],
      },
    ]);
    mockGetRecruitmentPoolStudents.mockResolvedValue([kei]);
    jest
      .mocked(readPageRecruitments)
      .mockImplementation(
        fakeReadPageRecruitments({ lists: { "event-1:group-1": ["10135"] }, poolStudents: () => [kei] as never }),
      );
    mockBuildSnapshot.mockReturnValue(snapshot("2026-01-01T00:00:00.000Z"));

    await runLoader();

    const [{ recruitmentGroup }] = mockBuildSnapshot.mock.calls[0] as [
      { recruitmentGroup: { recruitments: Array<{ pickup: boolean; student: { uid: string } }> } },
    ];
    expect(recruitmentGroup.recruitments.map(({ pickup, student }) => [student.uid, pickup])).toEqual([
      ["10135", false],
    ]);
  });
});
