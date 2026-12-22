import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockGetActiveSensei = jest.fn<(...args: unknown[]) => Promise<{ id: number } | null>>();
const mockSaveEventLocationPlan = jest.fn<(...args: unknown[]) => Promise<unknown>>();

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: mockGetActiveSensei }));
jest.mock("~/models/planner-state", () => ({ saveEventLocationPlan: mockSaveEventLocationPlan }));

import { action } from "~/routes/api.planner.event-location";

const env = {} as Env;
const ctx = {} as ExecutionContext;
const plan = { targetRuns: 28, doneRuns: 3, opartsUid: "110", editedAt: 1_700_000_000_000 };

function actionArgs(body: unknown) {
  return {
    context: { cloudflare: { env, ctx } },
    request: new Request("https://mollulog.test/api/planner/event-location", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    }),
  } as never;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetActiveSensei.mockResolvedValue({ id: 7 });
  mockSaveEventLocationPlan.mockImplementation(async (_env, _userId, _uid, submitted) => submitted);
});

describe("event location planner API", () => {
  it("requires a signed-in Sensei", async () => {
    mockGetActiveSensei.mockResolvedValue(null);
    expect(await action(actionArgs({ shopStateUid: "shop-1", plan }))).toMatchObject({
      data: { success: false },
      init: { status: 401 },
    });
    expect(mockSaveEventLocationPlan).not.toHaveBeenCalled();
  });

  it("returns an unreadable body as HTTP 400", async () => {
    expect(await action(actionArgs("{"))).toMatchObject({ data: { success: false }, init: { status: 400 } });
  });

  it.each([
    ["no shop state", { plan }],
    ["a blank shop state", { shopStateUid: " ", plan }],
    ["no plan", { shopStateUid: "shop-1" }],
    ["a negative target", { shopStateUid: "shop-1", plan: { ...plan, targetRuns: -1 } }],
    ["a fractional done count", { shopStateUid: "shop-1", plan: { ...plan, doneRuns: 1.5 } }],
    ["a blank oparts", { shopStateUid: "shop-1", plan: { ...plan, opartsUid: "" } }],
    ["a plan without an edit stamp", { shopStateUid: "shop-1", plan: { ...plan, editedAt: undefined } }],
    ["a plan with an invalid edit stamp", { shopStateUid: "shop-1", plan: { ...plan, editedAt: -1 } }],
  ])("returns %s as HTTP 400 without saving", async (_name, body) => {
    expect(await action(actionArgs(body))).toMatchObject({ data: { success: false }, init: { status: 400 } });
    expect(mockSaveEventLocationPlan).not.toHaveBeenCalled();
  });

  it("saves the plan for the Sensei and returns what was stored", async () => {
    const result = await action(actionArgs({ shopStateUid: "shop-1", plan }));
    expect(mockSaveEventLocationPlan).toHaveBeenCalledWith(env, 7, "shop-1", plan, { ctx });
    expect(result).toMatchObject({ data: { success: true, plan } });
  });

  it("returns success with the stored plan when the model keeps a newer one", async () => {
    const newer = { ...plan, targetRuns: 30, editedAt: plan.editedAt + 1000 };
    mockSaveEventLocationPlan.mockResolvedValue(newer);
    expect(await action(actionArgs({ shopStateUid: "shop-1", plan }))).toMatchObject({
      data: { success: true, plan: newer },
    });
  });

  it("accepts a target with no upper limit and a done count above it, which a pause in the middle of typing leaves", async () => {
    const passing = { ...plan, targetRuns: 10_000_000, doneRuns: 20_000_000 };
    await action(actionArgs({ shopStateUid: "shop-1", plan: passing }));
    expect(mockSaveEventLocationPlan).toHaveBeenCalledWith(env, 7, "shop-1", passing, { ctx });
  });

  it("returns a failed save as HTTP 500", async () => {
    mockSaveEventLocationPlan.mockRejectedValue(new Error("database down"));
    expect(await action(actionArgs({ shopStateUid: "shop-1", plan }))).toMatchObject({
      data: { success: false },
      init: { status: 500 },
    });
  });
});
