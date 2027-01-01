import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { JP_TOTAL_ASSAULT_94, raidDetail } from "../../helpers/raid-season-fixtures";

const mockLoadRaidSeasonPage = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockFetchStudent = jest.fn<(uid: string) => Promise<unknown>>();
const mockFetchOverview = jest.fn<(params: unknown) => Promise<unknown>>();
const mockFetchDistribution = jest.fn<(params: unknown) => Promise<unknown>>();
const mockFetchRangeStats = jest.fn<(params: unknown) => Promise<unknown>>();
const mockLogError = jest.fn();
jest.mock("~/views/raid", () => ({ loadRaidSeasonPage: (...args: unknown[]) => mockLoadRaidSeasonPage(...args) }));
jest.mock("~/lib/ranks/stats", () => ({ fetchRaidStatisticsByStudent: (uid: string) => mockFetchStudent(uid) }));
jest.mock("~/lib/ranks/overview", () => ({ fetchRaidOverview: (params: unknown) => mockFetchOverview(params) }));
jest.mock("~/lib/ranks/clear-time-distribution", () => ({
  fetchClearTimeDistribution: (params: unknown) => mockFetchDistribution(params),
}));
jest.mock("~/lib/ranks/range-stats", () => ({ fetchRangeStats: (params: unknown) => mockFetchRangeStats(params) }));
const mockFetchRouteCached = jest.fn();
jest.mock("~/lib/cache", () => ({
  ...jest.requireActual<typeof import("~/lib/cache")>("~/lib/cache"),
  fetchRouteCached: (...args: unknown[]) => mockFetchRouteCached(...args),
}));
jest.mock("~/lib/observability.server", () => ({ getLogger: () => ({ error: mockLogError }) }));

import { loadCrawlerRaidStatistics, loadCrawlerStudentStatistics } from "~/views/crawler-statistics";

const GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36";

function options(userAgent: string, search = "") {
  const request = new Request(`https://mollulog.net/raids/total-assault/91${search}`, {
    headers: { "User-Agent": userAgent },
  });
  return { env: {} as Env, request };
}

function season(seasonIndex: number, jpSeasonIndex: number, startAt: string, primaryDefenseTypes: string[]) {
  return {
    ...raidDetail(JP_TOTAL_ASSAULT_94),
    uid: `raid-${seasonIndex}`,
    seasonIndex,
    startAt,
    defenseTypeSets: primaryDefenseTypes.map((type) => ({
      primaryDefenseType: type,
      defenseTypes: [type],
      difficulty: "torment",
    })),
    jpSchedule: { uid: `jp-${jpSeasonIndex}`, seasonIndex: jpSeasonIndex, startAt },
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockFetchRouteCached.mockImplementation((_env, _ctx, _key, load) => (load as () => Promise<unknown>)());
  const current = season(91, 94, "2026-12-01T02:00:00.000Z", ["light", "special"]);
  const previous = season(80, 83, "2026-03-01T02:00:00.000Z", ["special"]);
  mockLoadRaidSeasonPage.mockResolvedValue({ currentRaid: current, allRaids: [current, previous] });
  mockFetchStudent.mockResolvedValue(["student statistics"]);
  mockFetchOverview.mockResolvedValue("overview");
  mockFetchDistribution.mockResolvedValue("distribution");
  mockFetchRangeStats.mockImplementation(async (params) => `season ${(params as { season: number }).season}`);
});

describe("crawler statistics", () => {
  it("reads nothing for a visitor, whose browser reads the statistics itself", async () => {
    expect(await loadCrawlerStudentStatistics(options(CHROME), "10135")).toBeNull();
    expect(await loadCrawlerRaidStatistics(options(CHROME), "total-assault", 91)).toBeNull();
    expect(mockFetchStudent).not.toHaveBeenCalled();
    expect(mockLoadRaidSeasonPage).not.toHaveBeenCalled();
  });

  it("reads a crawler's student statistics", async () => {
    expect(await loadCrawlerStudentStatistics(options(GOOGLEBOT), "10135")).toEqual(["student statistics"]);
  });

  it("reads the first defense type by its season on the Japanese server", async () => {
    expect(await loadCrawlerRaidStatistics(options(GOOGLEBOT), "total-assault", 91)).toEqual({
      season: 94,
      defenseType: "light",
      overview: "overview",
      distribution: "distribution",
      seasonStats: "season 94",
      previousStats: null,
    });
    expect(mockFetchOverview).toHaveBeenCalledWith({ raidType: "total_assault", season: 94, defenseType: "light" });
  });

  it("reads the defense type in the address and its previous season", async () => {
    const statistics = await loadCrawlerRaidStatistics(options(GOOGLEBOT, "?defenseType=special"), "total-assault", 91);
    expect(statistics).toMatchObject({ defenseType: "special", seasonStats: "season 94", previousStats: "season 83" });
  });

  it("does not ask the ranks API for a raid type it does not have", async () => {
    expect(await loadCrawlerRaidStatistics(options(GOOGLEBOT), "unlimit", 30)).toBeNull();
    expect(mockLoadRaidSeasonPage).not.toHaveBeenCalled();
    expect(mockFetchOverview).not.toHaveBeenCalled();
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it("caches each statistic under its own season and defense type, and an empty one only for a short time", async () => {
    type CacheOptions = { freshTtl: (value: unknown) => number; maxStaleTtl: (value: unknown) => number };
    await loadCrawlerStudentStatistics(options(GOOGLEBOT), "10135");
    await loadCrawlerRaidStatistics(options(GOOGLEBOT, "?defenseType=special"), "total-assault", 91);
    const key = (read: string, season: number) =>
      `route::crawler-statistics::v1::defenseType=special::raidType=total_assault::read=${read}::season=${season}`;
    expect(mockFetchRouteCached.mock.calls.map((call) => call[2])).toEqual([
      "route::crawler-statistics::v1::read=student::studentUid=10135",
      key("overview", 94),
      key("distribution", 94),
      key("season", 94),
      key("season", 83),
    ]);

    const samples = [
      [[], ["student statistics"]],
      [{ clearLevels: {} }, { clearLevels: { torment: "1" } }],
      [{ totalCount: 0 }, { totalCount: 1 }],
      [{ sampleSize: 0 }, { sampleSize: 1 }],
    ];
    samples.forEach(([empty, present], index) => {
      const { freshTtl, maxStaleTtl } = mockFetchRouteCached.mock.calls[index][5] as CacheOptions;
      expect([freshTtl(empty), maxStaleTtl(empty)]).toEqual([600, 600]);
      expect([freshTtl(present), maxStaleTtl(present)]).toEqual([86_400, 604_800]);
    });
  });

  it("logs a failed read and keeps the page and the other statistics", async () => {
    mockFetchStudent.mockRejectedValue(new Error("ranks down"));
    mockFetchOverview.mockRejectedValue(new Error("ranks down"));
    expect(await loadCrawlerStudentStatistics(options(GOOGLEBOT), "10135")).toBeNull();
    expect(await loadCrawlerRaidStatistics(options(GOOGLEBOT), "total-assault", 91)).toMatchObject({
      overview: null,
      seasonStats: "season 94",
    });
    expect(mockLogError).toHaveBeenCalledTimes(2);
  });

  it("does not fail the page when its own read of the season fails", async () => {
    mockLoadRaidSeasonPage.mockRejectedValue(new Error("timeout"));
    expect(await loadCrawlerRaidStatistics(options(GOOGLEBOT), "total-assault", 91)).toBeNull();
    expect(mockLogError).toHaveBeenCalledTimes(1);
  });
});
