import { describe, expect, it } from "@jest/globals";
import {
  aggregateStudentUsage,
  compactStudentCounts,
  formatClearShare,
  formatUsageRate,
  isInUsagePeriod,
  pickFeaturedSeason,
  platinumClearShares,
  type RaidPortalBattle,
  type RaidPortalSeason,
  raidPortalSeasonState,
  selectUsageColumns,
  sortUsageRows,
  usageHeatLevel,
} from "~/domain/raid-portal";

const NOW = "2026-12-13T11:00:00.000Z";

function season(
  overrides: Partial<RaidPortalSeason> & Pick<RaidPortalSeason, "raidType" | "seasonIndex" | "startAt">,
): RaidPortalSeason {
  return {
    key: `${overrides.raidType}:${overrides.seasonIndex}`,
    endAt: null,
    terrain: "indoor",
    bossUid: "binah",
    bossName: "비나",
    defenses: [{ defenseType: "heavy", difficulty: "lunatic" }],
    isForecast: false,
    ...overrides,
  };
}

function battle(
  seasonKey: string,
  defenseType: string,
  clears: number,
  studentCounts: Record<string, number>,
): RaidPortalBattle {
  return { seasonKey, defenseType, clearLevels: { lunatic: clears / 4, torment: (clears * 3) / 4 }, studentCounts };
}

describe("raid portal seasons", () => {
  const ended = season({
    raidType: "total_assault",
    seasonIndex: 87,
    startAt: "2026-11-01T02:00:00.000Z",
    endAt: "2026-11-08T02:00:00.000Z",
  });
  const running = season({
    raidType: "elimination",
    seasonIndex: 36,
    startAt: "2026-12-10T02:00:00.000Z",
    endAt: "2026-12-17T02:00:00.000Z",
  });
  const next = season({
    raidType: "total_assault",
    seasonIndex: 89,
    startAt: "2026-12-15T02:00:00.000Z",
    endAt: "2026-12-22T02:00:00.000Z",
  });
  const later = season({
    raidType: "total_assault",
    seasonIndex: 90,
    startAt: "2026-12-29T02:00:00.000Z",
    endAt: null,
    isForecast: true,
  });

  it("tells running, upcoming and ended seasons apart", () => {
    expect(raidPortalSeasonState(ended, NOW)).toBe("ended");
    expect(raidPortalSeasonState(running, NOW)).toBe("ongoing");
    expect(raidPortalSeasonState(next, NOW)).toBe("upcoming");
  });

  it("leads with the running season, else the nearest upcoming one", () => {
    expect(pickFeaturedSeason([later, next, running, ended], NOW)).toBe(running);
    expect(pickFeaturedSeason([later, next, ended], NOW)).toBe(next);
    expect(pickFeaturedSeason([ended], NOW)).toBeNull();
  });

  it("places seasons in a usage period by their start", () => {
    expect(isInUsagePeriod(next, "next", NOW)).toBe(true);
    expect(isInUsagePeriod(running, "next", NOW)).toBe(false);
    expect(isInUsagePeriod(running, "6m", NOW)).toBe(true);
    expect(
      isInUsagePeriod(
        season({ raidType: "total_assault", seasonIndex: 70, startAt: "2026-03-01T02:00:00.000Z" }),
        "6m",
        NOW,
      ),
    ).toBe(false);
    expect(
      isInUsagePeriod(
        season({ raidType: "total_assault", seasonIndex: 70, startAt: "2026-03-01T02:00:00.000Z" }),
        "1y",
        NOW,
      ),
    ).toBe(true);
  });
});

describe("platinum clear shares", () => {
  it("splits the clears of the battles together by difficulty", () => {
    expect(
      platinumClearShares([
        { clearLevels: { lunatic: 3030, torment: 16970 } },
        { clearLevels: { lunatic: 1000, torment: 18000, insane: 1000 } },
      ]),
    ).toEqual({ sampleSize: 40000, shares: { lunatic: 4030 / 40000, torment: 34970 / 40000, insane: 1000 / 40000 } });
  });

  it("has no shares without clears", () => {
    expect(platinumClearShares([])).toBeNull();
    expect(platinumClearShares([{ clearLevels: {} }])).toBeNull();
  });

  it("formats a share, with a dash for none", () => {
    expect(formatClearShare(0)).toBe("–");
    expect(formatClearShare(0.004)).toBe("<1%");
    expect(formatClearShare(0.1515)).toBe("15%");
  });
});

describe("student usage", () => {
  const total88 = season({
    raidType: "total_assault",
    seasonIndex: 88,
    startAt: "2026-11-20T02:00:00.000Z",
    endAt: "2026-11-27T02:00:00.000Z",
  });
  const elim35 = season({
    raidType: "elimination",
    seasonIndex: 35,
    startAt: "2026-10-20T02:00:00.000Z",
    endAt: "2026-10-27T02:00:00.000Z",
    defenses: [
      { defenseType: "special", difficulty: "lunatic" },
      { defenseType: "light", difficulty: "lunatic" },
    ],
  });
  const total89 = season({ raidType: "total_assault", seasonIndex: 89, startAt: "2026-12-15T02:00:00.000Z" });
  const seasons = [total89, total88, elim35];
  const battles = [
    battle(total88.key, "heavy", 100, { aru: 80, hina: 30 }),
    battle(elim35.key, "special", 100, { aru: 50, mika: 100 }),
    battle(elim35.key, "light", 100, { aru: 10 }),
    battle(total89.key, "heavy", 200, { hina: 200 }),
    { seasonKey: "total_assault:10", defenseType: "heavy", clearLevels: {}, studentCounts: { aru: 1 } },
  ];

  it("makes one column per season of the period, oldest first, with its battles in armor order", () => {
    const columns = selectUsageColumns(seasons, battles, { period: "1y", raidType: null, defenseType: null }, NOW);
    expect(
      columns.map((column) => [column.season.key, column.battles.map((item) => item.defenseType), column.sampleSize]),
    ).toEqual([
      ["elimination:35", ["light", "special"], 200],
      ["total_assault:88", ["heavy"], 100],
    ]);
    expect(
      selectUsageColumns(seasons, battles, { period: "next", raidType: null, defenseType: null }, NOW).map(
        (c) => c.season.key,
      ),
    ).toEqual(["total_assault:89"]);
  });

  it("filters the columns by type and by armor, and drops a season left without battles", () => {
    expect(
      selectUsageColumns(seasons, battles, { period: "1y", raidType: "elimination", defenseType: null }, NOW).map(
        (c) => c.season.key,
      ),
    ).toEqual(["elimination:35"]);
    const special = selectUsageColumns(seasons, battles, { period: "1y", raidType: null, defenseType: "special" }, NOW);
    expect(special.map((c) => [c.season.key, c.sampleSize])).toEqual([["elimination:35", 100]]);
  });

  it("rates a season over all its clears and averages over every column, counting a missing season as zero", () => {
    const columns = selectUsageColumns(seasons, battles, { period: "1y", raidType: null, defenseType: null }, NOW);
    const rows = aggregateStudentUsage(columns, { aru: "striker", hina: "striker", mika: "striker" }, null);
    const aru = rows.find((row) => row.studentUid === "aru");
    expect(aru?.bySeason["elimination:35"]).toEqual({
      rate: 60 / 200,
      byDefense: [
        { defenseType: "light", rate: 0.1 },
        { defenseType: "special", rate: 0.5 },
      ],
    });
    expect(aru?.average).toBeCloseTo((0.3 + 0.8) / 2);
    expect(aru?.usedSeasonCount).toBe(2);
    const hina = rows.find((row) => row.studentUid === "hina");
    expect(hina?.average).toBeCloseTo(0.3 / 2);
    expect(hina?.usedSeasonCount).toBe(1);
  });

  it("keeps only the students of the role", () => {
    const columns = selectUsageColumns(seasons, battles, { period: "1y", raidType: null, defenseType: null }, NOW);
    const rows = aggregateStudentUsage(columns, { aru: "striker", hina: "special", mika: "striker" }, "special");
    expect(rows.map((row) => row.studentUid)).toEqual(["hina"]);
  });

  it("leaves out usage of a student the list does not name", () => {
    const columns = selectUsageColumns(seasons, battles, { period: "1y", raidType: null, defenseType: null }, NOW);
    const rows = aggregateStudentUsage(columns, { aru: "striker", mika: "striker" }, null);
    expect(rows.map((row) => row.studentUid).sort()).toEqual(["aru", "mika"]);
  });

  it("sorts by the average, or by one season's rate", () => {
    const columns = selectUsageColumns(seasons, battles, { period: "1y", raidType: null, defenseType: null }, NOW);
    const rows = aggregateStudentUsage(columns, { aru: "striker", hina: "striker", mika: "striker" }, null);
    expect(sortUsageRows(rows, null).map((row) => row.studentUid)).toEqual(["aru", "mika", "hina"]);
    expect(sortUsageRows(rows, "total_assault:88").map((row) => row.studentUid)).toEqual(["aru", "hina", "mika"]);
    expect(sortUsageRows(rows, "elimination:35").map((row) => row.studentUid)).toEqual(["mika", "aru", "hina"]);
  });

  it("steps the heat and formats the rate", () => {
    expect([0.05, 0.15, 0.3, 0.5, 0.7, 0.9, 1.2].map(usageHeatLevel)).toEqual([0, 1, 2, 3, 4, 5, 5]);
    expect(formatUsageRate(0.003)).toBe("<1%");
    expect(formatUsageRate(0)).toBe("0%");
    expect(formatUsageRate(0.346)).toBe("35%");
  });

  it("keeps only the students at or over the stored share of a battle's clears", () => {
    expect(compactStudentCounts({ aru: 20, hina: 19, mika: 0 }, 20000)).toEqual({ aru: 20 });
    expect(compactStudentCounts({ aru: 20 }, 0)).toEqual({});
  });
});
