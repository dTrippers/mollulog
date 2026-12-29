import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getPostgresRecruitmentGroupRows } from "~/db/postgres/timeline-content-recruitment-groups";
import { fetchRouteCached } from "~/lib/cache";
import { getEventMinigameType } from "~/models/event-content";
import {
  getAllHistoricalRecruitmentGroups,
  getAllHistoricalRecruitmentGroupsOrThrow,
  getRecruitmentPoolStudents,
} from "~/models/recruitment";
import { getAllTimelineContentRows } from "~/models/timeline-content.server";
import { readTimelineDateLists } from "~/models/timeline-dates.server";
import { getFutureContents } from "~/views/futures";
import { getUpcomingRaidContents } from "~/views/raid-content";
import { recruitmentRowsFor } from "../../helpers/recruitment-pages";

jest.mock("~/lib/cache", () => ({
  ...jest.requireActual<typeof import("~/lib/cache")>("~/lib/cache"),
  cacheKey: jest.fn(
    (category: string, domain: string, version: number, query: string) =>
      `${category}::${domain}::v${version}::${query}`,
  ),
  fetchRouteCached: jest.fn(),
  fetchLazySourceCached: jest.fn((_env: unknown, _key: string, fn: () => Promise<unknown>) => fn()),
}));

// No run of the contents hands a student out.
jest.mock("~/lib/baql", () => ({ runQuery: jest.fn(async () => ({ data: { contentRunStudents: [] } })) }));

jest.mock("~/db/postgres/timeline-content-recruitment-groups", () => ({ getPostgresRecruitmentGroupRows: jest.fn() }));

jest.mock("~/models/recruitment", () => ({
  getAllHistoricalRecruitmentGroups: jest.fn(),
  getAllHistoricalRecruitmentGroupsOrThrow: jest.fn(),
  getRecruitmentPoolStudents: jest.fn(),
}));

jest.mock("~/models/event-content", () => ({
  getEventMinigameType: jest.fn(),
}));

jest.mock("~/models/timeline-content.server", () => ({
  getAllTimelineContentRows: jest.fn(),
}));

jest.mock("~/models/timeline-dates.server", () => ({
  readTimelineDateLists: jest.fn(),
  reportUnresolvedTimelineRows: jest.fn(),
}));

jest.mock("~/views/raid-content", () => ({
  getUpcomingRaidContents: jest.fn(),
}));

const env = {} as Env;
const mockedFetchRouteCached = fetchRouteCached as jest.MockedFunction<typeof fetchRouteCached>;
const mockedGetEventMinigameType = getEventMinigameType as jest.MockedFunction<typeof getEventMinigameType>;
const mockedGetRecruitmentGroups = jest.mocked(getAllHistoricalRecruitmentGroupsOrThrow);
const mockedGetTimelineContents = jest.mocked(getAllTimelineContentRows);
const mockedGetUpcomingRaidContents = getUpcomingRaidContents as jest.MockedFunction<typeof getUpcomingRaidContents>;

const recruitmentPeriod = {
  startAt: "2030-01-11T00:00:00.000Z",
  endAt: "2030-01-21T00:00:00.000Z",
};

const timelineContent = {
  uid: "future-event",
  name: "미래 이벤트",
  nameI18n: {},
  startAt: "2030-01-10T00:00:00.000Z",
  endAt: "2030-01-20T00:00:00.000Z",
  endless: false,
  imageUrl: null,
  videos: [],
  contentType: "event",
  runType: "first" as const,
  occurrence: null,
  contentUid: "event-1",
  shopContentUid: null,
  recruitmentGroupUid: "group-a",
  recruitmentGroupStudentUids: null,
  confirmed: true,
  isSpoiler: false,
  tags: [],
  earnablePyroxene: null,
  featuredUntil: "2030-01-18T00:00:00.000Z",
};

const recruitmentGroup = {
  uid: "group-a",
  startAt: "2030-01-11T00:00:00.000Z",
  endAt: "2030-01-21T00:00:00.000Z",
  recruitments: [],
};

beforeEach(() => {
  // Before the contents below, which the list leaves out once they have ended.
  jest.useFakeTimers({ now: new Date("2030-01-01T00:00:00.000Z"), doNotFake: ["setImmediate"] });
  jest.clearAllMocks();
  mockedGetTimelineContents.mockResolvedValue([timelineContent] as never);
  mockedGetUpcomingRaidContents.mockResolvedValue([] as never);
  mockedGetEventMinigameType.mockResolvedValue(null);
  mockedGetRecruitmentGroups.mockResolvedValue([recruitmentGroup] as never);
  jest.mocked(getAllHistoricalRecruitmentGroups).mockResolvedValue([recruitmentGroup] as never);
  jest.mocked(getRecruitmentPoolStudents).mockResolvedValue([]);
  // Each content's row names group-a by its confirmed link row.
  jest.mocked(getPostgresRecruitmentGroupRows).mockImplementation(async () => {
    const contents = await mockedGetTimelineContents.getMockImplementation()?.(env);
    return recruitmentRowsFor(
      ((contents ?? [timelineContent]) as { uid: string }[]).map((content) => [content.uid, "group-a"] as const),
    )();
  });
  // BAQL has none of the contents' Korean-server records, so each keeps its own dates as a forecast.
  jest.mocked(readTimelineDateLists).mockResolvedValue({
    events: [
      { uid: "event-1", schedules: [] },
      { uid: "card-source", schedules: [] },
    ],
    raids: { resolve: () => ({ kind: "unlinked" }) },
  } as never);
  mockedFetchRouteCached.mockImplementation(async (_env, _ctx, _key, fn) => fn());
});

afterEach(() => {
  jest.useRealTimers();
});

describe("getFutureContents recruitment periods", () => {
  it("caches normalized recruitment periods and uses the versioned futures key", async () => {
    const result = await getFutureContents(env);

    expect(result).toHaveLength(1);
    expect(result[0].recruitmentPeriod).toEqual(recruitmentPeriod);
    expect(mockedFetchRouteCached).toHaveBeenCalledWith(
      env,
      undefined,
      "route::futures::v13::all",
      expect.any(Function),
      false,
    );
    expect(mockedGetRecruitmentGroups).toHaveBeenCalledWith(env, false);

    const routeProducer = mockedFetchRouteCached.mock.calls[0][3];
    const cachedShape = (await routeProducer()) as Array<{
      recruitmentPeriod: typeof recruitmentPeriod;
      recruitmentPeriodNotice?: unknown;
    }>;
    expect(cachedShape).toEqual([expect.objectContaining({ recruitmentPeriod })]);
    expect(cachedShape[0]).not.toHaveProperty("recruitmentPeriodNotice");
  });

  it("marks the contents the recruitment simulator accepts, from one read of BAQL's groups", async () => {
    const result = await getFutureContents(env);

    expect(result.map((content) => [content.uid, content.simulatorAvailable])).toEqual([["future-event", true]]);
    expect(getAllHistoricalRecruitmentGroups).toHaveBeenCalledTimes(1);
  });

  it("does not mark a content whose pickup names a student only by name", async () => {
    jest.mocked(getAllHistoricalRecruitmentGroups).mockResolvedValue([
      {
        ...recruitmentGroup,
        recruitments: [{ recruitmentType: "limited", pickup: true, rerun: false, studentName: "A", student: null }],
      },
    ] as never);

    const result = await getFutureContents(env);

    expect(result.map((content) => content.simulatorAvailable)).toEqual([false]);
  });

  it("fails the build when the availability read fails, as the other recruitment reads do", async () => {
    const error = new Error("BAQL groups unavailable");
    jest.mocked(getAllHistoricalRecruitmentGroups).mockRejectedValue(error);

    await expect(getFutureContents(env)).rejects.toBe(error);
  });

  it("propagates strict recruitment lookup failures instead of returning an empty result", async () => {
    const error = new Error("BAQL unavailable");
    mockedGetRecruitmentGroups.mockRejectedValue(error);

    await expect(getFutureContents(env)).rejects.toBe(error);
  });

  it("fails on a content that names a group BAQL's list lacks", async () => {
    mockedGetRecruitmentGroups.mockResolvedValue([]);

    await expect(getFutureContents(env)).rejects.toThrow("recruitment groups not found: group-a");
  });
});

describe("getFutureContents featured timestamp normalization", () => {
  it("normalizes featuredUntil from cached date values", async () => {
    mockedFetchRouteCached.mockResolvedValue([
      {
        ...timelineContent,
        featuredUntil: new Date("2030-01-18T00:00:00.000Z"),
        minigameType: null,
        recruitments: [],
        recruitmentPeriod: null,
      },
    ] as never);

    const [content] = await getFutureContents(env);

    expect(content?.featuredUntil).toBe("2030-01-18T00:00:00.000Z");
  });
});

describe("getFutureContents minigame labels", () => {
  it("caches menu types using each content's shop UID and run type", async () => {
    const treasureEvent = {
      ...timelineContent,
      uid: "treasure",
      shopContentUid: "treasure-source",
      runType: "rerun" as const,
      // The timeline is in start order.
      startAt: "2030-01-09T00:00:00.000Z",
    };
    const cardEvent = { ...timelineContent, uid: "cards", contentUid: "card-source" };
    mockedGetTimelineContents.mockResolvedValue([treasureEvent, cardEvent] as never);
    mockedGetEventMinigameType.mockImplementation(async (_env, metadata) =>
      metadata.shopContentUid === "treasure-source" ? "treasure_hunt" : "card_flip",
    );

    const result = await getFutureContents(env, true);

    expect(result.map(({ uid, minigameType }) => ({ uid, minigameType }))).toEqual([
      { uid: "treasure", minigameType: "treasure_hunt" },
      { uid: "cards", minigameType: "card_flip" },
    ]);
    // Each content with its dates by the rule: BAQL has no Korean-server record, so they are a forecast.
    expect(mockedGetEventMinigameType).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ ...treasureEvent, confirmed: false }),
      true,
    );
    expect(mockedGetEventMinigameType).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ ...cardEvent, confirmed: false }),
      true,
    );
  });

  it("serves cached minigame types without looking up individual events", async () => {
    mockedFetchRouteCached.mockResolvedValue([
      { ...timelineContent, minigameType: "card_flip", recruitments: [], recruitmentPeriod: null },
    ]);

    const result = await getFutureContents(env);

    expect(result[0].minigameType).toBe("card_flip");
    expect(mockedGetEventMinigameType).not.toHaveBeenCalled();
    expect(mockedGetTimelineContents).not.toHaveBeenCalled();
  });

  it("does not look up minigames for live broadcasts, raids, or Korean dubbing", async () => {
    mockedGetTimelineContents.mockResolvedValue([
      { ...timelineContent, uid: "broadcast", contentType: "live" },
      { ...timelineContent, uid: "raid", contentType: "raid" },
      { ...timelineContent, uid: "dubbing", contentType: "ko_voice", contentUid: "stray-content-uid" },
    ] as never);

    const result = await getFutureContents(env);

    expect(result.map((content) => content.minigameType)).toEqual([null, null, null]);
    expect(mockedGetEventMinigameType).not.toHaveBeenCalled();
  });

  it("limits concurrent minigame lookups when rebuilding the list", async () => {
    mockedGetTimelineContents.mockResolvedValue(
      Array.from({ length: 9 }, (_, index) => ({ ...timelineContent, uid: `event-${index}` })) as never,
    );
    let active = 0;
    let peak = 0;
    mockedGetEventMinigameType.mockImplementation(async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise<void>((resolve) => setImmediate(resolve));
      active -= 1;
      return null;
    });

    const result = await getFutureContents(env);

    expect(result).toHaveLength(9);
    expect(peak).toBe(4);
  });

  it("propagates a lookup failure so the route cache can retain its prior result", async () => {
    const error = new Error("BAQL minigame lookup failed");
    mockedGetEventMinigameType.mockRejectedValue(error);

    await expect(getFutureContents(env)).rejects.toBe(error);
  });
});

describe("getFutureContents 픽업 외 모집 가능 students", () => {
  const featured = {
    recruitmentType: "fes",
    pickup: true,
    rerun: false,
    since: "2030-01-11T00:00:00.000Z",
    until: "2030-01-21T00:00:00.000Z",
    studentName: "이부키(수영복)",
    student: { uid: "20060", name: "이부키(수영복)", attackType: "explosive", defenseType: "special", role: "special" },
  };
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

  it("shows the content row's list, as a 페스 rerun", async () => {
    mockedGetRecruitmentGroups.mockResolvedValue([
      { ...recruitmentGroup, recruitmentType: "fes", recruitments: [featured] },
    ] as never);
    jest.mocked(getRecruitmentPoolStudents).mockResolvedValue([kei] as never);
    jest
      .mocked(getPostgresRecruitmentGroupRows)
      .mockImplementation(recruitmentRowsFor([["future-event", "group-a"]], { "future-event:group-a": ["10135"] }));

    const [content] = await getFutureContents(env);

    expect(
      content.recruitments.map(({ student, pickup, rerun, recruitmentType }) => [
        student?.uid,
        pickup,
        rerun,
        recruitmentType,
      ]),
    ).toEqual([
      ["20060", true, false, "fes"],
      ["10135", false, true, "fes"],
    ]);
  });

  it("shows no 픽업 외 모집 가능 student for a content row without a list", async () => {
    mockedGetRecruitmentGroups.mockResolvedValue([
      { ...recruitmentGroup, recruitmentType: "fes", recruitments: [featured] },
    ] as never);

    const [content] = await getFutureContents(env);

    expect(content.recruitments.map(({ student }) => student?.uid)).toEqual(["20060"]);
  });
});
