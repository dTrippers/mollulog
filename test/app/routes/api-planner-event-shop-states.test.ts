import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockGetActiveSensei = jest.fn<() => Promise<{ id: number } | null>>();
const mockGetEventMetadata = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetEventShopContent = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetEventShopStates = jest.fn<(...args: unknown[]) => Promise<Record<string, unknown>>>();
const mockGetRecruitedStudents = jest.fn<(...args: unknown[]) => Promise<{ studentUid: string }[]>>();

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: mockGetActiveSensei }));
jest.mock("~/models/event-content", () => ({
  getEventMetadata: mockGetEventMetadata,
  getEventShopContent: mockGetEventShopContent,
}));
jest.mock("~/models/event-shop-state", () => ({ getEventShopStates: mockGetEventShopStates }));
jest.mock("~/models/recruited-student", () => ({ getRecruitedStudents: mockGetRecruitedStudents }));
const mockTranslatedResourceNames = jest.fn<() => Promise<Map<string, string>>>();
jest.mock("~/models/event-shop-names", () => ({ getTranslatedEventShopResourceNames: mockTranslatedResourceNames }));
jest.mock("~/models/timeline-dates.server", () => ({
  getTimelineContent: async () => ({ contentType: "event", contentUid: "1", name: "이벤트" }),
}));
jest.mock("~/views/planner-namer", () => ({
  loadPlannerNamer: async (_env: unknown, language: string) => ({
    namer: {
      content: () => "English Event",
      student: (_uid: string, koreanName: string) => (language === "ko" ? koreanName : "English Student"),
    },
    namesUnavailable: false,
  }),
}));
const mockLogError = jest.fn();
jest.mock("~/lib/observability.server", () => ({ getLogger: () => ({ error: mockLogError }) }));

import { createDefaultEventShopState } from "~/domain/event-shop-state";
import { action } from "~/routes/api.planner.event-shop-states";

const env = {} as Env;
const ctx = {} as ExecutionContext;

function actionArgs(payload: unknown) {
  return {
    context: { cloudflare: { env, ctx } },
    request: new Request("https://mollulog.test/api/planner/event-shop-states", {
      method: "POST",
      body: JSON.stringify(payload),
      headers: { "Content-Type": "application/json" },
    }),
  } as never;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetActiveSensei.mockResolvedValue({ id: 7 });
  mockGetEventMetadata.mockResolvedValue({ name: "Event", shopContentUid: "canonical-shop-1" });
  mockGetRecruitedStudents.mockResolvedValue([{ studentUid: "student-1" }]);
  mockGetEventShopContent.mockResolvedValue({
    stages: [{ uid: "stage-1", entryAp: 10, index: "9-1", difficulty: 1, rewards: [] }],
    shopResources: [
      {
        uid: "shop-item-1",
        resource: { uid: "item-1", name: "Shop Item" },
        paymentResource: { uid: "currency-1", name: "Event Token" },
        purchaseTiers: [{ paymentResource: { uid: "tier-currency-1", name: "Tier Token" } }],
      },
    ],
    eventRewardBonus: [
      {
        uid: "bonus-currency-1",
        name: "Bonus Token",
        rewardBonuses: [{ student: { uid: "student-1", name: "Student" } }],
      },
    ],
    minigameConfig: null,
  });
  mockGetEventShopStates.mockResolvedValue({ "canonical-shop-1": { itemQuantities: { "item-1": 1 } } });
});

describe("planner event shop state batch lookup", () => {
  it("returns a verified canonical account plan or an explicit empty account state", async () => {
    const result = await action(
      actionArgs({
        requestId: "request-1",
        events: [
          { timelineUid: "timeline-1", shopStateUid: "canonical-shop-1" },
          { timelineUid: "timeline-2", shopStateUid: "canonical-shop-1" },
        ],
      }),
    );

    expect(result).toMatchObject({
      success: true,
      requestId: "request-1",
      states: [
        {
          timelineUid: "timeline-1",
          shopStateUid: "canonical-shop-1",
          status: "available",
          eventName: "Event",
          displayCatalog: {
            shopItemNamesByUid: { "shop-item-1": "Shop Item" },
            resourceNamesByUid: {
              "item-1": "Shop Item",
              "currency-1": "Event Token",
              "tier-currency-1": "Tier Token",
              "bonus-currency-1": "Bonus Token",
            },
            bonusResourceNamesByUid: { "bonus-currency-1": "Bonus Token" },
            stageLabelsByUid: { "stage-1": "퀘스트 9-1" },
            sweepStageUids: ["stage-1"],
            studentNamesByUid: { "student-1": "Student" },
            hasMinigame: false,
          },
        },
        {
          timelineUid: "timeline-2",
          shopStateUid: "canonical-shop-1",
          status: "available",
          eventName: "Event",
          defaultState: createDefaultEventShopState(
            [{ uid: "stage-1", entryAp: 10, index: "9-1", difficulty: 1, rewards: [] }],
            ["student-1"],
          ),
        },
      ],
    });
    expect(mockGetEventShopStates).toHaveBeenCalledWith(env, 7, ["canonical-shop-1", "timeline-1", "timeline-2"], {
      ctx,
    });
  });

  it("labels a stage without a number by its kind", async () => {
    const content = (await mockGetEventShopContent()) as object;
    mockGetEventShopContent.mockResolvedValue({
      ...content,
      stages: [{ uid: "stage-1", entryAp: 10, index: " ", difficulty: 1, rewards: [] }],
    });

    const result = await action(
      actionArgs({ requestId: "request-1", events: [{ timelineUid: "timeline-1", shopStateUid: "canonical-shop-1" }] }),
    );

    expect(result).toMatchObject({
      states: [{ displayCatalog: { stageLabelsByUid: { "stage-1": "퀘스트 스테이지" } } }],
    });
  });

  it("marks unresolved or mismatched identities unavailable instead of treating them as guest-only", async () => {
    mockGetEventMetadata.mockImplementation(async (_env, uid) =>
      uid === "missing" ? null : { name: "Event", shopContentUid: "canonical-shop-1" },
    );

    const result = await action(
      actionArgs({
        events: [
          { timelineUid: "timeline-1", shopStateUid: "wrong-canonical-key" },
          { timelineUid: "missing", shopStateUid: "missing" },
        ],
      }),
    );

    expect(result).toMatchObject({
      success: true,
      states: [
        { timelineUid: "timeline-1", shopStateUid: "wrong-canonical-key", status: "unavailable" },
        { timelineUid: "missing", shopStateUid: "missing", status: "unavailable" },
      ],
    });
    expect(mockGetEventShopStates).not.toHaveBeenCalled();
  });

  it("includes road-puzzle completion reward names in the planner display catalog", async () => {
    mockGetEventShopContent.mockResolvedValue({
      stages: [],
      shopResources: [],
      eventRewardBonus: [],
      minigameConfig: {
        minigameType: "road_puzzle",
        payment: {
          resourceType: "Item",
          resourceUid: "sticker",
          resourceName: "하이랜더 기념 스티커",
          quantity: 150,
        },
        payments: [],
        rewardGroups: [],
        roadPuzzle: {
          rounds: [
            {
              rewards: [
                { resourceUid: "wrench", resourceName: "파이프 렌치" },
                { resourceUid: "eleph", resourceName: "아오바의 엘레프" },
                { resourceUid: "pyroxene", resourceName: "청휘석" },
              ],
              additionalRewards: [{ resourceUid: "path-reward", resourceName: "경로 크레딧" }],
            },
          ],
          railSetReward: [{ resourceUid: "rail-set-reward", resourceName: "레일 세트 크레딧" }],
        },
      },
    });

    const result = await action(
      actionArgs({ events: [{ timelineUid: "timeline-1", shopStateUid: "canonical-shop-1" }] }),
    );
    expect(result).toMatchObject({
      states: [
        {
          displayCatalog: {
            resourceNamesByUid: {
              sticker: "하이랜더 기념 스티커",
              wrench: "파이프 렌치",
              eleph: "아오바의 엘레프",
              pyroxene: "청휘석",
            },
          },
        },
      ],
    });
    const response = result as { states: Array<{ displayCatalog: { resourceNamesByUid: Record<string, string> } }> };
    expect(response.states[0]?.displayCatalog.resourceNamesByUid).not.toHaveProperty("path-reward");
    expect(response.states[0]?.displayCatalog.resourceNamesByUid).not.toHaveProperty("rail-set-reward");
  });

  it("marks the batch unavailable when account reads fail", async () => {
    mockGetEventShopStates.mockRejectedValue(new Error("database failure"));

    const result = await action(
      actionArgs({ events: [{ timelineUid: "timeline-1", shopStateUid: "canonical-shop-1" }] }),
    );

    expect(result).toMatchObject({
      success: true,
      states: [{ timelineUid: "timeline-1", shopStateUid: "canonical-shop-1", status: "unavailable" }],
    });
  });

  it("tells an English page that shop names could not be read from names the game does not have", async () => {
    const read = async () => {
      const result = (await action(
        actionArgs({ language: "en", events: [{ timelineUid: "timeline-1", shopStateUid: "canonical-shop-1" }] }),
      )) as { states: { displayCatalog: unknown }[] };
      return result.states[0].displayCatalog;
    };

    mockTranslatedResourceNames.mockResolvedValue(new Map([["item-1", "Shop Item"]]));
    const named = await read();
    expect(named).toMatchObject({
      shopItemNamesByUid: { "shop-item-1": "Shop Item" },
      // A currency without a name keeps its row in the comparison.
      bonusResourceNamesByUid: {},
      bonusResourceUids: ["bonus-currency-1"],
    });
    expect(named).not.toHaveProperty("namesUnavailable");

    mockTranslatedResourceNames.mockRejectedValue(new Error("failed"));
    expect(await read()).toMatchObject({ namesUnavailable: true, bonusResourceUids: ["bonus-currency-1"] });
    expect(mockLogError).toHaveBeenCalledTimes(1);
  });
});
