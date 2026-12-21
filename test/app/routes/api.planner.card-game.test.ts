import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockGetActiveSensei = jest.fn<(...args: unknown[]) => Promise<{ id: number } | null>>();
const mockSaveCardGamePlan = jest.fn<(...args: unknown[]) => Promise<unknown>>();

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: mockGetActiveSensei }));
jest.mock("~/models/planner-state", () => ({ saveCardGamePlan: mockSaveCardGamePlan }));

import { action } from "~/routes/api.planner.card-game";

const env = {} as Env;
const ctx = {} as ExecutionContext;
const plan = { games: [{ progress: 5, done: false }], sweeps: 3, sweepsDone: 1 };

function actionArgs(body: unknown) {
  return {
    context: { cloudflare: { env, ctx } },
    request: new Request("https://mollulog.test/api/planner/card-game", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    }),
  } as never;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetActiveSensei.mockResolvedValue({ id: 7 });
  mockSaveCardGamePlan.mockImplementation(async (_env, _userId, _uid, submitted) => submitted);
});

describe("card game planner API", () => {
  it("requires a signed-in Sensei", async () => {
    mockGetActiveSensei.mockResolvedValue(null);
    expect(await action(actionArgs({ shopStateUid: "shop-1", plan }))).toMatchObject({
      data: { success: false },
      init: { status: 401 },
    });
    expect(mockSaveCardGamePlan).not.toHaveBeenCalled();
  });

  it("returns an unreadable body as HTTP 400", async () => {
    expect(await action(actionArgs("{"))).toMatchObject({ data: { success: false }, init: { status: 400 } });
  });

  it.each([
    ["no shop state", { plan }],
    ["a blank shop state", { shopStateUid: " ", plan }],
    ["no plan", { shopStateUid: "shop-1" }],
    ["a plan without games", { shopStateUid: "shop-1", plan: { ...plan, games: [] } }],
  ])("returns %s as HTTP 400 without saving", async (_name, body) => {
    expect(await action(actionArgs(body))).toMatchObject({ data: { success: false }, init: { status: 400 } });
    expect(mockSaveCardGamePlan).not.toHaveBeenCalled();
  });

  it("saves the plan for the Sensei and returns what was stored", async () => {
    const result = await action(actionArgs({ shopStateUid: "shop-1", plan }));
    expect(mockSaveCardGamePlan).toHaveBeenCalledWith(env, 7, "shop-1", plan, { ctx });
    expect(result).toMatchObject({ data: { success: true, plan } });
  });

  it("returns a failed save as HTTP 500", async () => {
    mockSaveCardGamePlan.mockRejectedValue(new Error("database down"));
    expect(await action(actionArgs({ shopStateUid: "shop-1", plan }))).toMatchObject({
      data: { success: false },
      init: { status: 500 },
    });
  });
});
