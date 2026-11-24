import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { defaultPyroxenePlannerOptions } from "~/domain/pyroxene-planner";
import { PLANNER_STATE_REVISION_CONFLICT_MESSAGE } from "~/models/planner-state";

const mockGetActiveSensei = jest.fn<() => Promise<{ id: number } | null>>();
type AsyncMock = (...args: unknown[]) => Promise<unknown>;
const mockCreatePyroxeneOwnedResource = jest.fn<AsyncMock>();
const mockCreateBuyPyroxene = jest.fn<AsyncMock>();
const mockCreatePyroxeneMonthlyPackage = jest.fn<AsyncMock>();
const mockCreatePyroxeneApPackage = jest.fn<AsyncMock>();
const mockCreateAttendance = jest.fn<AsyncMock>();
const mockCreateOtherPyroxeneGain = jest.fn<AsyncMock>();
const mockUpsertPyroxeneEventData = jest.fn<AsyncMock>();
const mockUpsertPyroxenePlannerOptions = jest.fn<AsyncMock>();
const mockUpdatePyroxenePlannerOptions = jest.fn<AsyncMock>();
const mockUpsertCollectedSources = jest.fn<AsyncMock>();
const mockDeleteCollectedSource = jest.fn<AsyncMock>();
const mockUpdateCollectedSources = jest.fn<AsyncMock>();
const mockDeletePyroxeneTimelineItem = jest.fn<AsyncMock>();
const mockGetPyroxenePlannerContents = jest.fn<AsyncMock>();
const mockCompleteRecruitmentResultWithStudents = jest.fn<AsyncMock>();
const mockGetUserFavoritedStudents = jest.fn<AsyncMock>();
const mockGetRecruitmentResultsByRecruitmentGroupUids = jest.fn<AsyncMock>();
const mockDeleteRecruitmentResult = jest.fn<AsyncMock>();
const mockLoggerError = jest.fn();
const mockGetLogger = jest.fn(() => ({ error: mockLoggerError }));

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: mockGetActiveSensei }));
jest.mock("~/models/pyroxene-planner", () => {
  const actual = jest.requireActual<typeof import("~/models/pyroxene-planner")>("~/models/pyroxene-planner");
  return {
    ...actual,
    createPyroxeneOwnedResource: mockCreatePyroxeneOwnedResource,
    createBuyPyroxene: mockCreateBuyPyroxene,
    createPyroxeneMonthlyPackage: mockCreatePyroxeneMonthlyPackage,
    createPyroxeneApPackage: mockCreatePyroxeneApPackage,
    createAttendance: mockCreateAttendance,
    createOtherPyroxeneGain: mockCreateOtherPyroxeneGain,
    upsertPyroxeneEventData: mockUpsertPyroxeneEventData,
    upsertPyroxenePlannerOptions: mockUpsertPyroxenePlannerOptions,
    updatePyroxenePlannerOptions: mockUpdatePyroxenePlannerOptions,
    upsertCollectedSources: mockUpsertCollectedSources,
    deleteCollectedSource: mockDeleteCollectedSource,
    updateCollectedSources: mockUpdateCollectedSources,
    deletePyroxeneTimelineItem: mockDeletePyroxeneTimelineItem,
  };
});
jest.mock("~/views/pyroxene", () => ({ getPyroxenePlannerContents: mockGetPyroxenePlannerContents }));
jest.mock("~/models/recruitment-result.server", () => ({
  completeRecruitmentResultWithStudents: mockCompleteRecruitmentResultWithStudents,
  deleteRecruitmentResult: mockDeleteRecruitmentResult,
  getRecruitmentResultsByRecruitmentGroupUids: mockGetRecruitmentResultsByRecruitmentGroupUids,
}));
jest.mock("~/models/favorite-students", () => ({ getUserFavoritedStudents: mockGetUserFavoritedStudents }));
jest.mock("~/lib/observability.server", () => ({ getLogger: mockGetLogger }));

import { action, PYROXENE_GUEST_IMPORT_HREF } from "~/routes/utils.pyroxene";
import { decodePyroxeneActionPayload } from "~/routes/utils.pyroxene._components/action-data";

const env = {} as Env;
const ctx = {} as ExecutionContext;
const validActions = [
  {
    intent: "save-owned-resources",
    payload: { resources: { pyroxene: 1_200, oneTimeTicket: 1, tenTimeTicket: 2 } },
    method: "POST",
  },
  {
    intent: "save-buy",
    payload: { quantity: 100, date: "2026-08-08", repeatType: "fixed_days", monthlyCount: 1 },
    method: "POST",
  },
  {
    intent: "save-monthly-package",
    payload: { startDate: "2026-08-08T00:00:00.000Z", packageType: "half", autoRepurchase: true },
    method: "POST",
  },
  {
    intent: "save-ap-package",
    payload: { startDate: "2026-08-08T00:00:00.000Z", autoRepurchase: false },
    method: "POST",
  },
  {
    intent: "save-attendance",
    payload: { startDate: "2026-08-08T00:00:00.000Z" },
    method: "POST",
  },
  {
    intent: "save-other",
    payload: {
      resources: { pyroxene: 1_200, oneTimeTicket: 1, tenTimeTicket: 2 },
      description: "other",
      date: "2026-08-08",
    },
    method: "POST",
  },
  {
    intent: "update-event-data",
    payload: { eventUid: "event-1", expectedTrials: 10 },
    method: "POST",
  },
  { intent: "save-options", payload: { options: defaultPyroxenePlannerOptions }, method: "POST" },
  { intent: "remove-ap-charge-exception", payload: { uid: "exception-1" }, method: "DELETE" },
  { intent: "collect-source", payload: { sourceKey: "source-1" }, method: "POST" },
  { intent: "uncollect-source", payload: { sourceKey: "source-1" }, method: "DELETE" },
  {
    intent: "save-collected-sources",
    payload: { collectedSourceKeys: ["source-1"], uncollectedSourceKeys: ["source-2"] },
    method: "POST",
  },
  {
    intent: "delete-pickup-completion",
    payload: { eventUid: "event-1", recruitmentGroupUid: "group-1" },
    method: "DELETE",
  },
  { intent: "delete-timeline-item", payload: { itemUid: "item-1" }, method: "DELETE" },
] as const;

function actionArgs(intent: string, payload: unknown, method: string) {
  return {
    context: { cloudflare: { env, ctx } },
    request: new Request("https://mollulog.test/utils/pyroxene", {
      method,
      body: JSON.stringify({ intent, payload }),
      headers: { "Content-Type": "application/json" },
    }),
  } as never;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetActiveSensei.mockResolvedValue({ id: 1 });
  mockCreatePyroxeneOwnedResource.mockResolvedValue(undefined);
  mockCreateBuyPyroxene.mockResolvedValue(undefined);
  mockCreatePyroxeneMonthlyPackage.mockResolvedValue(undefined);
  mockCreatePyroxeneApPackage.mockResolvedValue(undefined);
  mockCreateAttendance.mockResolvedValue(undefined);
  mockCreateOtherPyroxeneGain.mockResolvedValue(undefined);
  mockUpsertPyroxeneEventData.mockResolvedValue(undefined);
  mockUpsertPyroxenePlannerOptions.mockResolvedValue(undefined);
  mockUpdatePyroxenePlannerOptions.mockImplementation(async (...args: unknown[]) => {
    const update = args[2] as (current: typeof defaultPyroxenePlannerOptions) => { result: unknown };
    return update(defaultPyroxenePlannerOptions).result;
  });
  mockUpsertCollectedSources.mockResolvedValue(undefined);
  mockUpdateCollectedSources.mockResolvedValue(undefined);
  mockDeleteCollectedSource.mockResolvedValue(undefined);
  mockDeletePyroxeneTimelineItem.mockResolvedValue(undefined);
  mockGetPyroxenePlannerContents.mockResolvedValue([]);
  mockCompleteRecruitmentResultWithStudents.mockResolvedValue(undefined);
  mockGetUserFavoritedStudents.mockResolvedValue([]);
  mockGetRecruitmentResultsByRecruitmentGroupUids.mockResolvedValue([{ uid: "result-1" }]);
  mockDeleteRecruitmentResult.mockResolvedValue(undefined);
});

describe("Pyroxene action payload", () => {
  it("sends the pyroxene import entry back to the pyroxene planner", () => {
    expect(PYROXENE_GUEST_IMPORT_HREF).toBe("/planner/import?from=pyroxene");
  });

  it.each(validActions)("decodes valid $intent with $method", ({ intent, payload, method }) => {
    expect(decodePyroxeneActionPayload({ intent, payload }, method)).toMatchObject({ intent, payload });
  });

  it("decodes recruitment stacks, the event basis, and target tiers", () => {
    expect(
      decodePyroxeneActionPayload(
        {
          intent: "save-owned-resources",
          payload: {
            resources: { pyroxene: 0, oneTimeTicket: 0, tenTimeTicket: 0 },
            recruitmentStacks: { regular: 10, limited: 199 },
          },
        },
        "POST",
      ),
    ).toMatchObject({ payload: { recruitmentStacks: { regular: 10, limited: 199 } } });
    expect(
      decodePyroxeneActionPayload(
        {
          intent: "update-event-data",
          payload: { eventUid: "event-1", pickupChance: null, targetTiers: { "student-1": 7 } },
        },
        "POST",
      ),
    ).toMatchObject({ payload: { eventUid: "event-1", pickupChance: null, targetTiers: { "student-1": 7 } } });
    expect(() =>
      decodePyroxeneActionPayload(
        {
          intent: "save-owned-resources",
          payload: {
            resources: { pyroxene: 0, oneTimeTicket: 0, tenTimeTicket: 0 },
            recruitmentStacks: { regular: -1, limited: 0 },
          },
        },
        "POST",
      ),
    ).toThrow();
    expect(() =>
      decodePyroxeneActionPayload(
        { intent: "update-event-data", payload: { eventUid: "event-1", pickupChance: "lucky" } },
        "POST",
      ),
    ).toThrow();
  });

  it("accepts owned-resource loader metadata while returning only mutation fields", () => {
    expect(
      decodePyroxeneActionPayload(
        {
          traceId: "request-1",
          intent: "save-owned-resources",
          payload: {
            resources: {
              pyroxene: 1_200,
              oneTimeTicket: 1,
              tenTimeTicket: 2,
              inputAt: "2026-08-08T00:00:00.000Z",
            },
            eventUid: null,
            collectedSourceKeys: ["event_reward:event-1"],
            unrelated: { source: "loader" },
          },
        },
        "POST",
      ),
    ).toEqual({
      intent: "save-owned-resources",
      payload: {
        resources: { pyroxene: 1_200, oneTimeTicket: 1, tenTimeTicket: 2 },
        eventUid: null,
        collectedSourceKeys: ["event_reward:event-1"],
      },
    });
  });

  it("ignores unrelated fields at every options level", () => {
    const options = {
      ...defaultPyroxenePlannerOptions,
      metadata: { source: "loader" },
      event: { ...defaultPyroxenePlannerOptions.event, metadata: true },
      raid: { ...defaultPyroxenePlannerOptions.raid, metadata: true },
      tactical: { ...defaultPyroxenePlannerOptions.tactical, metadata: true },
      consumption: { ...defaultPyroxenePlannerOptions.consumption, metadata: true },
      timeline: { ...defaultPyroxenePlannerOptions.timeline, metadata: true },
    };

    expect(
      decodePyroxeneActionPayload(
        { intent: "save-options", payload: { options, metadata: "future" }, metadata: "request" },
        "POST",
      ),
    ).toEqual({ intent: "save-options", payload: { options: defaultPyroxenePlannerOptions } });
  });

  it("normalizes AP charge exceptions missing from an older options submission", () => {
    const options = structuredClone(defaultPyroxenePlannerOptions) as typeof defaultPyroxenePlannerOptions;
    const storedOptions = options as unknown as { consumption: { apChargeExceptions?: unknown } };
    delete storedOptions.consumption.apChargeExceptions;

    expect(decodePyroxeneActionPayload({ intent: "save-options", payload: { options } }, "POST")).toEqual({
      intent: "save-options",
      payload: { options: defaultPyroxenePlannerOptions },
    });
  });

  it("rejects overlapping AP refill exception ranges in submitted options", () => {
    const options = {
      ...defaultPyroxenePlannerOptions,
      consumption: {
        ...defaultPyroxenePlannerOptions.consumption,
        apChargeExceptions: [
          { uid: "one", startDate: "2026-09-30", endDate: "2026-10-02", count: 2 },
          { uid: "two", startDate: "2026-10-02", endDate: "2026-10-03", count: 3 },
        ],
      },
    };

    expect(() => decodePyroxeneActionPayload({ intent: "save-options", payload: { options } }, "POST")).toThrow(
      "기간별 AP 충전 예외가 겹쳐요.",
    );
  });

  it("preserves stored refill exceptions for save-options regardless of the submitted list", async () => {
    const existingException = {
      uid: "exception-1",
      startDate: "2026-09-30",
      endDate: "2026-10-01",
      count: 2,
    };
    const current = {
      ...defaultPyroxenePlannerOptions,
      consumption: { ...defaultPyroxenePlannerOptions.consumption, apChargeExceptions: [existingException] },
    };
    const staleOptions = structuredClone(defaultPyroxenePlannerOptions) as Record<string, unknown>;
    delete (staleOptions.consumption as Record<string, unknown>).apChargeExceptions;
    mockUpdatePyroxenePlannerOptions.mockImplementationOnce(async (...args: unknown[]) => {
      const update = args[2] as (state: typeof defaultPyroxenePlannerOptions) => {
        options: typeof defaultPyroxenePlannerOptions;
        result: unknown;
      };
      expect(update(current).options.consumption.apChargeExceptions).toEqual([existingException]);
    });

    await action(actionArgs("save-options", { options: staleOptions }, "POST"));

    mockUpdatePyroxenePlannerOptions.mockImplementationOnce(async (...args: unknown[]) => {
      const update = args[2] as (state: typeof defaultPyroxenePlannerOptions) => {
        options: typeof defaultPyroxenePlannerOptions;
        result: unknown;
      };
      expect(update(current).options.consumption.apChargeExceptions).toEqual([existingException]);
    });
    await action(actionArgs("save-options", { options: defaultPyroxenePlannerOptions }, "POST"));
  });

  it("removes one exception through the dedicated exception-scoped action", async () => {
    const existingExceptions = [
      { uid: "exception-1", startDate: "2026-09-30", endDate: "2026-10-01", count: 2 },
      { uid: "exception-2", startDate: "2026-10-03", endDate: "2026-10-04", count: 3 },
    ];
    const current = {
      ...defaultPyroxenePlannerOptions,
      consumption: { ...defaultPyroxenePlannerOptions.consumption, apChargeExceptions: existingExceptions },
    };
    mockUpdatePyroxenePlannerOptions.mockImplementationOnce(async (...args: unknown[]) => {
      const update = args[2] as (state: typeof defaultPyroxenePlannerOptions) => {
        options: typeof defaultPyroxenePlannerOptions;
        result: unknown;
      };
      expect(update(current).options.consumption.apChargeExceptions).toEqual([existingExceptions[1]]);
    });

    await action(actionArgs("remove-ap-charge-exception", { uid: "exception-1" }, "DELETE"));
  });

  it.each(validActions)("ignores unrelated payload fields for $intent", ({ intent, payload, method }) => {
    const expected = decodePyroxeneActionPayload({ intent, payload }, method);
    const decoratedPayload = { ...payload, metadata: { source: "future" } };
    expect(decodePyroxeneActionPayload({ intent, payload: decoratedPayload, metadata: "request" }, method)).toEqual(
      expected,
    );
  });

  it.each([
    ["2026-08-08", true],
    ["2026-08-08T00:00:00.000Z", true],
    ["2026-08-08T09:30:15+09:00", true],
    ["123", false],
    ["2026", false],
    ["08/08/2026", false],
    ["2026-02-30", false],
    ["2026-08-08T00:00:00", false],
    ["2026-08-08T00:00:00+25:00", false],
  ])("validates date %s", (date, valid) => {
    const decode = () => decodePyroxeneActionPayload({ intent: "save-buy", payload: { quantity: 1, date } }, "POST");
    if (valid) {
      expect(decode()).toMatchObject({ payload: { date } });
    } else {
      expect(decode).toThrow();
    }
  });

  it.each([0, -1, -100, 1.5, Number.NaN])("rejects save-buy quantity %s", (quantity) => {
    expect(() =>
      decodePyroxeneActionPayload({ intent: "save-buy", payload: { quantity, date: "2026-08-08" } }, "POST"),
    ).toThrow();
  });

  it.each([
    ["pyroxene", -1],
    ["oneTimeTicket", -1],
    ["tenTimeTicket", -1],
  ])("rejects negative %s resource counters", (resourceKey, value) => {
    const resources = { pyroxene: 0, oneTimeTicket: 0, tenTimeTicket: 0, [resourceKey]: value };
    expect(() =>
      decodePyroxeneActionPayload({ intent: "save-owned-resources", payload: { resources } }, "POST"),
    ).toThrow();
  });

  it.each([
    ["save-owned-resources", { resources: { pyroxene: 1, oneTimeTicket: 0 } }, "POST"],
    ["save-buy", { quantity: 1 }, "POST"],
    ["save-monthly-package", { startDate: "2026-08-08T00:00:00.000Z", autoRepurchase: false }, "POST"],
    ["save-ap-package", { startDate: "2026-08-08T00:00:00.000Z" }, "POST"],
    ["save-attendance", {}, "POST"],
    ["save-other", { resources: { pyroxene: 1, oneTimeTicket: 0, tenTimeTicket: 0 }, description: "other" }, "POST"],
    ["update-event-data", { expectedTrials: 1 }, "POST"],
    ["save-options", {}, "POST"],
    ["remove-ap-charge-exception", {}, "DELETE"],
    ["collect-source", {}, "POST"],
    ["uncollect-source", {}, "DELETE"],
    ["save-collected-sources", { collectedSourceKeys: [] }, "POST"],
    ["delete-pickup-completion", {}, "DELETE"],
    ["delete-timeline-item", {}, "DELETE"],
  ])("rejects missing required fields for %s", (intent, payload, method) => {
    expect(() => decodePyroxeneActionPayload({ intent, payload }, method)).toThrow();
  });

  it.each(validActions)("rejects the wrong method for $intent", ({ intent, payload, method }) => {
    const wrongMethod = method === "POST" ? "DELETE" : "POST";
    expect(() => decodePyroxeneActionPayload({ intent, payload }, wrongMethod)).toThrow();
  });

  it.each([
    ["save-owned-resources", { resources: { pyroxene: "1", oneTimeTicket: 0, tenTimeTicket: 0 } }, "POST"],
    ["save-owned-resources", { resources: { pyroxene: 0, oneTimeTicket: 0, tenTimeTicket: 0 }, eventUid: 1 }, "POST"],
    [
      "save-owned-resources",
      { resources: { pyroxene: 0, oneTimeTicket: 0, tenTimeTicket: 0 }, collectedSourceKeys: "source-1" },
      "POST",
    ],
    ["save-buy", { quantity: 1, date: "2026-08-08", monthlyCount: 0 }, "POST"],
    ["save-buy", { quantity: "1", date: "2026-08-08" }, "POST"],
    ["save-buy", { quantity: 1, date: "2026-08-08", repeatType: "weekly" }, "POST"],
    ["save-buy", { quantity: 1, date: 1 }, "POST"],
    [
      "save-monthly-package",
      { startDate: "2026-08-08T00:00:00.000Z", packageType: "unknown", autoRepurchase: false },
      "POST",
    ],
    ["save-monthly-package", { startDate: 1, packageType: "half", autoRepurchase: false }, "POST"],
    [
      "save-monthly-package",
      { startDate: "2026-08-08T00:00:00.000Z", packageType: "half", autoRepurchase: "false" },
      "POST",
    ],
    [
      "save-monthly-package",
      {
        startDate: "2026-08-08T00:00:00.000Z",
        packageType: "half",
        autoRepurchase: false,
        options: { ...defaultPyroxenePlannerOptions, event: { pickupChance: "invalid" } },
      },
      "POST",
    ],
    ["save-ap-package", { startDate: "2026-08-08T00:00:00.000Z", autoRepurchase: "false" }, "POST"],
    ["save-ap-package", { startDate: 1, autoRepurchase: false }, "POST"],
    ["save-ap-package", { startDate: "2026-08-08T00:00:00.000Z", autoRepurchase: false, options: null }, "POST"],
    ["save-attendance", { startDate: 1 }, "POST"],
    [
      "save-other",
      { resources: { pyroxene: -1, oneTimeTicket: 0, tenTimeTicket: 0 }, description: "other", date: "2026-08-08" },
      "POST",
    ],
    [
      "save-other",
      { resources: { pyroxene: 1, oneTimeTicket: 0, tenTimeTicket: 0 }, description: 1, date: "2026-08-08" },
      "POST",
    ],
    [
      "save-other",
      { resources: { pyroxene: 1, oneTimeTicket: 0, tenTimeTicket: 0 }, description: "other", date: 1 },
      "POST",
    ],
    ["update-event-data", { eventUid: "event-1", expectedTrials: -1 }, "POST"],
    ["update-event-data", { eventUid: 1, expectedTrials: 1 }, "POST"],
    ["update-event-data", { eventUid: "event-1", expectedTrials: "1" }, "POST"],
    ["save-options", { options: { ...defaultPyroxenePlannerOptions, event: { pickupChance: "invalid" } } }, "POST"],
    ["remove-ap-charge-exception", { uid: "" }, "DELETE"],
    ["collect-source", { sourceKey: "" }, "POST"],
    ["collect-source", { sourceKey: 1 }, "POST"],
    ["uncollect-source", { sourceKey: 1 }, "DELETE"],
    ["save-collected-sources", { collectedSourceKeys: [""], uncollectedSourceKeys: [] }, "POST"],
    ["save-collected-sources", { collectedSourceKeys: [], uncollectedSourceKeys: [1] }, "POST"],
    ["delete-pickup-completion", { eventUid: "event-1", recruitmentGroupUid: 1 }, "DELETE"],
    ["delete-pickup-completion", { eventUid: 1 }, "DELETE"],
    ["delete-timeline-item", { itemUid: "" }, "DELETE"],
    ["delete-timeline-item", { itemUid: 1 }, "DELETE"],
  ])("rejects invalid consumed values for %s", (intent, payload, method) => {
    expect(() => decodePyroxeneActionPayload({ intent, payload }, method)).toThrow();
  });

  it.each([null, [], "payload", 42])("rejects unreadable payload %p", (payload) => {
    expect(() => decodePyroxeneActionPayload({ intent: "save-buy", payload }, "POST")).toThrow();
  });

  it("rejects unknown intents and the legacy wire format", () => {
    expect(() => decodePyroxeneActionPayload({ intent: "unknown", payload: {} }, "POST")).toThrow();
    expect(() =>
      decodePyroxeneActionPayload({ createData: { buy: { quantity: 100, date: "2026-08-08" } } }, "POST"),
    ).toThrow();
  });
});

const dispatchCases = [
  {
    name: "save-owned-resources",
    intent: "save-owned-resources",
    payload: {
      resources: { pyroxene: 1_200, oneTimeTicket: 1, tenTimeTicket: 2, inputAt: "loader-metadata" },
      eventUid: null,
      collectedSourceKeys: ["event_reward:event-1"],
      uncollectedSourceKeys: ["event_reward:event-2"],
    },
    method: "POST",
    verify: () => {
      // Received-reward changes go into the same update as the resources.
      expect(mockCreatePyroxeneOwnedResource).toHaveBeenCalledWith(
        env,
        1,
        {
          pyroxene: 1_200,
          oneTimeTicket: 1,
          tenTimeTicket: 2,
        },
        {
          inputAt: expect.any(String),
          collectedSources: { add: ["event_reward:event-1"], remove: ["event_reward:event-2"] },
        },
      );
      expect(mockUpsertCollectedSources).not.toHaveBeenCalled();
      expect(mockDeleteCollectedSource).not.toHaveBeenCalled();
    },
  },
  {
    name: "save-buy",
    intent: "save-buy",
    payload: { quantity: 100, date: "2026-08-08", repeatType: "monthly_first", monthlyCount: 2 },
    method: "POST",
    verify: () => {
      expect(mockCreateBuyPyroxene).toHaveBeenCalledWith(env, 1, "2026-08-08", 100, {
        repeatType: "monthly_first",
        monthlyCount: 2,
      });
    },
  },
  {
    name: "save-monthly-package",
    intent: "save-monthly-package",
    payload: {
      startDate: "2026-08-08T00:00:00.000Z",
      packageType: "half",
      autoRepurchase: true,
      options: defaultPyroxenePlannerOptions,
    },
    method: "POST",
    verify: () => {
      expect(mockCreatePyroxeneMonthlyPackage).toHaveBeenCalledWith(env, 1, "2026-08-08T00:00:00.000Z", "half", true);
      expect(mockUpdatePyroxenePlannerOptions).toHaveBeenCalledWith(env, 1, expect.any(Function), { ctx });
    },
  },
  {
    name: "save-ap-package",
    intent: "save-ap-package",
    payload: {
      startDate: "2026-08-08T00:00:00.000Z",
      autoRepurchase: false,
      options: defaultPyroxenePlannerOptions,
    },
    method: "POST",
    verify: () => {
      expect(mockCreatePyroxeneApPackage).toHaveBeenCalledWith(env, 1, "2026-08-08T00:00:00.000Z", false);
      expect(mockUpdatePyroxenePlannerOptions).toHaveBeenCalledWith(env, 1, expect.any(Function), { ctx });
    },
  },
  {
    name: "save-attendance",
    intent: "save-attendance",
    payload: { startDate: "2026-08-08T00:00:00.000Z" },
    method: "POST",
    verify: () => {
      expect(mockCreateAttendance).toHaveBeenCalledWith(env, 1, "2026-08-08T00:00:00.000Z");
    },
  },
  {
    name: "save-other",
    intent: "save-other",
    payload: {
      resources: { pyroxene: 1_200, oneTimeTicket: 1, tenTimeTicket: 2, inputAt: "loader-metadata" },
      description: "other",
      date: "2026-08-08",
    },
    method: "POST",
    verify: () => {
      expect(mockCreateOtherPyroxeneGain).toHaveBeenCalledWith(env, 1, "2026-08-08", 1_200, 1, 2, "other");
    },
  },
  {
    name: "update-event-data",
    intent: "update-event-data",
    payload: { eventUid: "event-1", expectedTrials: 10 },
    method: "POST",
    verify: () => {
      expect(mockUpsertPyroxeneEventData).toHaveBeenCalledWith(env, 1, "event-1", { expectedTrials: 10 });
    },
  },
  {
    name: "save-options",
    intent: "save-options",
    payload: { options: defaultPyroxenePlannerOptions },
    method: "POST",
    verify: () => {
      expect(mockUpdatePyroxenePlannerOptions).toHaveBeenCalledWith(env, 1, expect.any(Function), { ctx });
    },
  },
  {
    name: "collect-source",
    intent: "collect-source",
    payload: { sourceKey: "source-1" },
    method: "POST",
    verify: () => {
      expect(mockUpsertCollectedSources).toHaveBeenCalledWith(env, 1, ["source-1"]);
    },
  },
  {
    name: "uncollect-source",
    intent: "uncollect-source",
    payload: { sourceKey: "source-1" },
    method: "DELETE",
    verify: () => {
      expect(mockDeleteCollectedSource).toHaveBeenCalledWith(env, 1, "source-1");
    },
  },
  {
    name: "save-collected-sources",
    intent: "save-collected-sources",
    payload: { collectedSourceKeys: ["source-1"], uncollectedSourceKeys: ["source-2"] },
    method: "POST",
    verify: () => {
      expect(mockUpdateCollectedSources).toHaveBeenCalledWith(env, 1, { add: ["source-1"], remove: ["source-2"] });
      expect(mockCreatePyroxeneOwnedResource).not.toHaveBeenCalled();
    },
  },
  {
    name: "delete-pickup-completion",
    intent: "delete-pickup-completion",
    payload: { eventUid: "event-1", recruitmentGroupUid: "group-1" },
    method: "DELETE",
    verify: () => {
      expect(mockGetRecruitmentResultsByRecruitmentGroupUids).toHaveBeenCalledWith(env, 1, ["group-1"]);
      expect(mockDeleteRecruitmentResult).toHaveBeenCalledWith(env, 1, "result-1");
    },
  },
  {
    name: "delete-timeline-item",
    intent: "delete-timeline-item",
    payload: { itemUid: "item-1" },
    method: "DELETE",
    verify: () => {
      expect(mockDeletePyroxeneTimelineItem).toHaveBeenCalledWith(env, 1, "item-1");
    },
  },
] as const;

describe("Pyroxene action dispatch", () => {
  it.each(dispatchCases)("dispatches $name to its current handler", async ({ intent, payload, method, verify }) => {
    const response = await action(actionArgs(intent, payload, method));

    expect(response).toMatchObject({ success: true });
    verify();
  });

  it("returns the server-confirmed owned-resource save time", async () => {
    const response = await action(
      actionArgs("save-owned-resources", { resources: { pyroxene: 1, oneTimeTicket: 0, tenTimeTicket: 0 } }, "POST"),
    );

    const savedAt = (response as { savedAt: unknown }).savedAt;
    expect(response).toEqual({ success: true, savedAt: expect.any(String) });
    expect(mockCreatePyroxeneOwnedResource).toHaveBeenCalledWith(
      env,
      1,
      { pyroxene: 1, oneTimeTicket: 0, tenTimeTicket: 0 },
      { inputAt: savedAt },
    );
  });

  const completeEvent = (eventUid: string, favorites: { contentId: string; studentId: string }[]) => {
    mockGetUserFavoritedStudents.mockResolvedValue(favorites);
    return action(
      actionArgs(
        "save-owned-resources",
        { resources: { pyroxene: 1, oneTimeTicket: 0, tenTimeTicket: 0 }, eventUid },
        "POST",
      ),
    );
  };

  it("records only the pickups that are 관심 학생 when completing an event", async () => {
    mockGetPyroxenePlannerContents.mockResolvedValue([
      {
        kind: "event",
        uid: "event-1",
        recruitmentGroupUid: "group-1",
        recruitments: [
          { pickup: true, student: { uid: "student-1", initialTier: 2 } },
          { pickup: true, student: { uid: "student-2", initialTier: 3 } },
          { pickup: false, student: { uid: "student-3", initialTier: 1 } },
        ],
      },
    ]);

    const response = await completeEvent("event-1", [
      { contentId: "event-1", studentId: "student-1" },
      { contentId: "event-1", studentId: "student-3" },
      { contentId: "other-event", studentId: "student-2" },
    ]);

    expect(response).toEqual({ success: true, savedAt: expect.any(String) });
    expect(mockGetUserFavoritedStudents).toHaveBeenCalledWith(env, 1, undefined, { ctx });
    expect(mockCompleteRecruitmentResultWithStudents).toHaveBeenCalledWith(env, 1, {
      recruitmentGroupUid: "group-1",
      contentUid: "event-1",
      recruitedStudents: [{ studentUid: "student-1", tier: 2, pickup: true }],
    });
  });

  it("matches a merged group entry's pickups against the favorites of the event each pickup came from", async () => {
    mockGetPyroxenePlannerContents.mockResolvedValue([
      {
        kind: "event",
        uid: "group:group-1",
        recruitmentGroupUid: "group-1",
        recruitments: [
          { pickup: true, student: { uid: "student-1", initialTier: null }, sourceContentUid: "rerun" },
          { pickup: true, student: { uid: "student-2", initialTier: 3 }, sourceContentUid: "permanent" },
        ],
      },
    ]);

    await completeEvent("group:group-1", [
      { contentId: "rerun", studentId: "student-1" },
      { contentId: "group:group-1", studentId: "student-2" },
    ]);

    expect(mockCompleteRecruitmentResultWithStudents).toHaveBeenCalledWith(env, 1, {
      recruitmentGroupUid: "group-1",
      contentUid: "group:group-1",
      recruitedStudents: [{ studentUid: "student-1", tier: 3, pickup: true }],
    });
  });

  it("saves the completion without students when no pickup is a 관심 학생", async () => {
    mockGetPyroxenePlannerContents.mockResolvedValue([
      {
        kind: "event",
        uid: "event-1",
        recruitmentGroupUid: "group-1",
        recruitments: [{ pickup: true, student: { uid: "student-1", initialTier: 2 } }],
      },
    ]);

    const response = await completeEvent("event-1", []);

    expect(response).toEqual({ success: true, savedAt: expect.any(String) });
    expect(mockCompleteRecruitmentResultWithStudents).toHaveBeenCalledWith(env, 1, {
      recruitmentGroupUid: "group-1",
      contentUid: "event-1",
      recruitedStudents: [],
    });
  });

  it("writes nothing when the completion cannot be resolved", async () => {
    mockGetPyroxenePlannerContents.mockResolvedValue([
      {
        kind: "event",
        uid: "event-1",
        recruitmentGroupUid: "group-1",
        recruitments: [{ pickup: true, student: { uid: "student-1", initialTier: 2 } }],
      },
    ]);
    mockGetUserFavoritedStudents.mockRejectedValue(new Error("PostgreSQL timeout details"));

    const response = await action(
      actionArgs(
        "save-owned-resources",
        { resources: { pyroxene: 1, oneTimeTicket: 0, tenTimeTicket: 0 }, eventUid: "event-1" },
        "POST",
      ),
    );

    expect(response).toMatchObject({
      data: { success: false, error: "보유 재화를 저장하지 못했어요" },
      init: { status: 500 },
    });
    expect(mockCreatePyroxeneOwnedResource).not.toHaveBeenCalled();
    expect(mockCompleteRecruitmentResultWithStudents).not.toHaveBeenCalled();
  });

  it("returns a meaningful error and hides internal owned-resource failures", async () => {
    mockCreatePyroxeneOwnedResource.mockRejectedValue(new Error("PostgreSQL connection details"));

    const response = await action(
      actionArgs("save-owned-resources", { resources: { pyroxene: 1, oneTimeTicket: 0, tenTimeTicket: 0 } }, "POST"),
    );

    expect(response).toMatchObject({
      data: { success: false, error: "보유 재화를 저장하지 못했어요" },
      init: { status: 500 },
    });
    expect(mockLoggerError).toHaveBeenCalledWith("Failed to save pyroxene owned resources", expect.any(Error), {
      operation: "save-owned-resources",
      userId: 1,
    });
  });

  it("returns a save error for received rewards instead of throwing to the error page", async () => {
    mockUpdateCollectedSources.mockRejectedValue(new Error("PostgreSQL timeout details"));

    const response = await action(
      actionArgs("save-collected-sources", { collectedSourceKeys: ["source-1"], uncollectedSourceKeys: [] }, "POST"),
    );

    expect(response).toMatchObject({
      data: { success: false, error: "받은 보상을 저장하지 못했어요" },
      init: { status: 500 },
    });
    expect(mockLoggerError).toHaveBeenCalledWith("Failed to save pyroxene received rewards", expect.any(Error), {
      operation: "save-collected-sources",
      userId: 1,
    });
  });

  it("returns the approved revision conflict message without exposing internals", async () => {
    const conflict = new Error("database-specific details");
    conflict.name = "PlannerStateRevisionConflictError";
    mockCreateBuyPyroxene.mockRejectedValue(conflict);

    const response = await action(
      actionArgs("save-buy", { quantity: 100, date: "2026-08-08", repeatType: "fixed_days", monthlyCount: 1 }, "POST"),
    );

    expect(response).toMatchObject({
      data: { success: false, error: PLANNER_STATE_REVISION_CONFLICT_MESSAGE, revisionConflict: true },
      init: { status: 409 },
    });
  });

  it("uses the same revision conflict message for owned-resource saves", async () => {
    const conflict = new Error("database-specific details");
    conflict.name = "PlannerStateRevisionConflictError";
    mockCreatePyroxeneOwnedResource.mockRejectedValue(conflict);

    const response = await action(
      actionArgs("save-owned-resources", { resources: { pyroxene: 1, oneTimeTicket: 0, tenTimeTicket: 0 } }, "POST"),
    );

    expect(response).toMatchObject({
      data: { success: false, error: PLANNER_STATE_REVISION_CONFLICT_MESSAGE, revisionConflict: true },
      init: { status: 409 },
    });
  });

  it("returns HTTP 400 before executing a write for malformed payloads", async () => {
    const response = await action(
      actionArgs(
        "save-owned-resources",
        { resources: { pyroxene: "1200", oneTimeTicket: 1, tenTimeTicket: 2 } },
        "POST",
      ),
    );

    expect(response).toMatchObject({ data: { success: false }, init: { status: 400 } });
    expect(mockCreatePyroxeneOwnedResource).not.toHaveBeenCalled();
  });
});
