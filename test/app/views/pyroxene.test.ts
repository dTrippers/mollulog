import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getPostgresConfirmedRecruitmentGroupRows } from "~/db/postgres/timeline-content-recruitment-groups";
import { bossImageUrl } from "~/models/assets";
import type { MainStoryVolume } from "~/models/main-story";
import type { RaidScheduleListItem } from "~/models/raid";
import { readPageRecruitments, readRecruitmentGroupPageIndex } from "~/models/recruitment-pages.server";
import type { TimelineContent, TimelineRaidRow } from "~/models/timeline-content.server";
import { buildMainStoryRewardContents, getPyroxenePlannerContents } from "~/views/pyroxene";
import { baqlPoolOnlyRecruitment, confirmedRowsFor, poolStudent } from "../../helpers/non-pickup-students";
import {
  JP_TOTAL_ASSAULT_94,
  JP_TOTAL_ASSAULT_95,
  OFFICIAL_GL_TOTAL_ASSAULT_89_OF_JP_95,
  raidDetail,
  raidListItem,
  raidRow,
} from "../../helpers/raid-season-fixtures";
import { fakeReadPageRecruitments } from "../../helpers/recruitment-pages";

jest.mock("~/db/postgres/timeline-content-recruitment-groups", () => ({
  getPostgresConfirmedRecruitmentGroupRows: jest.fn(),
  getPostgresRecruitmentGroupRows: jest.fn(async () => []),
}));

jest.mock("~/models/recruitment-pages.server", () => ({
  ...jest.requireActual<typeof import("~/models/recruitment-pages.server")>("~/models/recruitment-pages.server"),
  readPageRecruitments: jest.fn(),
  readRecruitmentGroupPageIndex: jest.fn(async () => ({ rows: [], periods: [], groupPages: new Map() })),
}));

beforeEach(() => {
  jest.mocked(getPostgresConfirmedRecruitmentGroupRows).mockImplementation(confirmedRowsFor([]));
  jest.mocked(readPageRecruitments).mockImplementation(fakeReadPageRecruitments());
});

jest.mock("~/models/forecast-release-dates.server", () => ({
  getForecastReleaseDates: jest.fn(async () => new Map()),
  getKoreanRecruitmentPoolStudents: (...args: unknown[]) =>
    (
      jest.requireMock("~/models/recruitment") as { getRecruitmentPoolStudents: (...args: unknown[]) => unknown }
    ).getRecruitmentPoolStudents(...args),
  koreanReleaseAt: (releaseAt: string | null) => releaseAt,
}));
jest.mock("~/models/recruitment", () => ({
  getRecruitmentGroupsByUids: jest.fn(),
  getRecruitmentPoolStudents: jest.fn(),
}));
jest.mock("~/models/raid", () => ({ getAllRaidSchedules: jest.fn(), getRaidSchedule: jest.fn() }));
jest.mock("~/models/student", () => ({ getAllStudentsMap: jest.fn() }));
jest.mock("~/models/student-directory", () => ({
  getStudentDirectoryStudents: jest.fn(() => Promise.resolve([])),
}));
jest.mock("~/models/main-story.server", () => ({ getKoreanMainStories: jest.fn() }));
jest.mock("~/models/timeline-dates.server", () => ({
  getFutureRaidRows: jest.fn(),
  getTimelineContent: jest.fn(),
  getTimelineContents: jest.fn(),
}));

function mainStoryVolume(overrides: Partial<MainStoryVolume> = {}): MainStoryVolume {
  return {
    uid: "volume-1",
    name: "대책위원회 편",
    label: "Vol.1",
    season: 1,
    sortOrder: 1,
    chapters: [
      {
        uid: "chapter-1",
        name: "첫 번째 장",
        chapterNumber: 1,
        parts: [
          {
            uid: "part-1",
            name: null,
            episodeStart: 1,
            episodeEnd: 3,
            sortOrder: 1,
            koreanRelease: { kind: "confirmed", releasedAt: "2026-09-01T02:00:00.000Z" },
          },
        ],
      },
    ],
    ...overrides,
  };
}

describe("buildMainStoryRewardContents", () => {
  it("builds GL main story reward contents using 60 pyroxenes per episode", () => {
    const contents = buildMainStoryRewardContents([mainStoryVolume()]);

    expect(contents).toEqual([
      expect.objectContaining({
        kind: "event",
        uid: "main-story-reward:part-1",
        recruitmentGroupUid: null,
        name: "1부 Vol.1 대책위원회 편 제1장 첫 번째 장",
        since: "2026-09-01T02:00:00.000Z",
        rewardAt: "2026-09-01T02:00:00.000Z",
        earnablePyroxene: 180,
        tags: ["main_story_reward"],
        recruitments: [],
      }),
    ]);
    expect(contents[0].until).toBe("2026-09-02T02:00:00.000Z");
  });

  it("builds the reward of a part whose Korean-server release date is a forecast the same way", () => {
    const [confirmed] = buildMainStoryRewardContents([mainStoryVolume()]);
    const [forecast] = buildMainStoryRewardContents([
      mainStoryVolume({
        chapters: [
          {
            uid: "chapter-1",
            name: "첫 번째 장",
            chapterNumber: 1,
            parts: [
              {
                uid: "part-1",
                name: null,
                episodeStart: 1,
                episodeEnd: 3,
                sortOrder: 1,
                koreanRelease: { kind: "forecast", releasedAt: "2026-09-01T02:00:00.000Z" },
              },
            ],
          },
        ],
      }),
    ]);

    expect(forecast).toEqual(confirmed);
  });

  it("omits parts without a Korean-server release date or complete episode range", () => {
    const contents = buildMainStoryRewardContents([
      mainStoryVolume({
        chapters: [
          {
            uid: "chapter-1",
            name: null,
            chapterNumber: 1,
            parts: [
              {
                uid: "jp-only",
                name: "JP only",
                episodeStart: 1,
                episodeEnd: 1,
                sortOrder: 1,
                koreanRelease: null,
              },
              {
                uid: "missing-episode",
                name: "No episode",
                episodeStart: null,
                episodeEnd: 1,
                sortOrder: 2,
                koreanRelease: { kind: "confirmed", releasedAt: "2026-09-01T02:00:00.000Z" },
              },
            ],
          },
        ],
      }),
    ]);

    expect(contents).toEqual([]);
  });
});

describe("getPyroxenePlannerContents main story rewards", () => {
  it("keeps content rewards at the event end and story-reading rewards at part release", async () => {
    const { getRecruitmentGroupsByUids, getRecruitmentPoolStudents } =
      jest.requireMock<typeof import("~/models/recruitment")>("~/models/recruitment");
    const { getAllStudentsMap } = jest.requireMock<typeof import("~/models/student")>("~/models/student");
    const { getKoreanMainStories } =
      jest.requireMock<typeof import("~/models/main-story.server")>("~/models/main-story.server");
    const { getFutureRaidRows, getTimelineContent, getTimelineContents } = jest.requireMock<
      typeof import("~/models/timeline-dates.server")
    >("~/models/timeline-dates.server");
    const endAt = "2026-09-29T02:00:00.000Z";

    (getTimelineContents as jest.MockedFunction<typeof getTimelineContents>).mockResolvedValue([
      timelineContent({
        uid: "main-story-s2-ex-2-1",
        name: "2부 Ex. 로어추적 편 제2장: 드럼통 속에 숨은 것",
        contentType: "main_story",
        startAt: "2026-09-15T02:00:00.000Z",
        endAt,
        earnablePyroxene: 2_120,
      }),
      timelineContent({
        uid: "main-story-no-reward",
        contentType: "main_story",
        endAt,
        earnablePyroxene: null,
      }),
    ]);
    (getFutureRaidRows as jest.MockedFunction<typeof getFutureRaidRows>).mockResolvedValue([]);
    (getTimelineContent as jest.MockedFunction<typeof getTimelineContent>).mockResolvedValue(
      timelineContent({ uid: "pandemonium-cruise" }),
    );
    (getKoreanMainStories as jest.MockedFunction<typeof getKoreanMainStories>).mockResolvedValue([
      mainStoryVolume({
        chapters: [
          {
            uid: "chapter-2",
            name: "로어추적 편",
            chapterNumber: 2,
            parts: [
              {
                uid: "part-2-1",
                name: "드럼통 속에 숨은 것",
                episodeStart: 1,
                episodeEnd: 11,
                sortOrder: 1,
                koreanRelease: { kind: "forecast", releasedAt: "2026-09-15T02:00:00.000Z" },
              },
            ],
          },
        ],
      }),
    ]);
    (getAllStudentsMap as jest.MockedFunction<typeof getAllStudentsMap>).mockResolvedValue({});
    (getRecruitmentPoolStudents as jest.MockedFunction<typeof getRecruitmentPoolStudents>).mockResolvedValue([]);
    (getRecruitmentGroupsByUids as jest.MockedFunction<typeof getRecruitmentGroupsByUids>).mockResolvedValue([]);

    const contents = await getPyroxenePlannerContents({} as Env);
    const contentReward = contents.find((content) => content.uid === "main-story-s2-ex-2-1");
    const noRewardContent = contents.find((content) => content.uid === "main-story-no-reward");
    const readingReward = contents.find((content) => content.uid === "main-story-reward:part-2-1");

    expect(contentReward).toMatchObject({ until: endAt, earnablePyroxene: 2_120 });
    expect(noRewardContent).toMatchObject({ until: endAt, earnablePyroxene: null });
    expect(readingReward).toMatchObject({
      rewardAt: "2026-09-15T02:00:00.000Z",
      earnablePyroxene: 660,
    });
    expect(contentReward?.uid).not.toBe(readingReward?.uid);
  });
});

describe("getPyroxenePlannerContents forecast recruitment periods", () => {
  it("plans the featured students of a page's forecast period, with its dates and rule set, and no BAQL group", async () => {
    const { getRecruitmentGroupsByUids, getRecruitmentPoolStudents } =
      jest.requireMock<typeof import("~/models/recruitment")>("~/models/recruitment");
    const { getAllStudentsMap } = jest.requireMock<typeof import("~/models/student")>("~/models/student");
    const { getKoreanMainStories } =
      jest.requireMock<typeof import("~/models/main-story.server")>("~/models/main-story.server");
    const { getFutureRaidRows, getTimelineContent, getTimelineContents } = jest.requireMock<
      typeof import("~/models/timeline-dates.server")
    >("~/models/timeline-dates.server");
    const startAt = "2027-03-09T02:00:00.000Z";
    const endAt = "2027-03-23T02:00:00.000Z";
    (getTimelineContents as jest.MockedFunction<typeof getTimelineContents>).mockResolvedValue([
      timelineContent({ uid: "art-on-strings", contentType: "event", startAt, endAt, recruitmentGroupUid: null }),
    ]);
    (getFutureRaidRows as jest.MockedFunction<typeof getFutureRaidRows>).mockResolvedValue([]);
    (getTimelineContent as jest.MockedFunction<typeof getTimelineContent>).mockResolvedValue(
      timelineContent({ uid: "pandemonium-cruise", startAt: "2026-11-10T02:00:00.000Z" }),
    );
    (getKoreanMainStories as jest.MockedFunction<typeof getKoreanMainStories>).mockResolvedValue([]);
    (getAllStudentsMap as jest.MockedFunction<typeof getAllStudentsMap>).mockResolvedValue({});
    (getRecruitmentPoolStudents as jest.MockedFunction<typeof getRecruitmentPoolStudents>).mockResolvedValue([]);
    (getRecruitmentGroupsByUids as jest.MockedFunction<typeof getRecruitmentGroupsByUids>).mockResolvedValue([]);
    const featured = {
      recruitmentType: "limited",
      pickup: true,
      rerun: false,
      since: startAt,
      until: endAt,
      studentName: "마코토(수영복)",
      student: { uid: "10146", name: "마코토(수영복)", initialTier: 3 },
    };
    jest.mocked(readPageRecruitments).mockImplementation(
      fakeReadPageRecruitments({
        periods: {
          "art-on-strings": [
            {
              kind: "forecast",
              rowId: 40,
              period: { startAt, endAt, recruitmentType: "limited" as never },
              recruitments: [featured as never],
            },
          ],
        },
      }),
    );

    const contents = await getPyroxenePlannerContents({} as Env);

    expect(contents.find((content) => content.uid === "art-on-strings")).toMatchObject({
      kind: "event",
      recruitmentGroupUid: null,
      since: startAt,
      until: endAt,
      recruitmentRuleSet: "call_charge_v1",
      recruitments: [
        { recruitmentType: "limited", pickup: true, rerun: false, student: { uid: "10146", initialTier: 3 } },
      ],
      recruitmentPool: { tier2Count: 0, tier3Count: 1 },
    });
  });
  it("plans an untyped forecast period's students without a rule set or pool, as the simulator does not run on it", async () => {
    const { getRecruitmentGroupsByUids, getRecruitmentPoolStudents } =
      jest.requireMock<typeof import("~/models/recruitment")>("~/models/recruitment");
    const { getAllStudentsMap } = jest.requireMock<typeof import("~/models/student")>("~/models/student");
    const { getKoreanMainStories } =
      jest.requireMock<typeof import("~/models/main-story.server")>("~/models/main-story.server");
    const { getFutureRaidRows, getTimelineContent, getTimelineContents } = jest.requireMock<
      typeof import("~/models/timeline-dates.server")
    >("~/models/timeline-dates.server");
    const startAt = "2027-03-09T02:00:00.000Z";
    const endAt = "2027-03-23T02:00:00.000Z";
    (getTimelineContents as jest.MockedFunction<typeof getTimelineContents>).mockResolvedValue([
      timelineContent({ uid: "art-on-strings", contentType: "event", startAt, endAt, recruitmentGroupUid: null }),
    ]);
    (getFutureRaidRows as jest.MockedFunction<typeof getFutureRaidRows>).mockResolvedValue([]);
    (getTimelineContent as jest.MockedFunction<typeof getTimelineContent>).mockResolvedValue(
      timelineContent({ uid: "pandemonium-cruise", startAt: "2026-11-10T02:00:00.000Z" }),
    );
    (getKoreanMainStories as jest.MockedFunction<typeof getKoreanMainStories>).mockResolvedValue([]);
    (getAllStudentsMap as jest.MockedFunction<typeof getAllStudentsMap>).mockResolvedValue({});
    (getRecruitmentPoolStudents as jest.MockedFunction<typeof getRecruitmentPoolStudents>).mockResolvedValue([]);
    (getRecruitmentGroupsByUids as jest.MockedFunction<typeof getRecruitmentGroupsByUids>).mockResolvedValue([]);
    const featured = {
      recruitmentType: "limited",
      pickup: true,
      rerun: false,
      since: startAt,
      until: endAt,
      studentName: "마코토(수영복)",
      student: { uid: "10146", name: "마코토(수영복)", initialTier: 3 },
    };
    jest.mocked(readPageRecruitments).mockImplementation(
      fakeReadPageRecruitments({
        periods: {
          "art-on-strings": [
            {
              kind: "forecast",
              rowId: 40,
              period: { startAt, endAt },
              recruitments: [featured as never],
            },
          ],
        },
      }),
    );

    const contents = await getPyroxenePlannerContents({} as Env);

    const entry = contents.find((content) => content.uid === "art-on-strings");
    expect(entry).toMatchObject({ kind: "event", recruitmentGroupUid: null, since: startAt, until: endAt });
    expect(entry).toMatchObject({ recruitmentRuleSet: "legacy_points" });
    expect(entry && "recruitmentPool" in entry ? entry.recruitmentPool : undefined).toBeUndefined();
  });
});

/** A raid row without raid type and JP season, the shape M3 gives the old rows: its `content_uid` names its season. */
function rowWithoutRaidColumns(overrides: Partial<TimelineContent> & { uid: string }): TimelineRaidRow {
  return {
    ...timelineContent(overrides),
    raidSeason: { raidType: null, jpRaidSeasonIndex: null, glRaidSeasonIndex: null },
  };
}

function timelineContent(overrides: Partial<TimelineContent> & { uid: string }): TimelineContent {
  return {
    name: overrides.uid,
    nameI18n: {},
    startAt: "2026-11-10T02:00:00.000Z",
    endAt: "2026-11-24T02:00:00.000Z",
    endless: false,
    imageUrl: null,
    imageBlurhash: null,
    videos: [],
    contentType: "event",
    runType: "first",
    occurrence: null,
    contentUid: null,
    shopContentUid: null,
    recruitmentGroupUid: null,
    recruitmentStudentUids: null,
    confirmed: true,
    isSpoiler: false,
    tags: [],
    earnablePyroxene: null,
    featuredUntil: null,
    syncedAt: null,
    ...overrides,
  };
}

function sharedGroupRecruitment(studentUid: string) {
  return {
    recruitmentType: "usual",
    pickup: true,
    rerun: false,
    since: "2026-11-10T02:00:00.000Z",
    until: null,
    studentName: studentUid,
    student: { uid: studentUid, name: studentUid, attackType: "explosive", defenseType: "light", role: "striker" },
  };
}

describe("getPyroxenePlannerContents with a recruitment group shared by two events", () => {
  it("splits into per-event reward-only entries plus one merged recruitment entry", async () => {
    const { getRecruitmentGroupsByUids, getRecruitmentPoolStudents } =
      jest.requireMock<typeof import("~/models/recruitment")>("~/models/recruitment");
    const { getAllStudentsMap } = jest.requireMock<typeof import("~/models/student")>("~/models/student");
    const { getKoreanMainStories } =
      jest.requireMock<typeof import("~/models/main-story.server")>("~/models/main-story.server");
    const { getFutureRaidRows, getTimelineContent, getTimelineContents } = jest.requireMock<
      typeof import("~/models/timeline-dates.server")
    >("~/models/timeline-dates.server");

    const eventA = timelineContent({
      uid: "event-a",
      name: "이벤트A",
      imageUrl: "https://cdn.example.test/event-a.webp",
      startAt: "2026-11-11T02:00:00.000Z",
      endAt: "2026-11-20T02:00:00.000Z",
      earnablePyroxene: 600,
      tags: ["tag-a"],
      recruitmentGroupUid: "shared-group",
      recruitmentStudentUids: ["a", "b"],
    });
    const eventB = timelineContent({
      uid: "event-b",
      name: "이벤트B",
      startAt: "2026-11-12T02:00:00.000Z",
      endAt: "2026-11-22T02:00:00.000Z",
      earnablePyroxene: 500,
      tags: ["tag-b"],
      recruitmentGroupUid: "shared-group",
      recruitmentStudentUids: ["c", "d"],
    });

    (getTimelineContents as jest.MockedFunction<typeof getTimelineContents>).mockResolvedValue([eventA, eventB]);
    (getFutureRaidRows as jest.MockedFunction<typeof getFutureRaidRows>).mockResolvedValue([]);
    (getTimelineContent as jest.MockedFunction<typeof getTimelineContent>).mockResolvedValue(
      timelineContent({
        uid: "pandemonium-cruise",
        startAt: "2026-11-24T02:00:00.000Z",
        endAt: "2026-12-08T02:00:00.000Z",
      }),
    );
    (getKoreanMainStories as jest.MockedFunction<typeof getKoreanMainStories>).mockResolvedValue([]);
    (getAllStudentsMap as jest.MockedFunction<typeof getAllStudentsMap>).mockResolvedValue({});
    (getRecruitmentPoolStudents as jest.MockedFunction<typeof getRecruitmentPoolStudents>).mockResolvedValue([]);
    (getRecruitmentGroupsByUids as jest.MockedFunction<typeof getRecruitmentGroupsByUids>).mockResolvedValue([
      {
        uid: "shared-group",
        startAt: "2026-11-10T02:00:00.000Z",
        endAt: "2026-11-24T02:00:00.000Z",
        recruitmentType: "usual",
        recruitments: [
          sharedGroupRecruitment("a"),
          sharedGroupRecruitment("b"),
          sharedGroupRecruitment("c"),
          sharedGroupRecruitment("d"),
        ],
      },
    ] as unknown as Awaited<ReturnType<typeof getRecruitmentGroupsByUids>>);

    const { getStudentDirectoryStudents } =
      jest.requireMock<typeof import("~/models/student-directory")>("~/models/student-directory");
    (getStudentDirectoryStudents as jest.MockedFunction<typeof getStudentDirectoryStudents>).mockResolvedValueOnce([
      { uid: "a", acquisitionType: "limited" },
    ] as unknown as Awaited<ReturnType<typeof getStudentDirectoryStudents>>);

    const contents = await getPyroxenePlannerContents({} as Env);

    expect(new Set(contents.map((c) => c.uid))).toEqual(new Set(["event-a", "event-b", "group:shared-group"]));

    const rewardA = contents.find((c) => c.uid === "event-a");
    const rewardB = contents.find((c) => c.uid === "event-b");
    expect(rewardA).toMatchObject({
      earnablePyroxene: 600,
      recruitments: [],
      imageUrl: "https://cdn.example.test/event-a.webp",
    });
    expect(rewardB).toMatchObject({ earnablePyroxene: 500, recruitments: [] });

    const merged = contents.find((c) => c.uid === "group:shared-group");
    expect(merged).toMatchObject({
      name: "이벤트A / 이벤트B",
      since: "2026-11-10T02:00:00.000Z",
      until: "2026-11-24T02:00:00.000Z",
      earnablePyroxene: null,
      imageUrl: null,
    });
    expect(merged && "recruitments" in merged ? merged.recruitments.map((r) => r.student?.uid) : null).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
    expect(
      merged && "recruitments" in merged ? merged.recruitments.map((r) => [r.student?.uid, r.sourceContentUid]) : null,
    ).toEqual([
      ["a", "event-a"],
      ["b", "event-a"],
      ["c", "event-b"],
      ["d", "event-b"],
    ]);
    // The acquisition type comes from the student directory; a student it does not list has none.
    expect(
      merged && "recruitments" in merged ? merged.recruitments.map((r) => r.student?.acquisitionType) : null,
    ).toEqual(["limited", null, null, null]);
  });
});

describe("getPyroxenePlannerContents with a group a GL banner confirms from a forecast period", () => {
  it("gives the page's entry the group, with no `recruitment_group_uid` on the page", async () => {
    const { getRecruitmentGroupsByUids, getRecruitmentPoolStudents } =
      jest.requireMock<typeof import("~/models/recruitment")>("~/models/recruitment");
    const { getAllStudentsMap } = jest.requireMock<typeof import("~/models/student")>("~/models/student");
    const { getKoreanMainStories } =
      jest.requireMock<typeof import("~/models/main-story.server")>("~/models/main-story.server");
    const { getFutureRaidRows, getTimelineContent, getTimelineContents } = jest.requireMock<
      typeof import("~/models/timeline-dates.server")
    >("~/models/timeline-dates.server");

    const page = timelineContent({ uid: "period-page", name: "예정 이벤트", earnablePyroxene: 600 });
    (getTimelineContents as jest.MockedFunction<typeof getTimelineContents>).mockResolvedValue([page]);
    (getFutureRaidRows as jest.MockedFunction<typeof getFutureRaidRows>).mockResolvedValue([]);
    (getTimelineContent as jest.MockedFunction<typeof getTimelineContent>).mockResolvedValue(
      timelineContent({
        uid: "pandemonium-cruise",
        startAt: "2026-11-24T02:00:00.000Z",
        endAt: "2026-12-08T02:00:00.000Z",
      }),
    );
    (getKoreanMainStories as jest.MockedFunction<typeof getKoreanMainStories>).mockResolvedValue([]);
    (getAllStudentsMap as jest.MockedFunction<typeof getAllStudentsMap>).mockResolvedValue({});
    (getRecruitmentPoolStudents as jest.MockedFunction<typeof getRecruitmentPoolStudents>).mockResolvedValue([]);
    (getRecruitmentGroupsByUids as jest.MockedFunction<typeof getRecruitmentGroupsByUids>).mockResolvedValue([
      {
        uid: "period-group",
        startAt: "2026-11-10T02:00:00.000Z",
        endAt: "2026-11-24T02:00:00.000Z",
        recruitmentType: "limited",
        recruitments: [sharedGroupRecruitment("a")],
      },
    ] as unknown as Awaited<ReturnType<typeof getRecruitmentGroupsByUids>>);
    jest.mocked(readRecruitmentGroupPageIndex).mockResolvedValueOnce({
      rows: [],
      periods: [],
      groupPages: new Map([
        ["period-group", [{ timelineContentUid: "period-page", rowId: 40, via: "period", nonPickupStudentUids: [] }]],
      ]),
    } as never);

    const contents = await getPyroxenePlannerContents({} as Env);

    expect(getRecruitmentGroupsByUids).toHaveBeenLastCalledWith(expect.anything(), ["period-group"], false);
    expect(contents.find((content) => content.uid === "period-page")).toMatchObject({
      kind: "event",
      recruitmentGroupUid: "period-group",
    });
  });
});

describe("getPyroxenePlannerContents raid season identity", () => {
  it("forwards the raid schedule seasonIndex for the planner information link", async () => {
    const { getRecruitmentGroupsByUids, getRecruitmentPoolStudents } =
      jest.requireMock<typeof import("~/models/recruitment")>("~/models/recruitment");
    const { getAllStudentsMap } = jest.requireMock<typeof import("~/models/student")>("~/models/student");
    const { getKoreanMainStories } =
      jest.requireMock<typeof import("~/models/main-story.server")>("~/models/main-story.server");
    const { getFutureRaidRows, getAllRaidSchedules, getRaidSchedule, getTimelineContent, getTimelineContents } = {
      ...jest.requireMock<typeof import("~/models/timeline-dates.server")>("~/models/timeline-dates.server"),
      ...jest.requireMock<typeof import("~/models/raid")>("~/models/raid"),
    };

    (getTimelineContents as jest.MockedFunction<typeof getTimelineContents>).mockResolvedValue([]);
    (getFutureRaidRows as jest.MockedFunction<typeof getFutureRaidRows>).mockResolvedValue([
      rowWithoutRaidColumns({
        uid: "raid-content-uid",
        contentType: "raid",
        contentUid: "jp_total_assault_44",
        startAt: "2026-11-10T02:00:00.000Z",
        endAt: "2026-11-17T02:00:00.000Z",
        imageUrl: "https://cdn.example.test/raid-content.webp",
      }),
    ]);
    (getTimelineContent as jest.MockedFunction<typeof getTimelineContent>).mockResolvedValue(
      timelineContent({ uid: "pandemonium-cruise" }),
    );
    (getKoreanMainStories as jest.MockedFunction<typeof getKoreanMainStories>).mockResolvedValue([]);
    (getAllStudentsMap as jest.MockedFunction<typeof getAllStudentsMap>).mockResolvedValue({});
    (getRecruitmentPoolStudents as jest.MockedFunction<typeof getRecruitmentPoolStudents>).mockResolvedValue([]);
    (getRecruitmentGroupsByUids as jest.MockedFunction<typeof getRecruitmentGroupsByUids>).mockResolvedValue([]);
    // BAQL lists the gl season 41 of the JP schedule the row names.
    const jpSchedule = {
      uid: "jp_total_assault_44",
      raidType: "total_assault",
      seasonIndex: 44,
      raidBoss: { uid: "shirokuro" },
    };
    (getAllRaidSchedules as jest.MockedFunction<typeof getAllRaidSchedules>).mockImplementation(
      async (_env, _forceRefresh, options) =>
        (options?.region === "jp"
          ? [{ ...jpSchedule, region: "jp", jpSchedule: null }]
          : [
              {
                uid: "gl_total_assault_41",
                raidType: "total_assault",
                seasonIndex: 41,
                region: "gl",
                raidBoss: { uid: "shirokuro" },
                jpSchedule: { uid: "jp_total_assault_44", seasonIndex: 44, startAt: null },
              },
            ]) as never,
    );
    (getRaidSchedule as jest.MockedFunction<typeof getRaidSchedule>).mockImplementation(async (_env, uid) =>
      uid === "gl_total_assault_41"
        ? ({
            raidBoss: { uid: "shirokuro", name: "시로&쿠로" },
            raidType: "total_assault",
            seasonIndex: 41,
            region: "gl",
            endAt: "2026-11-17T02:00:00.000Z",
            jpSchedule: null,
          } as Awaited<ReturnType<typeof getRaidSchedule>>)
        : null,
    );

    const contents = await getPyroxenePlannerContents({} as Env);

    expect(contents.find((content) => content.kind === "raid")).toMatchObject({
      uid: "raid-content-uid",
      type: "total_assault",
      seasonIndex: 41,
      name: "시로&쿠로",
      imageUrl: bossImageUrl("shirokuro"),
    });
  });

  it("falls back to the content image when the raid boss is unknown", async () => {
    const { getRecruitmentGroupsByUids, getRecruitmentPoolStudents } =
      jest.requireMock<typeof import("~/models/recruitment")>("~/models/recruitment");
    const { getAllStudentsMap } = jest.requireMock<typeof import("~/models/student")>("~/models/student");
    const { getKoreanMainStories } =
      jest.requireMock<typeof import("~/models/main-story.server")>("~/models/main-story.server");
    const { getFutureRaidRows, getRaidSchedule, getTimelineContent, getTimelineContents } = {
      ...jest.requireMock<typeof import("~/models/timeline-dates.server")>("~/models/timeline-dates.server"),
      ...jest.requireMock<typeof import("~/models/raid")>("~/models/raid"),
    };

    (getTimelineContents as jest.MockedFunction<typeof getTimelineContents>).mockResolvedValue([]);
    (getFutureRaidRows as jest.MockedFunction<typeof getFutureRaidRows>).mockResolvedValue([
      rowWithoutRaidColumns({
        uid: "raid-content-uid-2",
        contentType: "raid",
        contentUid: null,
        startAt: "2026-11-10T02:00:00.000Z",
        endAt: "2026-11-17T02:00:00.000Z",
        imageUrl: "https://cdn.example.test/raid-content.webp",
      }),
    ]);
    (getTimelineContent as jest.MockedFunction<typeof getTimelineContent>).mockResolvedValue(
      timelineContent({ uid: "pandemonium-cruise" }),
    );
    (getKoreanMainStories as jest.MockedFunction<typeof getKoreanMainStories>).mockResolvedValue([]);
    (getAllStudentsMap as jest.MockedFunction<typeof getAllStudentsMap>).mockResolvedValue({});
    (getRecruitmentPoolStudents as jest.MockedFunction<typeof getRecruitmentPoolStudents>).mockResolvedValue([]);
    (getRecruitmentGroupsByUids as jest.MockedFunction<typeof getRecruitmentGroupsByUids>).mockResolvedValue([]);
    (getRaidSchedule as jest.MockedFunction<typeof getRaidSchedule>).mockResolvedValue(null);

    const contents = await getPyroxenePlannerContents({} as Env);

    expect(contents.find((content) => content.kind === "raid")).toMatchObject({
      uid: "raid-content-uid-2",
      imageUrl: "https://cdn.example.test/raid-content.webp",
    });
  });
});

describe("getPyroxenePlannerContents forecast raid seasons", () => {
  async function plannerRaidEntries(
    glRaidSeasonIndex: number | null,
    glSchedules: RaidScheduleListItem[] = [],
    beforeRead: () => void = () => {},
  ) {
    const { getRecruitmentGroupsByUids, getRecruitmentPoolStudents } =
      jest.requireMock<typeof import("~/models/recruitment")>("~/models/recruitment");
    const { getAllStudentsMap } = jest.requireMock<typeof import("~/models/student")>("~/models/student");
    const { getKoreanMainStories } =
      jest.requireMock<typeof import("~/models/main-story.server")>("~/models/main-story.server");
    const { getFutureRaidRows, getAllRaidSchedules, getRaidSchedule, getTimelineContent, getTimelineContents } = {
      ...jest.requireMock<typeof import("~/models/timeline-dates.server")>("~/models/timeline-dates.server"),
      ...jest.requireMock<typeof import("~/models/raid")>("~/models/raid"),
    };

    (getTimelineContents as jest.MockedFunction<typeof getTimelineContents>).mockResolvedValue([]);
    (getFutureRaidRows as jest.MockedFunction<typeof getFutureRaidRows>).mockResolvedValue([
      raidRow({
        uid: "raid-nightmare",
        contentUid: "jp_total_assault_94",
        startAt: "2027-02-23T02:00:00Z",
        endAt: "2027-03-01T19:00:00Z",
        raidSeason: { raidType: "total_assault", jpRaidSeasonIndex: 94, glRaidSeasonIndex },
      }),
    ]);
    (getTimelineContent as jest.MockedFunction<typeof getTimelineContent>).mockResolvedValue(
      timelineContent({ uid: "pandemonium-cruise" }),
    );
    (getKoreanMainStories as jest.MockedFunction<typeof getKoreanMainStories>).mockResolvedValue([]);
    (getAllStudentsMap as jest.MockedFunction<typeof getAllStudentsMap>).mockResolvedValue({});
    (getRecruitmentPoolStudents as jest.MockedFunction<typeof getRecruitmentPoolStudents>).mockResolvedValue([]);
    (getRecruitmentGroupsByUids as jest.MockedFunction<typeof getRecruitmentGroupsByUids>).mockResolvedValue([]);
    // BAQL once the forecast gl schedule is deleted: only the JP season is left.
    (getAllRaidSchedules as jest.MockedFunction<typeof getAllRaidSchedules>).mockImplementation(
      async (_env, _forceRefresh, options) =>
        options?.region === "jp" ? [JP_TOTAL_ASSAULT_94, JP_TOTAL_ASSAULT_95].map(raidListItem) : glSchedules,
    );
    (getRaidSchedule as jest.MockedFunction<typeof getRaidSchedule>).mockImplementation(async (_env, uid) =>
      uid === "jp_total_assault_94" ? raidDetail(JP_TOTAL_ASSAULT_94) : null,
    );

    beforeRead();
    const contents = await getPyroxenePlannerContents({} as Env);
    return contents.filter((content) => content.kind === "raid");
  }

  it("shows a forecast raid from its JP schedule with the row's dates and Korean-server season number", async () => {
    expect(await plannerRaidEntries(91)).toEqual([
      {
        kind: "raid",
        uid: "raid-nightmare",
        name: "악몽 열차",
        imageUrl: bossImageUrl("nightmare"),
        type: "total_assault",
        seasonIndex: 91,
        since: "2027-02-23T02:00:00.000Z",
        until: "2027-03-01T19:00:00.000Z",
      },
    ]);
  });

  it("gives a forecast raid no number, and so no season link, when BAQL gives its number to another season", async () => {
    // A hypothetical official #91 of JP season 95, while the row of JP season 94 still predicts #91.
    const official91 = {
      ...raidListItem(OFFICIAL_GL_TOTAL_ASSAULT_89_OF_JP_95),
      uid: "gl_total_assault_91",
      seasonIndex: 91,
    };

    expect(await plannerRaidEntries(91, [official91])).toEqual([
      expect.objectContaining({ uid: "raid-nightmare", name: "악몽 열차", seasonIndex: null }),
    ]);
  });

  it("starts reading the raid lists together with the recruitment and student reads", async () => {
    const { getRecruitmentGroupsByUids } =
      jest.requireMock<typeof import("~/models/recruitment")>("~/models/recruitment");
    const { getAllRaidSchedules } = jest.requireMock<typeof import("~/models/raid")>("~/models/raid");
    let releaseRecruitments: (() => void) | undefined;
    let raidListsReadBeforeRecruitments = false;

    const entries = plannerRaidEntries(91, [], () => {
      (getAllRaidSchedules as jest.Mock).mockClear();
      (getRecruitmentGroupsByUids as jest.MockedFunction<typeof getRecruitmentGroupsByUids>).mockImplementation(
        () =>
          new Promise((resolve) => {
            releaseRecruitments = () => {
              raidListsReadBeforeRecruitments = (getAllRaidSchedules as jest.Mock).mock.calls.length > 0;
              resolve([]);
            };
          }),
      );
    });
    // Let every read that does not wait for the recruitments start, then let the recruitments answer.
    await new Promise((resolve) => setTimeout(resolve, 0));
    releaseRecruitments?.();

    await expect(entries).resolves.toEqual([expect.objectContaining({ uid: "raid-nightmare", seasonIndex: 91 })]);
    expect(raidListsReadBeforeRecruitments).toBe(true);
  });

  it("gives a forecast raid without a Korean-server season number no number", async () => {
    expect(await plannerRaidEntries(null)).toEqual([
      expect.objectContaining({ uid: "raid-nightmare", seasonIndex: null }),
    ]);
  });
});

describe("getPyroxenePlannerContents with an unregistered pickup student", () => {
  it("leaves the tier unconfirmed, keeps the provisional three-star pool, and switches rules at the anchor event", async () => {
    const { getRecruitmentGroupsByUids, getRecruitmentPoolStudents } =
      jest.requireMock<typeof import("~/models/recruitment")>("~/models/recruitment");
    const { getAllStudentsMap } = jest.requireMock<typeof import("~/models/student")>("~/models/student");
    const { getKoreanMainStories } =
      jest.requireMock<typeof import("~/models/main-story.server")>("~/models/main-story.server");
    const { getFutureRaidRows, getTimelineContent, getTimelineContents } = jest.requireMock<
      typeof import("~/models/timeline-dates.server")
    >("~/models/timeline-dates.server");
    const event = timelineContent({
      uid: "pandemonium-cruise-schedule",
      name: "판데모니엄 크루즈",
      startAt: "2026-11-24T02:00:00.000Z",
      endAt: "2026-12-08T02:00:00.000Z",
      recruitmentGroupUid: "anchor-group",
    });

    (getTimelineContents as jest.MockedFunction<typeof getTimelineContents>).mockResolvedValue([event]);
    (getFutureRaidRows as jest.MockedFunction<typeof getFutureRaidRows>).mockResolvedValue([]);
    (getTimelineContent as jest.MockedFunction<typeof getTimelineContent>).mockResolvedValue(
      timelineContent({
        uid: "pandemonium-cruise",
        startAt: "2026-11-24T02:00:00.000Z",
        endAt: "2026-12-08T02:00:00.000Z",
      }),
    );
    (getKoreanMainStories as jest.MockedFunction<typeof getKoreanMainStories>).mockResolvedValue([]);
    (getAllStudentsMap as jest.MockedFunction<typeof getAllStudentsMap>).mockResolvedValue({});
    (getRecruitmentPoolStudents as jest.MockedFunction<typeof getRecruitmentPoolStudents>).mockResolvedValue([]);
    (getRecruitmentGroupsByUids as jest.MockedFunction<typeof getRecruitmentGroupsByUids>).mockResolvedValue([
      {
        uid: "anchor-group",
        startAt: "2026-11-24T02:00:00.000Z",
        endAt: "2026-12-08T02:00:00.000Z",
        recruitmentType: "usual",
        recruitments: [
          {
            recruitmentType: "usual",
            pickup: true,
            rerun: false,
            since: "2026-11-24T02:00:00.000Z",
            until: null,
            studentName: "미등록 학생",
            student: null,
          },
        ],
      },
    ] as unknown as Awaited<ReturnType<typeof getRecruitmentGroupsByUids>>);

    const content = (await getPyroxenePlannerContents({} as Env)).find(
      (candidate) => candidate.kind === "event" && candidate.uid === event.uid,
    );

    expect(content).toMatchObject({
      recruitmentRuleSet: "call_charge_v1",
      recruitmentPool: { tier3Count: 1 },
      recruitments: [
        {
          student: {
            uid: expect.stringMatching(/^provisional:/),
            imageUid: null,
            name: "미등록 학생",
            initialTier: null,
          },
        },
      ],
    });
  });
});

describe("getPyroxenePlannerContents 픽업 외 모집 가능 students", () => {
  async function plannerEvent(withBaqlRows: boolean) {
    const { getRecruitmentGroupsByUids, getRecruitmentPoolStudents } =
      jest.requireMock<typeof import("~/models/recruitment")>("~/models/recruitment");
    const { getAllStudentsMap } = jest.requireMock<typeof import("~/models/student")>("~/models/student");
    const { getKoreanMainStories } =
      jest.requireMock<typeof import("~/models/main-story.server")>("~/models/main-story.server");
    const { getFutureRaidRows, getTimelineContent, getTimelineContents } = jest.requireMock<
      typeof import("~/models/timeline-dates.server")
    >("~/models/timeline-dates.server");
    const since = "2026-11-10T02:00:00.000Z";
    const until = "2026-11-24T02:00:00.000Z";

    (getTimelineContents as jest.MockedFunction<typeof getTimelineContents>).mockResolvedValue([
      timelineContent({ uid: "fes-event", recruitmentGroupUid: "fes-group" }),
    ]);
    (getFutureRaidRows as jest.MockedFunction<typeof getFutureRaidRows>).mockResolvedValue([]);
    (getTimelineContent as jest.MockedFunction<typeof getTimelineContent>).mockResolvedValue(
      timelineContent({
        uid: "pandemonium-cruise",
        startAt: "2026-11-24T02:00:00.000Z",
        endAt: "2026-12-08T02:00:00.000Z",
      }),
    );
    (getKoreanMainStories as jest.MockedFunction<typeof getKoreanMainStories>).mockResolvedValue([]);
    (getAllStudentsMap as jest.MockedFunction<typeof getAllStudentsMap>).mockResolvedValue({});
    (getRecruitmentPoolStudents as jest.MockedFunction<typeof getRecruitmentPoolStudents>).mockResolvedValue([
      poolStudent("k"),
    ]);
    (getRecruitmentGroupsByUids as jest.MockedFunction<typeof getRecruitmentGroupsByUids>).mockResolvedValue([
      {
        uid: "fes-group",
        startAt: since,
        endAt: until,
        recruitmentType: "fes",
        recruitments: [
          { ...sharedGroupRecruitment("a"), recruitmentType: "fes" },
          ...(withBaqlRows ? [baqlPoolOnlyRecruitment("k", since, until)] : []),
        ],
      },
    ] as unknown as Awaited<ReturnType<typeof getRecruitmentGroupsByUids>>);
    jest
      .mocked(getPostgresConfirmedRecruitmentGroupRows)
      .mockImplementation(confirmedRowsFor(["fes-event"], { "fes-event:fes-group": ["k"] }));
    jest
      .mocked(readPageRecruitments)
      .mockImplementation(
        fakeReadPageRecruitments({ lists: { "fes-event:fes-group": ["k"] }, poolStudents: () => [poolStudent("k")] }),
      );

    const contents = await getPyroxenePlannerContents({} as Env);
    return contents.find((content) => content.uid === "fes-event");
  }

  it.each([
    ["present", true],
    ["absent", false],
  ])("counts the listed student in the pool once, with BAQL's pool-only rows %s", async (_label, withBaqlRows) => {
    const event = await plannerEvent(withBaqlRows);

    expect(event).toMatchObject({ recruitmentPool: { tier2Count: 0, tier3Count: 1 } });
    expect(
      event && "recruitments" in event ? event.recruitments.map((r) => [r.pickup, r.student?.uid ?? null]) : null,
    ).toEqual([
      [true, "a"],
      [false, null],
    ]);
  });
});
