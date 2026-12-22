import { describe, expect, it, jest } from "@jest/globals";
import { getEventContentGlSchedules, getEventContentsList, getEventShopContent } from "~/models/event-content";
import { getAllTimelineContentsMeta } from "~/models/timeline-content.server";
import { getEventList, warmActiveUpcomingEventContent } from "~/views/events";

jest.mock("~/lib/cache", () => ({
  cacheKey: (category: string, domain: string, version: number, query: string) =>
    `${category}::${domain}::v${version}::${query}`,
  fetchRouteCached: jest.fn((_env: unknown, _ctx: unknown, _key: string, loader: () => Promise<unknown>) => loader()),
}));

jest.mock("~/models/event-content", () => ({
  getEventContentGlSchedules: jest.fn(),
  getEventContentsList: jest.fn(),
  getEventShopContent: jest.fn(),
}));

jest.mock("~/models/timeline-content.server", () => ({
  getAllTimelineContentsMeta: jest.fn(),
}));
// The rows these tests pass already carry the dates the rule gives them.
jest.mock("~/models/timeline-dates.server", () => ({
  applyTimelineDateRule: jest.fn(async (_env: unknown, contents: unknown) => contents),
}));

const mockedGetEventContentGlSchedules = getEventContentGlSchedules as jest.MockedFunction<
  typeof getEventContentGlSchedules
>;
const mockedGetEventContentsList = getEventContentsList as jest.MockedFunction<typeof getEventContentsList>;
const mockedGetEventShopContent = getEventShopContent as jest.MockedFunction<typeof getEventShopContent>;
const mockedGetAllTimelineContentsMeta = getAllTimelineContentsMeta as jest.MockedFunction<
  typeof getAllTimelineContentsMeta
>;

type Deferred = {
  promise: Promise<void>;
  resolve: () => void;
};

function createDeferred(): Deferred {
  let resolve!: () => void;
  const promise = new Promise<void>((nextResolve) => {
    resolve = nextResolve;
  });
  return { promise, resolve };
}

function createEventContent(uid: string) {
  return {
    uid,
    name: uid,
    schedules: [
      {
        region: "gl",
        runType: "first",
        startAt: new Date("2026-01-01T00:00:00.000Z"),
        endAt: null,
      },
    ],
  } as unknown as Awaited<ReturnType<typeof getEventContentsList>>[number];
}

function createTimelineContent(
  uid: string,
  contentUid: string,
  overrides: Partial<Awaited<ReturnType<typeof getAllTimelineContentsMeta>>[number]> = {},
) {
  return {
    uid,
    name: contentUid,
    startAt: "2026-01-01T00:00:00.000Z",
    endAt: null,
    contentType: "event",
    runType: "first",
    contentUid,
    shopContentUid: null,
    endless: false,
    ...overrides,
  } as Awaited<ReturnType<typeof getAllTimelineContentsMeta>>[number];
}

describe("warmActiveUpcomingEventContent", () => {
  it("shares a concurrency limit of six across schedule and shop warm tasks", async () => {
    const env = {} as Env;
    const eventUids = ["event-1", "event-2", "event-3", "event-4"];
    const firstSixStarted = createDeferred();
    const allTasksStarted = createDeferred();
    const pendingTasks: Deferred[] = [];
    let startedTaskCount = 0;
    let activeTaskCount = 0;
    let maxActiveTaskCount = 0;

    mockedGetEventContentsList.mockResolvedValue(eventUids.map(createEventContent));
    mockedGetAllTimelineContentsMeta.mockResolvedValue(
      eventUids.map((uid, index) => createTimelineContent(`timeline-${index + 1}`, uid)),
    );

    const runWarmTask = async () => {
      startedTaskCount += 1;
      activeTaskCount += 1;
      maxActiveTaskCount = Math.max(maxActiveTaskCount, activeTaskCount);
      if (startedTaskCount === 6) {
        firstSixStarted.resolve();
      }
      if (startedTaskCount === 8) {
        allTasksStarted.resolve();
      }

      const pendingTask = createDeferred();
      pendingTasks.push(pendingTask);
      try {
        await pendingTask.promise;
      } finally {
        activeTaskCount -= 1;
      }
    };
    mockedGetEventContentGlSchedules.mockImplementation(async () => {
      await runWarmTask();
      return [];
    });
    mockedGetEventShopContent.mockImplementation(async () => {
      await runWarmTask();
      return null;
    });

    const warmPromise = warmActiveUpcomingEventContent(env);

    await firstSixStarted.promise;
    expect(activeTaskCount).toBe(6);
    expect(mockedGetEventContentGlSchedules).toHaveBeenCalledTimes(4);
    expect(mockedGetEventShopContent).toHaveBeenCalledTimes(2);

    for (const task of pendingTasks.splice(0, 2)) {
      task.resolve();
    }
    await allTasksStarted.promise;
    expect(activeTaskCount).toBe(6);

    for (const task of pendingTasks.splice(0)) {
      task.resolve();
    }
    await expect(warmPromise).resolves.toBeUndefined();
    expect(maxActiveTaskCount).toBe(6);
    expect(mockedGetEventContentGlSchedules).toHaveBeenCalledTimes(4);
    expect(mockedGetEventShopContent).toHaveBeenCalledTimes(4);
  });

  it("warms the schedule of a shop event named only by another row type's shop_content_uid", async () => {
    const env = {} as Env;
    mockedGetEventContentGlSchedules.mockReset().mockResolvedValue([]);
    mockedGetEventShopContent.mockReset().mockResolvedValue(null);
    mockedGetEventContentsList.mockResolvedValue([createEventContent("854")]);
    mockedGetAllTimelineContentsMeta.mockResolvedValue([
      createTimelineContent("steel-continent", "854"),
      createTimelineContent("steel-continent-malkuth", "854", {
        contentUid: null,
        shopContentUid: "854",
        startAt: "2026-02-01T00:00:00.000Z",
      }),
      createTimelineContent("mainstory-s2-ex-3-1", "2-ex-3-1", {
        contentType: "main_story",
        runType: "permanent",
        shopContentUid: "863",
      }),
      createTimelineContent("mainstory-ended", "1-1", {
        contentType: "main_story",
        endAt: "2000-01-01T00:00:00.000Z",
        shopContentUid: "800",
      }),
    ]);

    await warmActiveUpcomingEventContent(env, true);

    expect(mockedGetEventContentGlSchedules.mock.calls).toEqual([
      [env, "854", true],
      [env, "863", true],
    ]);
    expect(mockedGetEventShopContent.mock.calls.map(([, timelineUid]) => timelineUid)).toEqual([
      "steel-continent-malkuth",
    ]);
  });
});

describe("getEventList", () => {
  it("keeps a phase row without content_uid in the entry of its shop event", async () => {
    const env = {} as Env;
    mockedGetEventContentsList.mockResolvedValue([createEventContent("854")]);
    mockedGetAllTimelineContentsMeta.mockResolvedValue([
      createTimelineContent("steel-continent", "854", {
        imageUrl: "https://example.test/steel-continent.jpg",
        imageBlurhash: null,
      }),
      createTimelineContent("decagrammaton", "854", {
        contentUid: null,
        shopContentUid: "854",
        startAt: "2026-02-01T00:00:00.000Z",
        imageUrl: "https://example.test/decagrammaton.jpg",
        imageBlurhash: null,
      }),
    ]);

    const [event] = await getEventList(env, "2026-03-01T00:00:00.000Z" as Parameters<typeof getEventList>[1]);

    expect(event).toMatchObject({
      uid: "854",
      name: "854",
      latestTimelineUid: "decagrammaton",
      timelineImageUrl: "https://example.test/decagrammaton.jpg",
    });
  });
});
