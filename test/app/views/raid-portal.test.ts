import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fetchRaidBattleUsage } from "~/lib/ranks/raid-battle-usage";
import type { RaidScheduleListItem } from "~/models/raid";
import { getNumberedKoreanRaidSchedules } from "~/models/raid-season.server";
import { getVideoDateRange } from "~/models/raid-videos";
import { getRaidVideos } from "~/models/raid-videos.server";
import { getAllStudentsMap, getStudentForms } from "~/models/student";
import { getRaidPortalData } from "~/views/raid-portal";

jest.mock("~/lib/cache", () => ({
  cacheKey: (...parts: unknown[]) => parts.join(":"),
  cacheQuery: (query: unknown) => JSON.stringify(query),
  fetchLazySourceCached: (_env: unknown, _key: unknown, load: () => unknown) => load(),
  fetchRouteCached: (_env: unknown, _ctx: unknown, _key: unknown, load: () => unknown) => load(),
}));
jest.mock("~/lib/ranks/raid-battle-usage", () => ({ fetchRaidBattleUsage: jest.fn() }));
jest.mock("~/models/raid-season.server", () => ({ getNumberedKoreanRaidSchedules: jest.fn() }));
jest.mock("~/models/raid-videos", () => ({
  getVideoDateRange: jest.fn(),
  getRaidVideoParties: (video: { parties: unknown[] }) => video.parties,
}));
jest.mock("~/models/raid-videos.server", () => ({ getRaidVideos: jest.fn() }));
jest.mock("~/models/student", () => ({ getAllStudentsMap: jest.fn(), getStudentForms: jest.fn() }));

function schedule(seasonIndex: number, startAt: string, endAt: string, jpSeason: number): RaidScheduleListItem {
  return {
    uid: `raid-${seasonIndex}`,
    raidType: "total_assault",
    seasonIndex,
    startAt,
    endAt,
    terrain: "outdoor",
    raidBoss: { uid: "hod", name: "호드" },
    defenseTypeSets: [{ defenseTypes: ["heavy"], primaryDefenseType: "heavy", difficulty: "torment" }],
    jpSchedule: { uid: `jp-${jpSeason}`, seasonIndex: jpSeason, startAt: "2026-01-01T02:00:00.000Z" },
  } as unknown as RaidScheduleListItem;
}

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date("2026-12-20T00:00:00.000Z"));
});

afterEach(() => {
  jest.useRealTimers();
  jest.resetAllMocks();
});

describe("getRaidPortalData", () => {
  it("collects battle statistics for the last two years and the upcoming seasons, and leads with the running one", async () => {
    jest.mocked(getNumberedKoreanRaidSchedules).mockResolvedValue([
      // Older than two years: listed, but without statistics.
      schedule(60, "2024-11-01T02:00:00.000Z", "2024-11-08T02:00:00.000Z", 70),
      schedule(91, "2026-12-15T02:00:00.000Z", "2026-12-22T02:00:00.000Z", 101),
      schedule(92, "2027-01-15T02:00:00.000Z", "2027-01-22T02:00:00.000Z", 102),
    ]);
    jest.mocked(getAllStudentsMap).mockResolvedValue({
      s1: { name: "학생 1", role: "striker" },
    } as never);
    jest.mocked(getStudentForms).mockResolvedValue({
      "s1-other": { name: "학생 1 다른 모습", role: "special", primaryUid: "s1" },
    } as never);
    jest.mocked(fetchRaidBattleUsage).mockImplementation(async ({ season }) => ({
      clearLevels: { torment: 100 },
      studentCounts: { [season === 101 ? "s1" : "s1-other"]: 50 },
    }));
    jest.mocked(getVideoDateRange).mockResolvedValue({ from: "2026-12-15", to: "2026-12-22" } as never);
    jest.mocked(getRaidVideos).mockResolvedValue({
      videos: [
        { uid: "with-party", parties: [{ slots: [{ studentUid: "s1" }] }] },
        { uid: "bare", parties: [] },
      ],
    } as never);

    const data = await getRaidPortalData({} as Env);

    expect(data.seasons.map((season) => season.seasonIndex)).toEqual([92, 91, 60]);
    expect(data.featuredSeasonKey).toBe("total_assault:91");
    expect(data.battles).toEqual([
      { seasonKey: "total_assault:91", defenseType: "heavy", clearLevels: { torment: 100 }, studentCounts: { s1: 50 } },
      {
        seasonKey: "total_assault:92",
        defenseType: "heavy",
        clearLevels: { torment: 100 },
        studentCounts: { "s1-other": 50 },
      },
    ]);
    expect(data.battleStatus).toBe("ready");
    expect(data.featuredVideos).toEqual({
      videos: [expect.objectContaining({ uid: "with-party" })],
      status: "ready",
    });
    expect(data.students).toEqual({
      s1: { name: "학생 1", role: "striker", representative: true },
      "s1-other": { name: "학생 1 다른 모습", role: "special", representative: false },
    });
  });
});
