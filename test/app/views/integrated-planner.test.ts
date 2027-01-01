import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { EventShopState } from "~/domain/event-shop-state";

const mockGetEventContentSchedule = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetEventMetadata = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetEventShopContent = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetShopAvailableEvents = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetEventShopStates = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetUserFavoritedStudents = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetRecruitmentResults = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetRecruitedStudents = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetRecruitmentGroupsByUids = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetPyroxeneUserState = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetPyroxenePlannerContents = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetTimelineContentDatesByContentUid = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetTimelineContents = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetEventScheduleRows = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockRunQuery = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetPlannerState = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetAllStudents = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetUserResourceInventory = jest.fn<(...args: unknown[]) => Promise<unknown>>();

jest.mock("~/models/event-content", () => ({
  getEventContentSchedule: mockGetEventContentSchedule,
  getEventMetadata: mockGetEventMetadata,
  getEventShopContent: mockGetEventShopContent,
  getShopAvailableEvents: mockGetShopAvailableEvents,
}));
jest.mock("~/models/event-shop-state", () => ({ getEventShopStates: mockGetEventShopStates }));
jest.mock("~/models/planner-state", () => ({ getPlannerState: mockGetPlannerState }));
jest.mock("~/models/favorite-students", () => ({ getUserFavoritedStudents: mockGetUserFavoritedStudents }));
jest.mock("~/models/recruitment-result.server", () => ({
  getRecruitmentResultsByRecruitmentGroupUids: mockGetRecruitmentResults,
}));
jest.mock("~/models/recruited-student", () => ({ getRecruitedStudents: mockGetRecruitedStudents }));
jest.mock("~/models/student", () => ({ getAllStudents: mockGetAllStudents }));
jest.mock("~/models/user-resource-inventory", () => ({
  getUserResourceInventoryMapByItemUids: mockGetUserResourceInventory,
}));
jest.mock("~/models/recruitment", () => ({ getRecruitmentGroupsByUids: mockGetRecruitmentGroupsByUids }));
jest.mock("~/models/pyroxene-planner", () => ({ getPyroxeneUserState: mockGetPyroxeneUserState }));
jest.mock("~/views/pyroxene", () => ({ getPyroxenePlannerContents: mockGetPyroxenePlannerContents }));
jest.mock("~/models/timeline-content.server", () => ({ getEventScheduleRows: mockGetEventScheduleRows }));
jest.mock("~/models/timeline-dates.server", () => ({
  getTimelineContentDatesByContentUid: mockGetTimelineContentDatesByContentUid,
  getTimelineContents: mockGetTimelineContents,
}));
// Only the forecast test runs the actual getEventContentSchedule, which reads BAQL through these.
jest.mock("~/lib/baql", () => ({ runQuery: mockRunQuery }));
jest.mock("~/lib/cache", () => ({
  cacheKey: (...parts: unknown[]) => parts.join("::"),
  cacheQuery: (params: Record<string, unknown>) => JSON.stringify(params),
  fetchLazySourceCached: (_env: unknown, _key: string, fn: () => Promise<unknown>) => fn(),
}));

import { getIntegratedPlannerData } from "~/views/integrated-planner";
import { janken860Fixture } from "../domain/fixtures/janken-860";

const env = {} as Env;
const ctx = {} as ExecutionContext;

beforeEach(() => {
  jest.clearAllMocks();
  mockGetEventContentSchedule.mockResolvedValue(null);
  mockGetEventMetadata.mockResolvedValue({
    uid: "timeline-event-1",
    name: "Event",
    contentType: "event",
    runType: "first",
    since: "2026-09-01T00:00:00.000Z",
    until: "2026-09-30T00:00:00.000Z",
    contentUid: "content-1",
    shopContentUid: "canonical-shop-1",
  });
  mockGetEventShopContent.mockResolvedValue({ shopResources: [{}] });
  mockGetShopAvailableEvents.mockResolvedValue([{ uid: "timeline-event-1", name: "Event" }]);
  mockGetUserFavoritedStudents.mockResolvedValue([]);
  mockGetEventShopStates.mockResolvedValue({});
  mockGetRecruitmentResults.mockResolvedValue([]);
  mockGetRecruitedStudents.mockResolvedValue([]);
  mockGetPlannerState.mockResolvedValue({ jankenProgress: {}, ap: null });
  mockGetAllStudents.mockResolvedValue([]);
  mockGetUserResourceInventory.mockResolvedValue({});
  mockGetRecruitmentGroupsByUids.mockResolvedValue([]);
  mockGetPyroxeneUserState.mockResolvedValue({
    latestResources: null,
    timelineItems: [],
    options: null,
    eventData: [],
    collectedSourceKeys: new Set(),
  });
  mockGetPyroxenePlannerContents.mockResolvedValue([]);
  mockGetTimelineContentDatesByContentUid.mockResolvedValue({
    startAt: "2026-09-01T00:00:00.000Z",
    endAt: "2026-09-30T00:00:00.000Z",
  });
  mockGetTimelineContents.mockResolvedValue([]);
});

describe("integrated planner view", () => {
  it("loads the janken progress and default inventory used by AP calculations", async () => {
    const entry = {
      progress: {
        currentTier: 4,
        heldEleph: 45,
        cumulativeScore: 100_000,
        equipmentTier: 1,
        heldEquipmentCurrency: 0,
        clearedStageUids: ["100860101"],
      },
      goals: {
        targetTier: null,
        shopCurrencyMode: "linked",
        manualShopCurrency: 0,
        targetScore: 500_000,
        averageScore: 100_000,
        targetEquipmentTier: null,
      },
    };
    mockGetEventShopContent.mockResolvedValue({
      shopResources: [{}],
      stages: [],
      eventRewardBonus: [],
      minigameConfig: {
        minigameType: "janken",
        payment: { resourceType: "ITEM", resourceUid: "80860", quantity: 1 },
        payments: [],
        rewardGroups: [],
        janken: janken860Fixture,
      },
    });
    mockGetAllStudents.mockResolvedValue([{ uid: "26016", initialTier: 2 }]);
    mockGetRecruitedStudents.mockResolvedValue([{ studentUid: "26016", tier: 4 }]);
    mockGetUserResourceInventory.mockResolvedValue({ "26016": 45 });
    const cardGamePlan = { games: [{ progress: 3, done: false }], sweeps: 0, sweepsDone: 0 };
    const eventLocationPlan = { targetRuns: 28, doneRuns: 2, opartsUid: "110" };
    mockGetPlannerState.mockResolvedValue({
      jankenProgress: { "canonical-shop-1": entry },
      cardGameProgress: { "canonical-shop-1": cardGamePlan },
      eventLocationProgress: { "canonical-shop-1": eventLocationPlan },
      ap: null,
    });

    const result = await getIntegratedPlannerData(env, 7, ctx);

    expect(result.accountState?.jankenProgress["canonical-shop-1"]).toEqual(entry);
    expect(result.accountState?.cardGameProgress).toEqual({ "canonical-shop-1": cardGamePlan });
    expect(result.accountState?.eventLocationProgress).toEqual({ "canonical-shop-1": eventLocationPlan });
    expect(result.shopEvents[0]).toMatchObject({
      jankenStudentGrowthUid: "26016",
      jankenDefaultProgress: { currentTier: 4, heldEleph: 45 },
    });
    expect(mockGetUserResourceInventory).toHaveBeenCalledWith(env, 7, ["26016"]);
  });

  it("attaches a shared recruitment group's completion to its merged entry, not a reward-only sibling", async () => {
    const schedule = (uid: string) => ({ kind: "event", uid, recruitmentGroupUid: "shared-group", recruitments: [] });
    mockGetPyroxenePlannerContents.mockResolvedValue([
      schedule("rerun"),
      schedule("group:shared-group"),
      schedule("permanent"),
    ]);
    mockGetRecruitmentResults.mockResolvedValue([
      { uid: "result-1", recruitmentGroupUid: "shared-group", completedAt: "2026-11-01T00:00:00.000Z" },
    ]);

    const result = await getIntegratedPlannerData(env, 7, ctx);

    expect(result.accountState?.recruitmentCompletions).toEqual([
      { eventUid: "group:shared-group", recruitmentGroupUid: "shared-group" },
    ]);
  });

  it("preserves an endless event's actual end_at separately from pyroxene schedules", async () => {
    const sourceEvent = {
      uid: "event-endless-ended",
      name: "End-dated permanent event",
      startAt: "2026-09-03T11:00:00.000Z",
      endAt: "2026-09-29T02:00:00.000Z",
      endless: true,
      imageUrl: null,
      runType: "rerun",
      contentType: "event",
      contentUid: "event-content-1",
      tags: [],
    };
    mockGetTimelineContents.mockResolvedValue([sourceEvent]);

    const result = await getIntegratedPlannerData(env, null, ctx);

    expect(result.timelineEventsStatus).toBe("available");
    expect(result.timelineEvents).toEqual([sourceEvent]);
    expect(mockGetTimelineContents).toHaveBeenCalledWith(env, expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/), { ctx });
  });

  it("passes content and shop content UIDs through for events, main stories, and pickups", async () => {
    const timelineEvents = [
      {
        uid: "event-1",
        name: "Event",
        startAt: "2026-09-01T00:00:00.000Z",
        endAt: "2026-09-30T00:00:00.000Z",
        endless: false,
        imageUrl: "https://example.test/event.webp",
        runType: "first",
        contentType: "event",
        contentUid: "817",
        shopContentUid: null,
        tags: [],
      },
      {
        uid: "story-1",
        name: "Story",
        startAt: "2026-09-15T00:00:00.000Z",
        endAt: null,
        endless: true,
        imageUrl: "https://example.test/story.webp",
        runType: "permanent",
        contentType: "main_story",
        contentUid: "part-2-1",
        shopContentUid: "863",
        tags: [],
      },
      {
        uid: "pickup-1",
        name: "Pickup",
        startAt: "2026-09-15T00:00:00.000Z",
        endAt: "2026-09-30T00:00:00.000Z",
        endless: false,
        imageUrl: "https://example.test/pickup.webp",
        runType: "first",
        contentType: "pickup",
        contentUid: "pickup-content-1",
        shopContentUid: null,
        tags: [],
      },
      {
        uid: "event-phase-1",
        name: "Event phase",
        startAt: "2026-09-15T00:00:00.000Z",
        endAt: "2026-09-30T00:00:00.000Z",
        endless: false,
        imageUrl: null,
        runType: "first",
        contentType: "event",
        contentUid: null,
        shopContentUid: "854",
        tags: [],
      },
    ];
    mockGetTimelineContents.mockResolvedValue(timelineEvents);

    const result = await getIntegratedPlannerData(env, null, ctx);

    expect(result.timelineEvents).toEqual(timelineEvents);
  });

  it("batch-loads multiple shop states, preferring canonical records and using legacy fallbacks", async () => {
    mockGetShopAvailableEvents.mockResolvedValue([
      { uid: "timeline-event-1", name: "Event 1" },
      { uid: "timeline-event-2", name: "Event 2" },
      { uid: "timeline-event-3", name: "Event 3" },
      { uid: "timeline-event-missing", name: "Missing event" },
    ]);
    mockGetEventMetadata.mockImplementation(async (...args) => {
      const timelineUid = args[1];
      if (timelineUid === "timeline-event-missing") return null;
      if (typeof timelineUid !== "string") return null;
      const shopContentUid =
        timelineUid === "timeline-event-1"
          ? "canonical-shop-1"
          : timelineUid === "timeline-event-2"
            ? "canonical-shop-2"
            : "canonical-shop-3";
      return {
        name: timelineUid,
        contentType: "event",
        runType: "first",
        since: "2026-09-01T00:00:00.000Z",
        until: "2026-09-30T00:00:00.000Z",
        contentUid: timelineUid,
        shopContentUid,
      };
    });
    const canonicalState = { id: "canonical" } as unknown as EventShopState;
    const legacyState = { id: "legacy" } as unknown as EventShopState;
    const fallbackState = { id: "fallback" } as unknown as EventShopState;
    mockGetEventShopStates.mockResolvedValue({
      "canonical-shop-1": canonicalState,
      "timeline-event-1": legacyState,
      "timeline-event-2": fallbackState,
    });

    const result = await getIntegratedPlannerData(env, 7, ctx);

    expect(mockGetEventShopStates).toHaveBeenCalledTimes(1);
    expect(mockGetEventShopStates).toHaveBeenCalledWith(
      env,
      7,
      [
        "canonical-shop-1",
        "timeline-event-1",
        "canonical-shop-2",
        "timeline-event-2",
        "canonical-shop-3",
        "timeline-event-3",
      ],
      { ctx },
    );
    expect(result.shopEvents[0]?.accountState).toBe(canonicalState);
    expect(result.shopEvents[0]?.accountStateStatus).toBe("available");
    expect(result.shopEvents[0]).toMatchObject({
      startAt: "2026-09-01T00:00:00.000Z",
      endAt: "2026-09-30T00:00:00.000Z",
    });
    expect(result.shopEvents[1]?.accountState).toBe(fallbackState);
    expect(result.shopEvents[2]?.accountState).toBeNull();
    expect(result.shopEvents[2]?.accountStateStatus).toBe("available");
    expect(result.shopEvents[3]).toMatchObject({ status: "unavailable", accountStateStatus: "unavailable" });
  });

  it("keeps account shop state explicitly unavailable when the batch read fails", async () => {
    mockGetEventShopStates.mockRejectedValue(new Error("database unavailable"));

    const result = await getIntegratedPlannerData(env, 7, ctx);

    expect(result.shopEvents[0]).toMatchObject({
      status: "available",
      accountState: null,
      accountStateStatus: "unavailable",
    });
  });

  it("does not read account shop states for guests", async () => {
    const result = await getIntegratedPlannerData(env, null, ctx);

    expect(mockGetEventShopStates).not.toHaveBeenCalled();
    expect(result.shopEvents[0]).toMatchObject({ accountState: null, accountStateStatus: "available" });
  });

  it("keeps an undated shop event available without using event metadata dates", async () => {
    mockGetEventContentSchedule.mockResolvedValue({
      startAt: "2026-09-03T00:00:00.000Z",
      endAt: null,
    });
    mockGetTimelineContentDatesByContentUid.mockResolvedValue(null);

    const result = await getIntegratedPlannerData(env, null, ctx);

    expect(result.shopEvents[0]).toMatchObject({
      status: "available",
      startAt: null,
      endAt: null,
      content: { shopResources: [{}] },
      shopStateUid: "canonical-shop-1",
      accountStateStatus: "available",
    });
  });

  it("uses a complete explicit shop schedule in preference to canonical fallback dates", async () => {
    mockGetEventContentSchedule.mockResolvedValue({
      startAt: "2026-09-03T00:00:00.000Z",
      endAt: "2026-09-08T00:00:00.000Z",
    });
    mockGetTimelineContentDatesByContentUid.mockResolvedValue({
      startAt: "2026-09-01T00:00:00.000Z",
      endAt: "2026-09-30T00:00:00.000Z",
    });

    const result = await getIntegratedPlannerData(env, null, ctx);

    expect(result.shopEvents[0]).toMatchObject({
      status: "available",
      startAt: "2026-09-03T00:00:00.000Z",
      endAt: "2026-09-08T00:00:00.000Z",
    });
  });

  it("uses the forecast schedule of the shop event's run when BAQL has not confirmed it", async () => {
    const { getEventContentSchedule } =
      jest.requireActual<typeof import("~/models/event-content")>("~/models/event-content");
    mockGetEventContentSchedule.mockImplementation((...args: unknown[]) =>
      getEventContentSchedule(...(args as Parameters<typeof getEventContentSchedule>)),
    );
    mockRunQuery.mockResolvedValue({ data: { eventContent: { schedules: [] } }, error: undefined });
    mockGetEventScheduleRows.mockResolvedValue([
      {
        uid: "timeline-event-1",
        contentType: "main_story",
        runType: "first",
        contentUid: "main-story-part-1",
        shopContentUid: "canonical-shop-1",
        startAt: "2026-09-03T00:00:00.000Z",
        endAt: "2026-09-08T00:00:00.000Z",
        endless: true,
      },
    ]);

    const result = await getIntegratedPlannerData(env, null, ctx);

    expect(mockGetEventScheduleRows).toHaveBeenCalledWith(env, ["canonical-shop-1"], { ctx });
    expect(result.shopEvents[0]).toMatchObject({
      status: "available",
      startAt: "2026-09-03T00:00:00.000Z",
      endAt: "2026-09-08T00:00:00.000Z",
    });
  });
});
