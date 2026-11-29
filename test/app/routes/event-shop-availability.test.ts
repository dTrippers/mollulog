import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { runQuery } from "~/lib/baql";
import type { EventShopMetadata } from "~/models/event-content";
import { getEventContentSchedule, getEventShopContentForMetadata } from "~/models/event-content";
import { getEventScheduleRows } from "~/models/timeline-content.server";
import {
  getEventShopAvailability,
  getEventShopPortalData,
} from "~/routes/events.$uid._components/event-shop-availability";

jest.mock("~/models/event-content", () => ({
  getEventContentSchedule: jest.fn(),
  getEventShopContentForMetadata: jest.fn(),
}));
// The forecast test runs the actual getEventContentSchedule, which reads BAQL and the timeline rows through these.
jest.mock("~/lib/baql", () => ({ runQuery: jest.fn() }));
jest.mock("~/lib/cache", () => ({
  cacheKey: (...parts: unknown[]) => parts.join("::"),
  cacheQuery: (params: Record<string, unknown>) => JSON.stringify(params),
  fetchLazySourceCached: (_env: unknown, _key: string, fn: () => Promise<unknown>) => fn(),
}));
jest.mock("~/models/timeline-content.server", () => ({ getEventScheduleRows: jest.fn() }));

const mockSchedule = jest.mocked(getEventContentSchedule);
const mockShopContent = jest.mocked(getEventShopContentForMetadata);
const env = {} as Env;

function metadata(overrides: Partial<EventShopMetadata> = {}): EventShopMetadata {
  return {
    uid: "event-timeline-1",
    name: "테스트 이벤트",
    contentType: "event",
    runType: "first",
    since: "2099-10-01T00:00:00.000Z",
    until: "2099-10-31T00:00:00.000Z",
    contentUid: "event-1",
    shopContentUid: "shop-1",
    recruitmentGroupUid: null,
    isSpoiler: false,
    shopAvailable: true,
    ...overrides,
  };
}

function shopContent(resourceCount = 1) {
  const shopResources = Array.from({ length: resourceCount }, (_, index) => ({
    paymentResource: { uid: `currency-${index}`, type: "item", name: `재화 ${index}`, imageUrl: null },
    purchaseTiers: [],
  }));
  return { shopResources } as never;
}

describe("event shop availability", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSchedule.mockResolvedValue(null);
  });

  it("distinguishes missing shop data from an ended shop", async () => {
    mockShopContent.mockResolvedValueOnce(null).mockResolvedValueOnce(shopContent());

    await expect(getEventShopAvailability(env, metadata())).resolves.toBe("no-data");
    await expect(getEventShopAvailability(env, metadata({ until: "2020-01-01T00:00:00.000Z" }))).resolves.toBe("ended");
  });

  it("returns at most four unique purchase currencies for a ready shop", async () => {
    mockShopContent.mockResolvedValue(shopContent(6));

    const result = await getEventShopPortalData(env, metadata());

    expect(result.status).toBe("ready");
    expect(result.currencies).toHaveLength(4);
    expect(new Set(result.currencies.map(({ uid }) => uid)).size).toBe(4);
  });

  it("reports lookup failures as unavailable instead of no-data", async () => {
    mockShopContent.mockRejectedValue(new Error("upstream unavailable"));

    await expect(getEventShopAvailability(env, metadata())).resolves.toBe("unavailable");
    await expect(getEventShopPortalData(env, metadata({ shopAvailable: false }))).resolves.toMatchObject({
      status: "no-data",
      currencies: [],
    });
  });

  it("shows the shop period of an event named only by a main story row from that row's forecast", async () => {
    const actual = jest.requireActual<typeof import("~/models/event-content")>("~/models/event-content");
    mockSchedule.mockImplementation(actual.getEventContentSchedule);
    mockShopContent.mockResolvedValue(shopContent());
    jest.mocked(runQuery).mockResolvedValue({ data: { eventContent: { schedules: [] } }, error: undefined } as never);
    jest.mocked(getEventScheduleRows).mockResolvedValue([
      {
        uid: "mainstory-s2-ex-3-1",
        contentType: "main_story",
        runType: "first",
        contentUid: "2-ex-3-1",
        shopContentUid: "863",
        startAt: "2099-02-02T02:00:00.000Z",
        endAt: "2099-02-09T02:00:00.000Z",
        endless: true,
      },
    ]);

    const result = await getEventShopPortalData(
      env,
      metadata({
        uid: "mainstory-s2-ex-3-1",
        contentType: "main_story",
        contentUid: "2-ex-3-1",
        shopContentUid: "863",
        since: "2099-02-02T02:00:00.000Z",
        until: null,
      }),
    );

    expect(result).toMatchObject({
      status: "ready",
      since: "2099-02-02T02:00:00.000Z",
      until: "2099-02-09T02:00:00.000Z",
    });
    expect(getEventScheduleRows).toHaveBeenCalledWith(env, ["863"], { ctx: undefined });
  });

  it("reports a failure to read the timeline rows as unavailable", async () => {
    const actual = jest.requireActual<typeof import("~/models/event-content")>("~/models/event-content");
    mockSchedule.mockImplementation(actual.getEventContentSchedule);
    mockShopContent.mockResolvedValue(shopContent());
    jest.mocked(runQuery).mockResolvedValue({ data: { eventContent: { schedules: [] } }, error: undefined } as never);
    jest.mocked(getEventScheduleRows).mockRejectedValue(new Error("database unavailable"));

    await expect(getEventShopAvailability(env, metadata())).resolves.toBe("unavailable");
  });
});
