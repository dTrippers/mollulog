import { describe, expect, it } from "@jest/globals";
import {
  buildReleaseOrder,
  buildStoryOrder,
  countRecruitedClubStudents,
  firstRegionRelease,
  formatEpisodeCount,
  formatEpisodeRange,
  formatGroupStoryUnlockClub,
  getGroupStoryUnlockStatus,
  getStoryScreen,
  isUpcomingRelease,
  parseMainStoryView,
  sortByReleaseDate,
  sortClubStudents,
} from "~/domain/story";
import type { MainStoryPart, MainStoryVolume } from "~/models/main-story";

function part(uid: string, name: string | null, sortOrder: number, releasedAt: string | null): MainStoryPart {
  return {
    uid,
    name,
    episodeStart: 1,
    episodeEnd: 10,
    sortOrder,
    koreanRelease: releasedAt ? { kind: "confirmed", releasedAt } : null,
  };
}

const volumes: MainStoryVolume[] = [
  {
    uid: "s2-v1",
    label: "Vol.1",
    name: "불꽃과 그림자 편",
    season: 2,
    sortOrder: 2,
    chapters: [
      {
        uid: "s2-v1-c1",
        name: "게헨나를 다시 위대하게!",
        chapterNumber: 1,
        parts: [part("s2-v1-1", null, 1, "2026-11-10T02:00:00.000Z")],
      },
    ],
  },
  {
    uid: "s2-v0",
    label: "0.",
    name: "총학생회 편",
    season: 2,
    sortOrder: 1,
    chapters: [
      {
        uid: "s2-v0-c1",
        name: "살구꽃이 피는 어느 봄날에",
        chapterNumber: 1,
        parts: [part("s2-v0-1", null, 1, "2026-08-18T02:00:00.000Z")],
      },
    ],
  },
  {
    uid: "s1-final",
    label: "Final.",
    name: "그리고 모든 기적이 시작되는 곳 편",
    season: 1,
    sortOrder: 9,
    chapters: [
      {
        uid: "s1-final-c4",
        name: "프레나파테스 결전",
        chapterNumber: 4,
        parts: [
          part("s1-final-4-2", "후일담 1", 2, "2023-10-03T02:00:00.000Z"),
          part("s1-final-4-1", null, 1, "2023-09-05T02:00:00.000Z"),
        ],
      },
      {
        uid: "s1-final-c1",
        name: "샬레 탈환 작전",
        chapterNumber: 1,
        parts: [part("s1-final-1", null, 1, "2023-07-21T02:00:00.000Z")],
      },
    ],
  },
  {
    uid: "s2-ex",
    label: "Ex.",
    name: "로어추적 편",
    season: 2,
    sortOrder: 3,
    chapters: [
      {
        uid: "s2-ex-c1",
        name: "정오의 아지랑이",
        chapterNumber: 1,
        parts: [part("s2-ex-1", null, 1, "2026-08-18T02:00:00.000Z")],
      },
      { uid: "s2-ex-c9", name: "날짜 없는 장", chapterNumber: 9, parts: [part("s2-ex-9", "전편", 1, null)] },
    ],
  },
];

describe("story screens", () => {
  it("reads the screen from the pathname", () => {
    expect(getStoryScreen("/story/main")).toBe("main");
    expect(getStoryScreen("/story/mini/")).toBe("mini");
    expect(getStoryScreen("/story/Group")).toBe("group");
    expect(getStoryScreen("/story/group")).toBe("group");
    expect(getStoryScreen("/story")).toBeNull();
  });

  it("opens the main story in story order unless the URL asks for the release order", () => {
    expect(parseMainStoryView(null)).toBe("story");
    expect(parseMainStoryView("release")).toBe("release");
    expect(parseMainStoryView("other")).toBe("story");
  });
});

describe("dates", () => {
  it("takes the earliest release of the region", () => {
    expect(
      firstRegionRelease([
        { region: "jp", releasedAt: "2024-01-01T00:00:00.000Z" },
        { region: "gl", releasedAt: "2025-06-03T02:00:00.000Z" },
        { region: "gl", releasedAt: "2025-05-01T02:00:00.000Z" },
      ]),
    ).toBe("2025-05-01T02:00:00.000Z");
    expect(firstRegionRelease([{ region: "jp", releasedAt: "2024-01-01T00:00:00.000Z" }])).toBeNull();
  });

  it("orders by date, oldest first, keeps the given order on a tie, and puts undated items last", () => {
    const items = [
      { id: "undated-a", date: null },
      { id: "late", date: "2026-09-08T02:00:00.000Z" },
      { id: "same-1", date: "2025-06-03T02:00:00.000Z" },
      { id: "undated-b", date: null },
      { id: "same-2", date: "2025-06-03T02:00:00.000Z" },
    ];
    expect(sortByReleaseDate(items, (item) => item.date).map((item) => item.id)).toEqual([
      "same-1",
      "same-2",
      "late",
      "undated-a",
      "undated-b",
    ]);
  });

  it("marks a date after now as upcoming, and no date as not a date", () => {
    const now = "2026-12-04T00:00:00.000Z";
    expect(isUpcomingRelease("2026-12-29T02:00:00.000Z", now)).toBe(true);
    expect(isUpcomingRelease("2026-11-17T02:00:00.000Z", now)).toBe(false);
    expect(isUpcomingRelease(now, now)).toBe(false);
    expect(isUpcomingRelease(null, now)).toBe(false);
  });
});

describe("episodes", () => {
  it("writes a range, or one episode", () => {
    expect(formatEpisodeRange(1, 20)).toBe("1~20화");
    expect(formatEpisodeRange(11, 11)).toBe("11화");
    expect(formatEpisodeRange(null, null)).toBeNull();
    expect(formatEpisodeCount(1)).toBe("1화");
    expect(formatEpisodeCount(4)).toBe("1~4화");
    expect(formatEpisodeCount(0)).toBeNull();
  });
});

describe("story order", () => {
  it("groups by season and volume order, and folds a chapter of one unnamed part into the chapter row", () => {
    const seasons = buildStoryOrder(volumes);
    expect(seasons.map((season) => [season.season, season.volumes.map((volume) => volume.title)])).toEqual([
      [1, ["Final. 그리고 모든 기적이 시작되는 곳 편"]],
      [2, ["0. 총학생회 편", "Vol.1 불꽃과 그림자 편", "Ex. 로어추적 편"]],
    ]);
    const final = seasons[0]?.volumes[0];
    expect(final?.rows.map((row) => [row.kind, row.kind === "part" ? row.part.uid : row.key])).toEqual([
      ["chapter-part", "s1-final-c1"],
      ["chapter", "s1-final-c4"],
      // The unnamed first part of a split chapter keeps its own row.
      ["part", "s1-final-4-1"],
      ["part", "s1-final-4-2"],
    ]);
    expect(final?.rows[0]).toMatchObject({ chapterTitle: "제1장 샬레 탈환 작전" });
  });

  it("keeps a chapter heading over a chapter of one named part", () => {
    const ex = buildStoryOrder(volumes)[1]?.volumes[2];
    expect(ex?.rows.map((row) => row.kind)).toEqual(["chapter-part", "chapter", "part"]);
  });
});

describe("release order", () => {
  it("groups the parts by year, keeps the story order on one date, and puts undated parts last", () => {
    const years = buildReleaseOrder(volumes, "Asia/Seoul");
    expect(years.map((group) => group.year)).toEqual([2023, 2026, null]);
    expect(years[1]?.rows.map((row) => [row.volumeTitle, row.chapterTitle])).toEqual([
      ["2부 0. 총학생회 편", "제1장 살구꽃이 피는 어느 봄날에"],
      ["2부 Ex. 로어추적 편", "제1장 정오의 아지랑이"],
      ["2부 Vol.1 불꽃과 그림자 편", "제1장 게헨나를 다시 위대하게!"],
    ]);
    expect(years[0]?.rows.map((row) => row.partName)).toEqual([null, null, "후일담 1"]);
    expect(years[2]?.rows).toEqual([
      {
        key: "s2-ex-9",
        volumeTitle: "2부 Ex. 로어추적 편",
        chapterTitle: "제9장 날짜 없는 장",
        partName: "전편",
        releasedAt: null,
      },
    ]);
  });

  it("places a date in the year of the display time zone", () => {
    const newYear: MainStoryVolume[] = [
      {
        uid: "v",
        label: "Vol.1",
        name: "편",
        season: 1,
        sortOrder: 1,
        chapters: [{ uid: "c", name: "장", chapterNumber: 1, parts: [part("p", null, 1, "2025-12-31T16:00:00.000Z")] }],
      },
    ];
    expect(buildReleaseOrder(newYear, "Asia/Seoul")[0]?.year).toBe(2026);
    expect(buildReleaseOrder(newYear, "UTC")[0]?.year).toBe(2025);
  });
});

describe("group story unlock condition", () => {
  it("names the club only when it is not the story's own name", () => {
    expect(formatGroupStoryUnlockClub("미식연구회", "미식연구회")).toBe("동아리");
    expect(formatGroupStoryUnlockClub("오컬트 연구회", "오컬연 (4동 404호)")).toBe("오컬연 (4동 404호)");
    expect(formatGroupStoryUnlockClub("이름", null)).toBe("동아리");
  });

  it("is met at the required count and short by the difference below it", () => {
    expect(getGroupStoryUnlockStatus(3, 3)).toEqual({ kind: "met" });
    expect(getGroupStoryUnlockStatus(1, 4)).toEqual({ kind: "met" });
    expect(getGroupStoryUnlockStatus(4, 2)).toEqual({ kind: "short", missing: 2 });
    expect(getGroupStoryUnlockStatus(1, 0)).toEqual({ kind: "short", missing: 1 });
  });

  it("counts each recruited student entry, an alternate version as its own", () => {
    expect(
      countRecruitedClubStudents([
        { recruited: true }, // 호시노
        { recruited: true }, // 호시노(수영복)
        { recruited: false },
        { recruited: null },
      ]),
    ).toBe(2);
  });

  it("orders the club students by name, so the versions of one student sit together", () => {
    expect(
      sortClubStudents([{ name: "하루나" }, { name: "아카리(새해)" }, { name: "이즈미" }, { name: "아카리" }]).map(
        (student) => student.name,
      ),
    ).toEqual(["아카리", "아카리(새해)", "이즈미", "하루나"]);
  });
});
