import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getActiveSensei } from "~/auth/authenticator.server";
import { getPostgresWalkthroughTimelineLikeSummaries } from "~/db/postgres/walkthrough-timeline-likes";
import { listPostgresVisibleWalkthroughTimelines } from "~/db/postgres/walkthrough-timelines";
import { raidFormationVideoCursor } from "~/domain/raid-formation";
import { getUserParties } from "~/models/party.server";
import { getAllRaidSchedules } from "~/models/raid";
import { getRaidFormationVideos, getRaidVideoFormationRows } from "~/models/raid-video-formations.server";
import { getRecruitedStudentTiers } from "~/models/recruited-student";
import { getVisibleSenseisById } from "~/models/sensei";
import { getAllStudentsMap, getStudentForms } from "~/models/student";
import { loader } from "~/routes/timelines._index";

const mockGetActiveSensei = getActiveSensei as jest.MockedFunction<typeof getActiveSensei>;
const mockGetAllRaidSchedules = getAllRaidSchedules as jest.MockedFunction<typeof getAllRaidSchedules>;
const mockGetAllStudentsMap = getAllStudentsMap as jest.MockedFunction<typeof getAllStudentsMap>;
const mockListTimelines = listPostgresVisibleWalkthroughTimelines as jest.MockedFunction<
  typeof listPostgresVisibleWalkthroughTimelines
>;
const mockGetVisibleSenseis = getVisibleSenseisById as jest.MockedFunction<typeof getVisibleSenseisById>;
const mockGetLikeSummaries = getPostgresWalkthroughTimelineLikeSummaries as jest.MockedFunction<
  typeof getPostgresWalkthroughTimelineLikeSummaries
>;
const mockGetUserParties = getUserParties as jest.MockedFunction<typeof getUserParties>;
const mockGetFormationRows = getRaidVideoFormationRows as jest.MockedFunction<typeof getRaidVideoFormationRows>;
const mockGetFormationVideos = getRaidFormationVideos as jest.MockedFunction<typeof getRaidFormationVideos>;
const mockGetRecruitedTiers = getRecruitedStudentTiers as jest.MockedFunction<typeof getRecruitedStudentTiers>;
const mockGetStudentForms = getStudentForms as jest.MockedFunction<typeof getStudentForms>;

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/db/postgres/walkthrough-timeline-likes", () => ({
  getPostgresWalkthroughTimelineLikeSummaries: jest.fn(),
}));
jest.mock("~/db/postgres/walkthrough-timelines", () => ({ listPostgresVisibleWalkthroughTimelines: jest.fn() }));
jest.mock("~/models/party.server", () => ({ getUserParties: jest.fn() }));
jest.mock("~/models/raid", () => ({ getAllRaidSchedules: jest.fn() }));
// No raid row has a forecast season, so the Korean-server season list is BAQL's gl list.
jest.mock("~/models/timeline-content.server", () => ({ getAllRaidRows: jest.fn(async () => []) }));
jest.mock("~/models/raid-video-formations.server", () => ({
  getRaidVideoFormationRows: jest.fn(),
  getRaidFormationVideos: jest.fn(),
}));
jest.mock("~/models/recruited-student", () => ({ getRecruitedStudentTiers: jest.fn() }));
jest.mock("~/models/sensei", () => ({ getVisibleSenseisById: jest.fn() }));
jest.mock("~/models/student", () => ({ getAllStudentsMap: jest.fn(), getStudentForms: jest.fn() }));

const env = {} as Env;
const ctx = {} as ExecutionContext;

beforeEach(() => {
  jest.clearAllMocks();
  mockGetActiveSensei.mockResolvedValue(null);
  mockGetAllRaidSchedules.mockResolvedValue([
    {
      uid: "gl_total_assault_1",
      raidType: "total_assault",
      raidBoss: { uid: "boss-1", name: "보스" },
      jpSchedule: null,
    },
  ] as never);
  mockGetAllStudentsMap.mockResolvedValue({} as never);
  mockListTimelines.mockResolvedValue([]);
  mockGetVisibleSenseis.mockResolvedValue([] as never);
  mockGetLikeSummaries.mockResolvedValue({});
  mockGetRecruitedTiers.mockResolvedValue({});
  mockGetStudentForms.mockResolvedValue({});
  mockGetUserParties.mockResolvedValue([]);
  mockGetFormationRows.mockResolvedValue([]);
  mockGetFormationVideos.mockResolvedValue(new Map());
});

function loaderArgs(url: string) {
  return {
    request: new Request(url),
    context: { cloudflare: { env, ctx } },
  } as never;
}

describe("walkthrough timeline boss filter", () => {
  it("lists only named bosses, a Japanese-only name included, and still filters by an unnamed boss's uid", async () => {
    mockGetAllRaidSchedules.mockResolvedValue([
      {
        uid: "gl_total_assault_1",
        raidType: "total_assault",
        raidBoss: { uid: "boss-1", name: "보스" },
        jpSchedule: null,
      },
      // BAQL's Japanese name stands in for a missing Korean one in the raid model.
      {
        uid: "gl_total_assault_2",
        raidType: "total_assault",
        raidBoss: { uid: "boss-2", name: "ボス" },
        jpSchedule: null,
      },
      {
        uid: "gl_total_assault_3",
        raidType: "total_assault",
        raidBoss: { uid: "boss-3", name: null },
        jpSchedule: null,
      },
    ] as never);

    const result = (await loader(loaderArgs("https://mollulog.test/timelines?bossUid=boss-3"))) as {
      bosses: { uid: string; name: string }[];
    };

    expect(result.bosses.map((boss) => boss.uid).sort()).toEqual(["boss-1", "boss-2"]);
    expect(mockListTimelines).toHaveBeenCalledWith(env, expect.objectContaining({ bossUid: "boss-3" }), { ctx });
  });

  it("gives each boss the terrains its seasons were held on, in the filter's order", async () => {
    mockGetAllRaidSchedules.mockResolvedValue([
      {
        uid: "gl_total_assault_1",
        raidType: "total_assault",
        terrain: "outdoor",
        raidBoss: { uid: "boss-1", name: "보스" },
        jpSchedule: null,
      },
      {
        uid: "gl_total_assault_2",
        raidType: "total_assault",
        terrain: "indoor",
        raidBoss: { uid: "boss-1", name: "보스" },
        jpSchedule: null,
      },
      {
        uid: "gl_elimination_1",
        raidType: "elimination",
        terrain: "outdoor",
        raidBoss: { uid: "boss-1", name: "보스" },
        jpSchedule: null,
      },
      {
        uid: "gl_total_assault_3",
        raidType: "total_assault",
        terrain: null,
        raidBoss: { uid: "boss-2", name: "보스2" },
        jpSchedule: null,
      },
    ] as never);

    const result = (await loader(loaderArgs("https://mollulog.test/timelines"))) as {
      bosses: { uid: string; terrains: string[] }[];
    };

    expect(Object.fromEntries(result.bosses.map((boss) => [boss.uid, boss.terrains]))).toEqual({
      "boss-1": ["indoor", "outdoor"],
      "boss-2": [],
    });
  });
});

describe("walkthrough timeline catalog auto filter", () => {
  it("applies auto=1 on the server alongside the existing filters for anonymous readers", async () => {
    const result = await loader(
      loaderArgs(
        "https://mollulog.test/timelines?auto=1&bossUid=boss-1&terrain=indoor&defenseType=heavy&difficulty=torment",
      ),
    );

    expect(mockListTimelines).toHaveBeenCalledWith(
      env,
      expect.objectContaining({
        isAuto: true,
        bossUid: "boss-1",
        terrain: "indoor",
        defenseType: "heavy",
        maxDifficulty: "torment",
      }),
      { ctx },
    );
    expect(result).toMatchObject({ signedIn: false, filters: { autoOnly: true } });
  });

  it("does not treat other URL values as an auto declaration", async () => {
    const result = await loader(loaderArgs("https://mollulog.test/timelines?auto=true"));

    expect(result).toMatchObject({ filters: { autoOnly: false } });
    expect(mockListTimelines).toHaveBeenCalledWith(env, expect.not.objectContaining({ isAuto: true }), { ctx });
  });
});

describe("walkthrough timeline catalog my walkthroughs filter", () => {
  const sensei = { id: 7, username: "sensei" } as never;

  it("limits the list to the signed-in author and offers the earlier parties page when parties exist", async () => {
    mockGetActiveSensei.mockResolvedValue(sensei);
    mockGetUserParties.mockResolvedValue([{ uid: "party-1" }] as never);

    const result = await loader(loaderArgs("https://mollulog.test/timelines?mine=1"));

    expect(mockListTimelines).toHaveBeenCalledWith(env, expect.objectContaining({ authorUserId: 7, viewerUserId: 7 }), {
      ctx,
    });
    expect(mockGetUserParties).toHaveBeenCalledWith(env, "sensei", { includePrivate: true });
    expect(result).toMatchObject({
      filters: { mineOnly: true },
      earlierPartiesPath: "/timelines/parties/@sensei",
    });
  });

  it("omits the earlier parties page when the author has none", async () => {
    mockGetActiveSensei.mockResolvedValue(sensei);

    const result = await loader(loaderArgs("https://mollulog.test/timelines?mine=1"));

    expect(result).toMatchObject({ earlierPartiesPath: null });
  });

  it("ignores mine=1 for signed-out readers", async () => {
    const result = await loader(loaderArgs("https://mollulog.test/timelines?mine=1"));

    expect(mockListTimelines).toHaveBeenCalledWith(env, expect.objectContaining({ authorUserId: null }), { ctx });
    expect(mockGetUserParties).not.toHaveBeenCalled();
    expect(result).toMatchObject({ filters: { mineOnly: false }, earlierPartiesPath: null });
  });
});

describe("formation cards", () => {
  const video = (youtubeId: string) => ({
    youtubeId,
    title: youtubeId,
    channelTitle: "channel",
    thumbnailUrl: "",
    publishedAt: "2026-12-01T00:00:00.000Z",
    raidType: "total_assault",
    score: 1,
    approximateScore: null,
    rank: null,
    parties: [["s1"]],
    partyTiers: null,
  });

  beforeEach(() => {
    mockGetFormationRows.mockResolvedValue([
      {
        boss: "boss-1",
        terrain: "indoor",
        defenseType: "heavy",
        key: "s1",
        latestAt: "2026-12-01T00:00:00.000Z",
        bestScore: 10,
        scoreRange: { min: { value: 10, approximate: false }, max: { value: 10, approximate: false } },
        videoCount: 1,
      },
      {
        boss: "boss-1",
        terrain: "outdoor",
        defenseType: "light",
        key: "s2",
        latestAt: "2026-12-05T00:00:00.000Z",
        bestScore: 5,
        scoreRange: { min: { value: 5, approximate: false }, max: { value: 5, approximate: false } },
        videoCount: 2,
      },
    ]);
    mockGetFormationVideos.mockResolvedValue(
      new Map([["boss-1:indoor:heavy:s1", { videos: [video("v1")], next: null }]]),
    );
  });

  it("lists formations that only have videos, most recent first, with no example card", async () => {
    const result = (await loader(loaderArgs("https://mollulog.test/timelines"))) as {
      cards: { id: string; videos: { youtubeId: string }[] }[];
      total: number;
    };

    expect(result.cards.map((card) => card.id)).toEqual(["boss-1:outdoor:light:s2", "boss-1:indoor:heavy:s1"]);
    expect(result.cards[1].videos.map((v) => v.youtubeId)).toEqual(["v1"]);
    expect(result).not.toHaveProperty("demoCard");
    expect(result.total).toBe(2);
  });

  it("hands a card the position its next videos start after, and none when it shows them all", async () => {
    mockGetFormationVideos.mockResolvedValue(
      new Map([
        ["boss-1:indoor:heavy:s1", { videos: [video("v1")], next: null }],
        [
          "boss-1:outdoor:light:s2",
          {
            videos: [video("v2")],
            next: { score: 1, publishedAt: "2026-12-01T00:00:00.000Z", youtubeId: "v2" },
          },
        ],
      ]),
    );

    const result = (await loader(loaderArgs("https://mollulog.test/timelines"))) as {
      cards: { id: string; nextCursor: string | null }[];
    };

    expect(mockGetFormationVideos).toHaveBeenCalledWith(
      env,
      expect.anything(),
      expect.objectContaining({ after: null, limit: 1 }),
      { ctx },
    );
    expect(Object.fromEntries(result.cards.map((card) => [card.id, card.nextCursor]))).toEqual({
      "boss-1:outdoor:light:s2": raidFormationVideoCursor({
        score: 1,
        publishedAt: "2026-12-01T00:00:00.000Z",
        youtubeId: "v2",
      }),
      "boss-1:indoor:heavy:s1": null,
    });
  });

  it("puts a guide under an older boss uid and the boss's videos in one card", async () => {
    mockGetAllRaidSchedules.mockResolvedValue([
      {
        uid: "gl_total_assault_1",
        raidType: "total_assault",
        raidBoss: { uid: "nightmare", name: "악몽 열차" },
        jpSchedule: null,
      },
    ] as never);
    mockListTimelines.mockResolvedValue([
      {
        uid: "guide-1",
        userId: 3,
        title: "guide",
        bossUid: "nightmare_train",
        terrain: "outdoor",
        defenseType: "heavy",
        updatedAt: "2026-11-01T00:00:00.000Z",
        isAuto: false,
        visibility: "public",
        document: { parties: [{ order: 0, units: [{ slot: 0, studentUid: "s1" }] }] },
      },
    ] as never);
    mockGetVisibleSenseis.mockResolvedValue([{ id: 3, username: "author" }] as never);
    // The video rows carry the boss as formations group it, whatever uid the video was stored under.
    mockGetFormationRows.mockResolvedValue([
      {
        boss: "nightmare",
        terrain: "outdoor",
        defenseType: "heavy",
        key: "s1",
        latestAt: "2026-12-01T00:00:00.000Z",
        bestScore: 10,
        scoreRange: { min: { value: 10, approximate: false }, max: { value: 10, approximate: false } },
        videoCount: 1,
      },
    ]);
    mockGetFormationVideos.mockResolvedValue(
      new Map([["nightmare:outdoor:heavy:s1", { videos: [video("v1")], next: null }]]),
    );

    const result = (await loader(loaderArgs("https://mollulog.test/timelines?bossUid=nightmare_train"))) as {
      filters: { bossUid: string | null };
      cards: { id: string; bossName: string | null; guides: { uid: string }[]; videos: { youtubeId: string }[] }[];
    };

    expect(result.filters.bossUid).toBe("nightmare");
    expect(result.cards).toHaveLength(1);
    expect(result.cards[0]).toMatchObject({
      id: "nightmare:outdoor:heavy:s1",
      bossName: "악몽 열차",
      guides: [{ uid: "guide-1" }],
      videos: [{ youtubeId: "v1" }],
    });
  });

  it("gives a formation a card for each terrain it was used on, and one for its videos of unknown terrain", async () => {
    mockListTimelines.mockResolvedValue([
      {
        uid: "guide-indoor",
        userId: 3,
        title: "guide",
        bossUid: "boss-1",
        terrain: "indoor",
        defenseType: "heavy",
        updatedAt: "2026-11-01T00:00:00.000Z",
        isAuto: false,
        visibility: "public",
        document: { parties: [{ order: 0, units: [{ slot: 0, studentUid: "s1" }] }] },
      },
    ] as never);
    mockGetVisibleSenseis.mockResolvedValue([{ id: 3, username: "author" }] as never);
    const row = (terrain: string | null, latestAt: string) => ({
      boss: "boss-1",
      terrain,
      defenseType: "heavy",
      key: "s1",
      latestAt,
      bestScore: 10,
      scoreRange: { min: { value: 10, approximate: false }, max: { value: 10, approximate: false } },
      videoCount: 1,
    });
    mockGetFormationRows.mockResolvedValue([
      row("indoor", "2026-12-01T00:00:00.000Z"),
      row("outdoor", "2026-12-02T00:00:00.000Z"),
      row(null, "2026-12-03T00:00:00.000Z"),
    ]);
    mockGetFormationVideos.mockResolvedValue(
      new Map([
        ["boss-1:indoor:heavy:s1", { videos: [video("indoor-video")], next: null }],
        ["boss-1:outdoor:heavy:s1", { videos: [video("outdoor-video")], next: null }],
        ["boss-1::heavy:s1", { videos: [video("unknown-video")], next: null }],
      ]),
    );

    const result = (await loader(loaderArgs("https://mollulog.test/timelines"))) as {
      cards: { id: string; terrain: string | null; guides: { uid: string }[]; videos: { youtubeId: string }[] }[];
    };

    expect(result.cards.map(({ id, terrain, guides, videos }) => ({ id, terrain, guides, videos }))).toEqual([
      {
        id: "boss-1::heavy:s1",
        terrain: null,
        guides: [],
        videos: [expect.objectContaining({ youtubeId: "unknown-video" })],
      },
      {
        id: "boss-1:outdoor:heavy:s1",
        terrain: "outdoor",
        guides: [],
        videos: [expect.objectContaining({ youtubeId: "outdoor-video" })],
      },
      {
        id: "boss-1:indoor:heavy:s1",
        terrain: "indoor",
        guides: [expect.objectContaining({ uid: "guide-indoor" })],
        videos: [expect.objectContaining({ youtubeId: "indoor-video" })],
      },
    ]);
    // Each card's first videos are asked for by its own terrain.
    expect(mockGetFormationVideos).toHaveBeenCalledWith(
      env,
      expect.anything(),
      expect.objectContaining({
        formations: [
          expect.objectContaining({ terrain: null }),
          expect.objectContaining({ terrain: "outdoor" }),
          expect.objectContaining({ terrain: "indoor" }),
        ],
      }),
      { ctx },
    );
  });

  it("orders by the best stored score when asked", async () => {
    const result = (await loader(loaderArgs("https://mollulog.test/timelines?sort=score"))) as {
      cards: { id: string }[];
      sort: string;
    };

    expect(result.sort).toBe("score");
    expect(result.cards.map((card) => card.id)).toEqual(["boss-1:indoor:heavy:s1", "boss-1:outdoor:light:s2"]);
  });

  it("falls back to the most recent order for an unknown sort", async () => {
    const result = (await loader(loaderArgs("https://mollulog.test/timelines?sort=count"))) as { sort: string };

    expect(result.sort).toBe("recent");
  });

  it("lists only the guides' formations for 내 공략", async () => {
    mockGetActiveSensei.mockResolvedValue({ id: 7, username: "sensei" } as never);

    const result = (await loader(loaderArgs("https://mollulog.test/timelines?mine=1"))) as {
      cards: unknown[];
      total: number;
    };

    expect(result.cards).toEqual([]);
    expect(result.total).toBe(0);
  });
});

describe("formations the Sensei can field", () => {
  const sensei = { id: 7, username: "sensei" } as never;
  const row = (defenseType: string, key: string) => ({
    boss: "boss-1",
    terrain: "indoor",
    defenseType,
    key,
    latestAt: "2026-12-01T00:00:00.000Z",
    bestScore: 1,
    scoreRange: { min: { value: 1, approximate: false }, max: { value: 1, approximate: false } },
    videoCount: 1,
  });

  beforeEach(() => {
    mockGetFormationRows.mockResolvedValue([
      row("heavy", "a,b|c"),
      row("light", "a,x"),
      row("special", "a,x|y"),
      row("elastic", "a,b|form"),
    ]);
    mockGetRecruitedTiers.mockResolvedValue({ a: 5, b: 5, c: 3, primary: 5 });
    mockGetStudentForms.mockResolvedValue({ form: { primaryUid: "primary" } } as never);
  });

  it("keeps formations with at most one student not recruited, counting another form as its representative", async () => {
    mockGetActiveSensei.mockResolvedValue(sensei);

    const result = (await loader(loaderArgs("https://mollulog.test/timelines?recruited=1"))) as {
      cards: { id: string }[];
      total: number;
      filters: { recruitedOnly: boolean };
    };

    expect(result.cards.map((card) => card.id).sort()).toEqual([
      "boss-1:indoor:elastic:a,b|form",
      "boss-1:indoor:heavy:a,b|c",
      "boss-1:indoor:light:a,x",
    ]);
    expect(result.total).toBe(3);
    expect(result.filters.recruitedOnly).toBe(true);
    // The shared formation rows are read without the Sensei.
    expect(mockGetFormationRows).toHaveBeenCalledWith(env, expect.not.objectContaining({ recruitedOnly: true }), {
      ctx,
    });
  });

  it("filters before the page is cut, so a formation past the first page of dropped ones opens the list", async () => {
    mockGetActiveSensei.mockResolvedValue(sensei);
    // A full page of newer formations with two students not recruited, then an older one the Sensei can field.
    const dropped = Array.from({ length: 20 }, (_, index) => ({
      ...row("heavy", `x${index},y${index}`),
      latestAt: new Date(Date.UTC(2026, 11, 10, 0, index)).toISOString(),
    }));
    mockGetFormationRows.mockResolvedValue([...dropped, row("light", "a,x")]);

    const result = (await loader(loaderArgs("https://mollulog.test/timelines?recruited=1"))) as {
      cards: { id: string }[];
      total: number;
      pageCount: number;
    };

    expect(result.cards.map((card) => card.id)).toEqual(["boss-1:indoor:light:a,x"]);
    expect(result.total).toBe(1);
    expect(result.pageCount).toBe(1);
  });

  it("ignores recruited=1 for signed-out readers", async () => {
    const result = (await loader(loaderArgs("https://mollulog.test/timelines?recruited=1"))) as {
      total: number;
      filters: { recruitedOnly: boolean };
    };

    expect(result.total).toBe(4);
    expect(result.filters.recruitedOnly).toBe(false);
    expect(mockGetRecruitedTiers).not.toHaveBeenCalled();
  });
});

describe("tier badges", () => {
  const sensei = { id: 7, username: "sensei" } as never;
  const unit = (slot: number, studentUid: string | null, tier?: number) => ({
    slot,
    studentUid,
    ...(tier === undefined ? {} : { snapshot: { tier } }),
  });
  const guide = (uid: string, units: ReturnType<typeof unit>[]) => ({
    uid,
    userId: 3,
    title: uid,
    bossUid: "boss-1",
    terrain: "indoor",
    defenseType: "heavy",
    updatedAt: "2026-11-01T00:00:00.000Z",
    isAuto: false,
    visibility: "public",
    document: { parties: [{ order: 0, units }] },
  });
  const video = (youtubeId: string, partyTiers: (number | null)[][] | null) => ({
    youtubeId,
    title: youtubeId,
    channelTitle: "channel",
    thumbnailUrl: "",
    publishedAt: "2026-12-01T00:00:00.000Z",
    raidType: "total_assault",
    score: 1,
    approximateScore: null,
    rank: null,
    parties: [["a", "b"]],
    partyTiers,
  });

  beforeEach(() => {
    mockListTimelines.mockResolvedValue([
      // b is short (7 < 8); the empty slot is not a student.
      guide("fits", [unit(0, "a", 5), unit(1, "b", 8), unit(2, null)]),
      // Both short.
      guide("short", [unit(0, "a", 6), unit(1, "b", 8)]),
      // A unit without a saved tier.
      guide("untiered", [unit(0, "a", 5), unit(1, "b")]),
    ] as never);
    mockGetVisibleSenseis.mockResolvedValue([{ id: 3, username: "author" }] as never);
    mockGetFormationRows.mockResolvedValue([
      {
        boss: "boss-1",
        terrain: "indoor",
        defenseType: "heavy",
        key: "a,b",
        latestAt: "2026-12-01T00:00:00.000Z",
        bestScore: 1,
        scoreRange: { min: { value: 1, approximate: false }, max: { value: 1, approximate: false } },
        videoCount: 3,
      },
    ]);
    mockGetFormationVideos.mockResolvedValue(
      new Map([
        [
          "boss-1:indoor:heavy:a,b",
          {
            videos: [video("fits", [[5, 8]]), video("short", [[6, 8]]), video("untiered", null)],
            next: null,
          },
        ],
      ]),
    );
    mockGetRecruitedTiers.mockResolvedValue({ a: 5, b: 7 });
  });

  type BadgeResult = {
    cards: {
      guides: { uid: string; clearableWithTiers: boolean }[];
      videos: { youtubeId: string; clearableWithTiers: boolean }[];
    }[];
  };
  const badges = (result: BadgeResult) => ({
    guides: Object.fromEntries(result.cards[0].guides.map((g) => [g.uid, g.clearableWithTiers])),
    videos: Object.fromEntries(result.cards[0].videos.map((v) => [v.youtubeId, v.clearableWithTiers])),
  });

  it("marks the guides and videos the Sensei can clear with their tiers and one helper", async () => {
    mockGetActiveSensei.mockResolvedValue(sensei);

    const result = (await loader(loaderArgs("https://mollulog.test/timelines"))) as BadgeResult;

    expect(badges(result)).toEqual({
      guides: { fits: true, short: false, untiered: false },
      videos: { fits: true, short: false, untiered: false },
    });
  });

  it("marks nothing for signed-out readers", async () => {
    const result = (await loader(loaderArgs("https://mollulog.test/timelines"))) as BadgeResult;

    expect(badges(result)).toEqual({
      guides: { fits: false, short: false, untiered: false },
      videos: { fits: false, short: false, untiered: false },
    });
    expect(mockGetRecruitedTiers).not.toHaveBeenCalled();
  });
});
