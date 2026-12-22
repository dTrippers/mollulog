import { describe, expect, it, jest } from "@jest/globals";
import { getProvisionalRecruitmentStudentKey } from "~/domain/recruitment-identity";
import type { PageRecruitment } from "~/models/recruitment-pages.server";
import {
  type FutureContent,
  futureRecruitmentList,
  normalizeFutureContentDates,
  toRecruitmentInfos,
} from "../../../app/views/futures";

jest.mock("~/models/recruitment", () => ({
  getRecruitmentGroupByUid: jest.fn(),
  getRecruitmentGroupsByUids: jest.fn(),
  getRecruitmentGroupsByUidsStrict: jest.fn(),
  normalizeRecruitmentGroupPeriod: jest.fn(),
}));

jest.mock("~/models/timeline-content.server", () => ({
  getTimelineContents: jest.fn(),
}));

jest.mock("~/views/raid-content", () => ({
  getUpcomingRaidContents: jest.fn(),
}));

describe("normalizeFutureContentDates", () => {
  it("keeps cached ISO date strings as normalized UTC ISO strings", () => {
    const cachedContent = {
      uid: "raid-202604-hieronymus",
      name: "히에로니무스",
      startAt: "2026-03-31T02:00:00.000Z",
      endAt: "2026-04-06T19:00:00.000Z",
      endless: false,
      imageUrl: null,
      videos: [],
      contentType: "raid",
      runType: "first",
      occurrence: null,
      contentUid: "202604-hieronymus",
      recruitmentGroupUid: "group-a",
      recruitmentPeriod: {
        startAt: "2026-03-31T11:00:00+09:00",
        endAt: "2026-04-07T11:00:00+09:00",
      },
      confirmed: true,
      isSpoiler: false,
      tags: [],
      earnablePyroxene: null,
      featuredUntil: "2026-04-10T00:00:00.000Z",
      recruitments: [
        {
          recruitmentType: "usual",
          pickup: true,
          rerun: false,
          since: "2026-03-31T02:00:00.000Z",
          until: "2026-04-07T02:00:00.000Z",
          studentName: "테스트 학생",
          student: null,
        },
      ],
      raidInfo: {
        raidType: "total_assault",
        boss: "hieronymus",
        name: "히에로니무스",
        seasonIndex: 1,
        terrain: "indoor",
        attackType: "mystic",
        defenseTypes: [{ defenseType: "heavy", difficulty: null }],
      },
    } as unknown as FutureContent;

    const normalized = normalizeFutureContentDates(cachedContent);

    expect(normalized.startAt).toBe("2026-03-31T02:00:00.000Z");
    expect(normalized.endAt).toBe("2026-04-06T19:00:00.000Z");
    expect(normalized.featuredUntil).toBe("2026-04-10T00:00:00.000Z");
    expect(normalized.recruitmentPeriod).toEqual({
      startAt: "2026-03-31T02:00:00.000Z",
      endAt: "2026-04-07T02:00:00.000Z",
    });
    expect(normalized.recruitments[0].since).toBe("2026-03-31T02:00:00.000Z");
    expect(normalized.recruitments[0].until).toBe("2026-04-07T02:00:00.000Z");
  });

  it("keeps cached future contents visible after normalization", () => {
    const now = "2026-04-05T00:00:00.000Z";
    const normalized = normalizeFutureContentDates({
      uid: "future-event",
      name: "미래 이벤트",
      startAt: "2026-04-07T02:00:00.000Z",
      endAt: "2026-04-21T02:00:00.000Z",
      endless: false,
      imageUrl: null,
      videos: [],
      contentType: "event",
      runType: "first",
      occurrence: null,
      contentUid: "event-1",
      recruitmentGroupUid: null,
      confirmed: true,
      isSpoiler: false,
      tags: [],
      earnablePyroxene: null,
      featuredUntil: null,
      recruitments: [],
    } as unknown as FutureContent);

    expect(normalized.endAt ? normalized.endAt > now : normalized.startAt > now).toBe(true);
  });
});

describe("toRecruitmentInfos", () => {
  const recruitments = [
    {
      recruitmentType: "usual",
      pickup: true,
      rerun: true,
      since: "2026-11-10T02:00:00.000Z",
      until: null,
      studentName: "학생C",
      student: { uid: "c" },
      recruitmentGroupUid: "shared-group",
    },
    {
      recruitmentType: "limited",
      pickup: true,
      rerun: false,
      since: "2026-11-17T02:00:00.000Z",
      until: "2026-11-24T02:00:00.000Z",
      studentName: "학생A",
      student: { uid: "a" },
      recruitmentGroupUid: null,
    },
  ] as unknown as Parameters<typeof toRecruitmentInfos>[0];

  it("keeps the order it is given", () => {
    expect(toRecruitmentInfos(recruitments).map((r) => r.student?.uid)).toEqual(["c", "a"]);
  });

  it("keeps each recruitment's BAQL group, null for a forecast", () => {
    expect(toRecruitmentInfos(recruitments).map((r) => r.recruitmentGroupUid)).toEqual(["shared-group", null]);
  });

  it("returns an empty list for a page without recruitments", () => {
    expect(toRecruitmentInfos([])).toEqual([]);
  });

  it("gives a featured student named only by name a provisional favorite key, a list key of its own, and no student", () => {
    const named = [
      {
        recruitmentType: "limited",
        pickup: true,
        rerun: false,
        since: "2026-12-09T02:00:00.000Z",
        until: "2026-12-23T02:00:00.000Z",
        studentName: "학생A",
        student: { uid: "a" },
        recruitmentGroupUid: "group",
      },
      {
        recruitmentType: "limited",
        pickup: true,
        rerun: false,
        since: "2026-12-09T02:00:00.000Z",
        until: "2026-12-23T02:00:00.000Z",
        studentName: "シミコ(マジカル)",
        student: null,
        nameKey: "featured-name gl_1 0 シミコ(マジカル)",
        recruitmentGroupUid: "group",
      },
    ] as unknown as Parameters<typeof toRecruitmentInfos>[0];

    expect(
      toRecruitmentInfos(named).map(({ favoriteKey, entryKey, student, rerun, studentName }) => ({
        favoriteKey,
        entryKey,
        student: student?.uid ?? null,
        rerun,
        studentName,
      })),
    ).toEqual([
      { favoriteKey: "a", entryKey: "a", student: "a", rerun: false, studentName: "학생A" },
      {
        favoriteKey: getProvisionalRecruitmentStudentKey("シミコ(マジカル)"),
        entryKey: "featured-name gl_1 0 シミコ(マジカル)",
        student: null,
        rerun: false,
        studentName: "シミコ(マジカル)",
      },
    ]);
  });
});

describe("futureRecruitmentList", () => {
  const FIRST = { startAt: "2026-11-17T02:00:00.000Z", endAt: "2026-11-24T02:00:00.000Z" };
  const SECOND = { startAt: "2026-11-24T02:00:00.000Z", endAt: "2026-12-01T02:00:00.000Z" };

  function shown(uid: string, rerun: boolean, dates: { startAt: string; endAt: string }, given = false) {
    return {
      recruitmentType: given ? "given" : "limited",
      pickup: true,
      rerun,
      since: dates.startAt,
      until: dates.endAt,
      studentName: uid,
      student: { uid },
    };
  }

  function forecast(rowId: number, dates: { startAt: string; endAt: string }, recruitments: unknown[]) {
    return { kind: "forecast", rowId, period: { ...dates, recruitmentType: "limited" }, recruitments };
  }

  function uidsOf(page: unknown): string[] {
    return futureRecruitmentList(page as PageRecruitment, null).map((r) => r.student?.uid ?? r.studentName);
  }

  it("lists 신규 before 복각, each with the run's handed-out students before the period's in the period's order", () => {
    const page = {
      timelineContentUid: "page",
      periods: [
        forecast(1, FIRST, [shown("new-a", false, FIRST), shown("rerun-b", true, FIRST), shown("new-c", false, FIRST)]),
      ],
      handedOut: [shown("given-new", false, FIRST, true), shown("given-rerun", true, FIRST, true)],
    };

    expect(uidsOf(page)).toEqual(["given-new", "new-a", "new-c", "given-rerun", "rerun-b"]);
  });

  it("sorts inside each period: a later period's 신규 stays below an earlier period's 복각", () => {
    const page = {
      timelineContentUid: "page",
      periods: [
        forecast(1, FIRST, [shown("first-rerun", true, FIRST), shown("first-new", false, FIRST)]),
        forecast(2, SECOND, [shown("second-rerun", true, SECOND), shown("second-new", false, SECOND)]),
      ],
      handedOut: [shown("given-rerun", true, FIRST, true)],
    };

    expect(uidsOf(page)).toEqual(["first-new", "given-rerun", "first-rerun", "second-new", "second-rerun"]);
  });

  it("lists a featured student named only by name among 신규, before 복각", () => {
    const named = (name: string) => ({
      recruitmentType: "limited",
      pickup: true,
      rerun: false,
      since: FIRST.startAt,
      until: FIRST.endAt,
      studentName: name,
      student: null,
      nameKey: `featured-name jp_1 0 ${name}`,
    });
    const page = {
      timelineContentUid: "page",
      periods: [
        forecast(1, FIRST, [
          shown("rerun-a", true, FIRST),
          named("name-b"),
          shown("new-c", false, FIRST),
          named("name-d"),
        ]),
      ],
      handedOut: [],
    };

    expect(uidsOf(page)).toEqual(["name-b", "new-c", "name-d", "rerun-a"]);
  });

  it("lists a run's handed-out students alone on a page without a period", () => {
    const page = {
      timelineContentUid: "page",
      periods: [],
      handedOut: [shown("given-rerun", true, FIRST, true), shown("given-new", false, FIRST, true)],
    };

    expect(uidsOf(page)).toEqual(["given-new", "given-rerun"]);
  });

  it("returns an empty list without a page", () => {
    expect(futureRecruitmentList(undefined, null)).toEqual([]);
  });
});
