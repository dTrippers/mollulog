import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockGetEventMetadata = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetEventMinigameType = jest.fn<(...args: unknown[]) => Promise<string | null>>();

jest.mock("~/models/event-content", () => ({
  getEventMetadata: mockGetEventMetadata,
  getEventMinigameType: mockGetEventMinigameType,
}));
jest.mock("~/routes/events.$uid._components/CardGameScreen", () => ({ default: () => null }));

import { loader } from "~/routes/events.$uid.shop.card-game";

const env = {} as Env;
const ctx = {} as ExecutionContext;

function load(uid: string | undefined = "event-1") {
  return loader({
    params: { uid },
    context: { cloudflare: { env, ctx } },
    request: new Request("https://mollulog.test/events/event-1/shop/card-game"),
  } as never);
}

async function statusOf(promise: Promise<unknown>) {
  try {
    await promise;
    return null;
  } catch (thrown) {
    return thrown instanceof Response ? thrown.status : "other";
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetEventMetadata.mockResolvedValue({ name: "Event", contentType: "event" });
  mockGetEventMinigameType.mockResolvedValue("card_game");
});

describe("card game route loader", () => {
  it("returns the event for an event with a card game", async () => {
    expect(await load()).toEqual({ eventUid: "event-1", eventName: "Event" });
  });

  it("returns 404 for an event whose minigame is not the card game", async () => {
    mockGetEventMinigameType.mockResolvedValue("janken");
    expect(await statusOf(load())).toBe(404);
  });

  it("returns 404 for an event without a minigame", async () => {
    mockGetEventMinigameType.mockResolvedValue(null);
    expect(await statusOf(load())).toBe(404);
  });

  it("returns 404 for an unknown event and for a missing uid", async () => {
    mockGetEventMetadata.mockResolvedValue(null);
    expect(await statusOf(load())).toBe(404);
    expect(await statusOf(load(""))).toBe(404);
  });

  it("redirects a live broadcast to its own page", async () => {
    mockGetEventMetadata.mockResolvedValue({ name: "Live", contentType: "live" });
    const result = (await load()) as Response;
    expect(result.status).toBe(301);
    expect(result.headers.get("Location")).toBe("/lives/event-1");
  });
});
