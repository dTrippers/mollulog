import { describe, expect, it, jest } from "@jest/globals";
import type { TimelineContent } from "~/domain/timeline-content";
import type { BaqlGroupStory, BaqlMiniStory, ClubStudent } from "~/models/side-story";

jest.mock("~/models/side-story", () => ({
  getMiniStories: jest.fn(),
  getGroupStories: jest.fn(),
  getClubStudents: jest.fn(),
}));
jest.mock("~/models/timeline-dates.server", () => ({ getTimelineContentsByContentTypes: jest.fn() }));
jest.mock("~/views/student-directory", () => ({ loadStudentDirectoryPersonalState: jest.fn() }));

import { getMiniStories } from "~/models/side-story";
import { getTimelineContentsByContentTypes } from "~/models/timeline-dates.server";
import { type GroupStoryListSources, getGroupStoryList, getMiniStoryList } from "~/views/stories.server";

const env = {} as Env;

function miniStory(uid: string, schedules: BaqlMiniStory["schedules"]): BaqlMiniStory {
  return { uid, title: uid, episodeCount: 2, schedules };
}

function miniStoryRow(uid: string, contentUid: string | null, startAt: string): TimelineContent {
  return { uid, contentType: "mini_story", contentUid, startAt } as TimelineContent;
}

describe("getMiniStoryList", () => {
  it("dates a story by its gl release, else by its 미래시 row, and orders undated stories last", async () => {
    jest.mocked(getMiniStories).mockResolvedValue([
      miniStory("undated", [{ region: "jp", releasedAt: "2026-11-18T02:00:00.000Z" }]),
      miniStory("forecast", [{ region: "jp", releasedAt: "2026-09-16T02:00:00.000Z" }]),
      miniStory("gl", [
        { region: "gl", releasedAt: "2026-11-17T02:00:00.000Z" },
        { region: "jp", releasedAt: "2026-08-19T02:00:00.000Z" },
      ]),
      miniStory("old", [{ region: "gl", releasedAt: "2023-06-13T02:00:00.000Z" }]),
    ]);
    // The rows carry their dates by the timeline date rule already; the earliest row of a story is its start.
    jest
      .mocked(getTimelineContentsByContentTypes)
      .mockResolvedValue([
        miniStoryRow("row-forecast-2", "forecast", "2027-01-05T02:00:00.000Z"),
        miniStoryRow("row-forecast", "forecast", "2026-12-29T02:00:00.000Z"),
        miniStoryRow("row-gl", "gl", "2026-11-17T02:00:00.000Z"),
        miniStoryRow("row-unlinked", null, "2026-01-01T02:00:00.000Z"),
      ]);

    const list = await getMiniStoryList(env);

    expect(getTimelineContentsByContentTypes).toHaveBeenCalledWith(env, ["mini_story"], {}, { ctx: undefined });
    expect(list.map((story) => [story.uid, story.releasedAt])).toEqual([
      ["old", "2023-06-13T02:00:00.000Z"],
      ["gl", "2026-11-17T02:00:00.000Z"],
      ["forecast", "2026-12-29T02:00:00.000Z"],
      ["undated", null],
    ]);
  });

  it("passes BAQL's null episode count through to the screen", async () => {
    jest
      .mocked(getMiniStories)
      .mockResolvedValue([
        { ...miniStory("noticed", [{ region: "gl", releasedAt: "2026-12-16T02:00:00.000Z" }]), episodeCount: null },
      ]);
    jest.mocked(getTimelineContentsByContentTypes).mockResolvedValue([]);

    expect(await getMiniStoryList(env)).toEqual([
      { uid: "noticed", title: "noticed", episodeCount: null, releasedAt: "2026-12-16T02:00:00.000Z" },
    ]);
  });

  it("fails when a source fails, rather than listing the stories without dates", async () => {
    jest.mocked(getMiniStories).mockResolvedValue([miniStory("a", [])]);
    jest.mocked(getTimelineContentsByContentTypes).mockRejectedValue(new Error("db down"));
    await expect(getMiniStoryList(env)).rejects.toThrow("db down");
  });
});

function groupStory(
  uid: string,
  clubUid: string,
  unlockStudentCount: number,
  schedules: BaqlGroupStory["schedules"],
): BaqlGroupStory {
  return {
    uid,
    title: uid,
    episodeCount: 2,
    unlockClub: { uid: clubUid },
    unlockStudentCount,
    schedules,
  };
}

function clubStudent(uid: string, name: string, clubUid: string, releasedGl = true): ClubStudent {
  return { uid, name, clubUid, releasedGl, studentVariant: { primaryStudent: { uid } } };
}

const stories = [
  groupStory("occult", "occultclub", 1, [{ region: "jp", releasedAt: "2026-10-07T02:00:00.000Z" }]),
  groupStory("abydos", "countermeasure", 4, [{ region: "gl", releasedAt: "2021-11-09T02:00:00.000Z" }]),
];

const students = [
  clubStudent("hoshino_swimsuit", "호시노(수영복)", "countermeasure"),
  clubStudent("hoshino", "호시노", "countermeasure"),
  clubStudent("serika", "세리카", "countermeasure"),
  clubStudent("kanoe", "카노에", "occultclub"),
  clubStudent("tsumugi", "츠무기", "occultclub", false),
  clubStudent("other", "다른 동아리", "gamedev"),
];

function sources(loadPersonalState: GroupStoryListSources["loadPersonalState"]): GroupStoryListSources {
  return {
    getGroupStories: async () => stories,
    getClubStudents: async () => students,
    loadPersonalState,
  };
}

describe("getGroupStoryList", () => {
  it("lists each story at its first gl date with its club's gl students by name, undated stories last", async () => {
    const load = jest.fn<GroupStoryListSources["loadPersonalState"]>();
    const list = await getGroupStoryList(env, null, sources(load));

    expect(load).not.toHaveBeenCalled();
    expect(list.personalStatus).toBe("signed-out");
    expect(list.stories.map((story) => [story.uid, story.releasedAt])).toEqual([
      ["abydos", "2021-11-09T02:00:00.000Z"],
      ["occult", null],
    ]);
    expect(list.stories[0]?.students).toEqual([
      { uid: "serika", name: "세리카", recruited: null },
      { uid: "hoshino", name: "호시노", recruited: null },
      { uid: "hoshino_swimsuit", name: "호시노(수영복)", recruited: null },
    ]);
    // 츠무기 is not out on the Global server.
    expect(list.stories[1]?.students.map((student) => student.uid)).toEqual(["kanoe"]);
  });

  it("marks each student by the signed-in Sensei's records, read for the shown students only", async () => {
    const load = jest.fn<GroupStoryListSources["loadPersonalState"]>().mockResolvedValue({
      state: {
        status: "loaded",
        byPrimaryUid: {
          hoshino: { status: "recruited", tier: 5, level: 90, bondLevel: 20 },
          hoshino_swimsuit: { status: "recruited", tier: 3, level: 80, bondLevel: null },
          serika: { status: "unrecruited", tier: null, level: null, bondLevel: null },
        },
      },
    });

    const list = await getGroupStoryList(env, { id: 7 }, sources(load));

    expect(load).toHaveBeenCalledWith(env, 7, [students[0], students[1], students[2], students[3]]);
    expect(list.personalStatus).toBe("loaded");
    expect(list.stories[0]?.students.map((student) => [student.uid, student.recruited])).toEqual([
      ["serika", false],
      ["hoshino", true],
      ["hoshino_swimsuit", true],
    ]);
    // A student without a record is not recruited.
    expect(list.stories[1]?.students).toEqual([{ uid: "kanoe", name: "카노에", recruited: false }]);
  });

  it("keeps the stories when the records fail, unmarked, and hands the failure over", async () => {
    const error = new Error("records down");
    const load = jest.fn<GroupStoryListSources["loadPersonalState"]>().mockResolvedValue({
      state: { status: "failed" },
      error,
    });

    const list = await getGroupStoryList(env, { id: 7 }, sources(load));

    expect(list.personalStatus).toBe("failed");
    expect(list.personalError).toBe(error);
    expect(list.stories.flatMap((story) => story.students.map((student) => student.recruited))).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  it("treats a failed sign-in read as failed records", async () => {
    const load = jest.fn<GroupStoryListSources["loadPersonalState"]>();
    const list = await getGroupStoryList(env, "failed", sources(load));
    expect(load).not.toHaveBeenCalled();
    expect(list.personalStatus).toBe("failed");
  });
});
