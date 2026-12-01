import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getPostgresRecruitmentStatsRows } from "~/db/postgres/community";
import {
  getPostgresConfirmedRecruitmentGroupRows,
  getPostgresRecruitmentGroupRows,
} from "~/db/postgres/timeline-content-recruitment-groups";
import type { CommunityFeedPost } from "~/models/community";
import { getRecruitmentGroupsByUids, getRecruitmentPoolStudents } from "~/models/recruitment";
import { readPageRecruitments, readRecruitmentGroupPageIndex } from "~/models/recruitment-pages.server";
import { getAllStudentsMap } from "~/models/student";
import { getGradingTagsByGradingUids } from "~/models/student-grading-tag.server";
import { getTimelineContentsByUids } from "~/models/timeline-content.server";
import { enrichCommunityFeedPosts } from "~/views/community.server";
import { baqlPoolOnlyRecruitment, confirmedRowsFor, poolStudent } from "../../helpers/non-pickup-students";
import { fakeReadPageRecruitments, linkedPages } from "../../helpers/recruitment-pages";

jest.mock("~/db/postgres/timeline-content-recruitment-groups", () => ({
  getPostgresConfirmedRecruitmentGroupRows: jest.fn(),
  getPostgresRecruitmentGroupRows: jest.fn(async () => []),
}));
jest.mock("~/models/recruitment-pages.server", () => ({
  ...jest.requireActual<typeof import("~/models/recruitment-pages.server")>("~/models/recruitment-pages.server"),
  readPageRecruitments: jest.fn(),
  readRecruitmentGroupPageIndex: jest.fn(
    jest.requireActual<typeof import("~/models/recruitment-pages.server")>("~/models/recruitment-pages.server")
      .readRecruitmentGroupPageIndex,
  ),
}));

beforeEach(() => {
  jest.mocked(getPostgresConfirmedRecruitmentGroupRows).mockImplementation(confirmedRowsFor([]));
  jest.mocked(readPageRecruitments).mockImplementation(fakeReadPageRecruitments());
  // A subject page's group comes from its confirmed link row: one row for each content the test's read gave.
  jest.mocked(getPostgresRecruitmentGroupRows).mockImplementation(async () => {
    const read = jest.mocked(getTimelineContentsByUids).mock.results.at(-1)?.value;
    return linkedPages(((await read) ?? []) as never).rows();
  });
});

jest.mock("~/models/student", () => ({
  getAllStudentsMap: jest.fn(),
}));

jest.mock("~/models/student-grading-tag.server", () => ({
  getGradingTagsByGradingUids: jest.fn(),
}));

jest.mock("~/models/timeline-content.server", () => ({
  getTimelineContentsByUids: jest.fn(),
}));

jest.mock("~/models/recruitment", () => ({
  getRecruitmentGroupsByUids: jest.fn(),
  getRecruitmentPoolStudents: jest.fn(async () => []),
}));
jest.mock("~/db/postgres/community", () => ({
  getPostgresRecruitmentStatsRows: jest.fn(),
}));

const mockedGetPostgresRecruitmentStatsRows = getPostgresRecruitmentStatsRows as jest.MockedFunction<
  typeof getPostgresRecruitmentStatsRows
>;
const mockedGetAllStudentsMap = getAllStudentsMap as jest.MockedFunction<typeof getAllStudentsMap>;
const mockedGetGradingTagsByGradingUids = getGradingTagsByGradingUids as jest.MockedFunction<
  typeof getGradingTagsByGradingUids
>;
const mockedGetTimelineContentsByUids = getTimelineContentsByUids as jest.MockedFunction<
  typeof getTimelineContentsByUids
>;
const mockedGetRecruitmentGroupsByUids = getRecruitmentGroupsByUids as unknown as jest.MockedFunction<
  (...args: unknown[]) => Promise<unknown[]>
>;

const env = {} as Env;

function createRecruitmentResultPost(): CommunityFeedPost {
  return {
    uid: "post-1",
    postType: "recruitment_result",
    origin: "user",
    title: null,
    visibility: "public",
    pinned: false,
    subjectStudentUid: null,
    subjectContentUid: "content-1",
    subjectRaidType: null,
    subjectSeasonIndex: null,
    blocks: [{ type: "plaintext", text: "모집 코멘트" }],
    sourceName: null,
    sourceUrl: null,
    sourceMetadata: {},
    displayAt: "2026-06-08T00:00:00.000Z",
    createdAt: "2026-06-08T00:00:00.000Z",
    updatedAt: "2026-06-08T00:00:00.000Z",
    author: { id: 1, username: "sensei", profileStudentId: null },
    liked: false,
    likeCount: 0,
    comments: [],
  };
}

afterEach(() => {
  jest.clearAllMocks();
  mockedGetPostgresRecruitmentStatsRows.mockResolvedValue([]);
});

describe("enrichCommunityFeedPosts", () => {
  it("routes walkthrough likes to the source-owned timeline endpoint", async () => {
    mockedGetAllStudentsMap.mockResolvedValue({});
    mockedGetGradingTagsByGradingUids.mockResolvedValue({});
    mockedGetTimelineContentsByUids.mockResolvedValue([]);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([]);
    const post: CommunityFeedPost = {
      ...createRecruitmentResultPost(),
      uid: "feed-projection-1",
      postType: "walkthrough_timeline",
      subjectContentUid: null,
      blocks: [
        {
          type: "walkthrough_timeline",
          timelineUid: "timeline-1",
          bossUid: "boss-1",
          terrain: "indoor",
          defenseType: "heavy",
          maxDifficulty: "torment",
          partyCount: 1,
          usedStudentUids: [],
        },
      ],
    };

    const enriched = await enrichCommunityFeedPosts(env, [post], { includeEngagement: false });

    expect(enriched.posts[0].likeTarget).toEqual({
      uid: "timeline-1",
      action: "/api/timelines/timeline-1/likes",
    });
  });

  it("adds recruitment result stats while excluding exchanged students from displayed counts", async () => {
    mockedGetPostgresRecruitmentStatsRows.mockResolvedValue([
      {
        userId: 1,
        recruitmentGroupUid: "group-1",
        recruitedStudents: [
          { studentUid: "hina", tier: 3, pickup: true },
          { studentUid: "aru", tier: 3, pickup: false },
          { studentUid: "serika", tier: 2, pickup: false },
        ],
        trial: 120,
        commentPostUid: "post-1",
        tier3Count: null,
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({});
    mockedGetGradingTagsByGradingUids.mockResolvedValue({});
    mockedGetTimelineContentsByUids.mockResolvedValue([
      {
        uid: "content-1",
        name: "무장 히마리 픽업",
        recruitmentGroupUid: "group-1",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByUids>>);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      {
        uid: "group-1",
        recruitments: [
          { pickup: true, student: { uid: "hina", name: "히나" } },
          { pickup: true, student: { uid: "hoshino", name: "호시노" } },
        ],
      },
    ]);

    const enriched = await enrichCommunityFeedPosts(env, [createRecruitmentResultPost()]);

    expect(mockedGetRecruitmentGroupsByUids).toHaveBeenCalledWith(env, ["group-1"]);
    expect(enriched.posts[0].recruitmentStats).toEqual({
      totalTrial: 120,
      tier3Count: 2,
      pickupCount: 1,
    });
  });

  it("counts a record against the group a GL banner confirms from the subject page's forecast period", async () => {
    mockedGetPostgresRecruitmentStatsRows.mockResolvedValue([
      {
        userId: 1,
        recruitmentGroupUid: "period-group",
        recruitedStudents: [{ studentUid: "hina", tier: 3, pickup: true }],
        trial: 10,
        commentPostUid: "post-1",
        tier3Count: null,
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({});
    mockedGetGradingTagsByGradingUids.mockResolvedValue({});
    mockedGetTimelineContentsByUids.mockResolvedValue([
      { uid: "content-1", name: "예정 이벤트", recruitmentGroupUid: null },
    ] as Awaited<ReturnType<typeof getTimelineContentsByUids>>);
    jest.mocked(readRecruitmentGroupPageIndex).mockResolvedValueOnce({
      rows: [],
      periods: [],
      groupPages: new Map([
        ["period-group", [{ timelineContentUid: "content-1", rowId: 40, via: "period", nonPickupStudentUids: [] }]],
      ]),
    } as never);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      { uid: "period-group", recruitments: [{ pickup: true, student: { uid: "hina", name: "히나" } }] },
    ]);

    const enriched = await enrichCommunityFeedPosts(env, [createRecruitmentResultPost()]);

    expect(mockedGetRecruitmentGroupsByUids).toHaveBeenCalledWith(env, ["period-group"]);
    expect(enriched.posts[0].recruitmentStats).toEqual({ totalTrial: 10, tier3Count: 1, pickupCount: 1 });
  });

  it("uses shared recruitment result counting rules for given pickups and stored tier drift", async () => {
    mockedGetPostgresRecruitmentStatsRows.mockResolvedValue([
      {
        userId: 1,
        recruitmentGroupUid: "main-story-decagrammaton-3-2",
        recruitedStudents: [
          { studentUid: "20054", tier: 3, pickup: false },
          { studentUid: "10070", tier: 3, pickup: false },
          { studentUid: "10127", tier: 3, pickup: false },
          { studentUid: "10035", tier: 3, pickup: false },
          { studentUid: "10121", tier: 3, pickup: false },
          { studentUid: "10036", tier: 3, pickup: false },
          { studentUid: "20039", tier: 3, pickup: false },
          { studentUid: "16019", tier: 3, pickup: true },
        ],
        trial: 200,
        commentPostUid: "post-1",
        tier3Count: null,
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({
      "10035": { uid: "10035", name: "우이", initialTier: 3 },
      "10036": { uid: "10036", name: "히나타", initialTier: 3 },
      "10070": { uid: "10070", name: "미나", initialTier: 3 },
      "10121": { uid: "10121", name: "유카리(수영복)", initialTier: 3 },
      "10127": { uid: "10127", name: "미요", initialTier: 3 },
      "10133": { uid: "10133", name: "리오(무장)", initialTier: 3 },
      "16019": { uid: "16019", name: "토키(무장)", initialTier: 1 },
      "20039": { uid: "20039", name: "키사키", initialTier: 3 },
      "20054": { uid: "20054", name: "히마리(무장)", initialTier: 3 },
    } as unknown as Awaited<ReturnType<typeof getAllStudentsMap>>);
    mockedGetGradingTagsByGradingUids.mockResolvedValue({});
    mockedGetTimelineContentsByUids.mockResolvedValue([
      {
        uid: "content-1",
        name: "1부 Ex. 데카그라마톤 편",
        recruitmentGroupUid: "main-story-decagrammaton-3-2",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByUids>>);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      {
        uid: "main-story-decagrammaton-3-2",
        recruitmentType: "usual",
        recruitments: [
          {
            pickup: true,
            recruitmentType: "limited",
            student: { uid: "10133", name: "리오(무장)", initialTier: 3 },
          },
          {
            pickup: true,
            recruitmentType: "limited",
            student: { uid: "20054", name: "히마리(무장)", initialTier: 3 },
          },
        ],
      },
    ]);
    // 토키(무장) is handed out by the run, not a student of the group's GL banners.
    jest
      .mocked(getRecruitmentPoolStudents)
      .mockResolvedValueOnce([{ ...(poolStudent("16019") as object), acquisitionType: "event_reward" }] as never);

    const enriched = await enrichCommunityFeedPosts(env, [createRecruitmentResultPost()]);

    expect(enriched.posts[0].recruitmentStats).toEqual({
      totalTrial: 200,
      tier3Count: 7,
      pickupCount: 1,
    });
    expect(enriched.posts[0].pickupStudents.map((student) => student.uid)).toEqual(["10133", "20054"]);
  });

  it("restricts pickupStudents to the subject event's recruitmentGroupStudentUids when a group is shared", async () => {
    mockedGetAllStudentsMap.mockResolvedValue({});
    mockedGetGradingTagsByGradingUids.mockResolvedValue({});
    mockedGetTimelineContentsByUids.mockResolvedValue([
      {
        uid: "content-1",
        name: "이벤트#1",
        recruitmentGroupUid: "shared-group",
        recruitmentGroupStudentUids: ["a"],
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByUids>>);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      {
        uid: "shared-group",
        recruitments: [
          { pickup: true, recruitmentType: "limited", student: { uid: "a", name: "학생A" } },
          { pickup: true, recruitmentType: "limited", student: { uid: "b", name: "학생B" } },
        ],
      },
    ]);

    const enriched = await enrichCommunityFeedPosts(env, [createRecruitmentResultPost()]);

    expect(enriched.posts[0].pickupStudents.map((student) => student.uid)).toEqual(["a"]);
  });
});

describe("enrichCommunityFeedPosts 픽업 외 모집 가능 students", () => {
  it.each([
    ["present", true],
    ["absent", false],
  ])("counts a listed student as not featured, with BAQL's pool-only rows %s", async (_label, withBaqlRows) => {
    // A record that stored the listed student as featured: the group's list decides, not the stored flag.
    mockedGetPostgresRecruitmentStatsRows.mockResolvedValue([
      {
        userId: 1,
        recruitmentGroupUid: "fes-group",
        recruitedStudents: [
          { studentUid: "a", tier: 3, pickup: true },
          { studentUid: "k", tier: 3, pickup: true },
        ],
        trial: 200,
        commentPostUid: "post-1",
        tier3Count: null,
      },
    ]);
    mockedGetAllStudentsMap.mockResolvedValue({});
    mockedGetGradingTagsByGradingUids.mockResolvedValue({});
    mockedGetTimelineContentsByUids.mockResolvedValue([
      { uid: "content-1", name: "페스", recruitmentGroupUid: "fes-group" },
    ] as Awaited<ReturnType<typeof getTimelineContentsByUids>>);
    const since = "2026-06-01T02:00:00.000Z";
    const until = "2026-06-08T02:00:00.000Z";
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      {
        uid: "fes-group",
        recruitmentType: "fes",
        startAt: since,
        endAt: until,
        recruitments: [
          { recruitmentType: "fes", pickup: true, student: { uid: "a", name: "에이", initialTier: 3 } },
          ...(withBaqlRows ? [baqlPoolOnlyRecruitment("k", since, until)] : []),
        ],
      },
    ]);
    jest
      .mocked(getPostgresConfirmedRecruitmentGroupRows)
      .mockImplementation(confirmedRowsFor(["content-1"], { "content-1:fes-group": ["k"] }));
    jest.mocked(readPageRecruitments).mockImplementation(
      fakeReadPageRecruitments({
        lists: { "content-1:fes-group": ["k"] },
        poolStudents: () => getRecruitmentPoolStudents({} as Env),
      }),
    );
    jest.mocked(getRecruitmentPoolStudents).mockResolvedValue([poolStudent("k")]);

    const enriched = await enrichCommunityFeedPosts(env, [createRecruitmentResultPost()]);

    expect(enriched.posts[0].recruitmentStats).toEqual({ totalTrial: 200, tier3Count: 2, pickupCount: 1 });
  });

  it("fails when a list names a student BAQL does not have", async () => {
    mockedGetAllStudentsMap.mockResolvedValue({});
    mockedGetGradingTagsByGradingUids.mockResolvedValue({});
    mockedGetTimelineContentsByUids.mockResolvedValue([
      { uid: "content-1", name: "페스", recruitmentGroupUid: "fes-group" },
    ] as Awaited<ReturnType<typeof getTimelineContentsByUids>>);
    mockedGetRecruitmentGroupsByUids.mockResolvedValue([
      { uid: "fes-group", recruitmentType: "fes", startAt: "2026-06-01T02:00:00.000Z", endAt: null, recruitments: [] },
    ]);
    jest
      .mocked(getPostgresConfirmedRecruitmentGroupRows)
      .mockImplementation(confirmedRowsFor(["content-1"], { "content-1:fes-group": ["x"] }));
    jest.mocked(readPageRecruitments).mockImplementation(
      fakeReadPageRecruitments({
        lists: { "content-1:fes-group": ["x"] },
        poolStudents: () => getRecruitmentPoolStudents({} as Env),
      }),
    );
    jest.mocked(getRecruitmentPoolStudents).mockResolvedValue([]);

    await expect(enrichCommunityFeedPosts(env, [createRecruitmentResultPost()])).rejects.toThrow(
      "non-pickup student x of recruitment group fes-group is not a BAQL student",
    );
  });
});
