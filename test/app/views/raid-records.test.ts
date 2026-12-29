import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { matchesRaidBossName } from "~/components/v2/features/raid-records/RaidSeasonSelect";
import type { RaidRecord } from "~/domain/raid-record";
import { Terrain } from "~/graphql/graphql";
import { getTranslatedRaidBossNames } from "~/models/raid";
import { getRaidRecordSeasons, listRaidRecords, type RaidRecordSeason } from "~/models/raid-record";
import { loadRaidRecordList, loadRaidRecordTable, toRaidRecordRowView } from "~/views/raid-records";

jest.mock("~/models/raid-record", () => ({
  getRaidRecordRecruitedSnapshots: jest.fn(),
  getRaidRecordSeasons: jest.fn(),
  listRaidRecords: jest.fn(),
}));
jest.mock("~/models/raid-season.server", () => ({ findNumberedForecastRaidSeason: jest.fn() }));
jest.mock("~/models/student", () => ({ getAllStudents: jest.fn() }));
jest.mock("~/models/raid", () => ({ getTranslatedRaidBossNames: jest.fn() }));

const mockedListRaidRecords = jest.mocked(listRaidRecords);
const mockedGetRaidRecordSeasons = jest.mocked(getRaidRecordSeasons);
const env = {} as Env;
const NOW = "2026-12-20T00:00:00.000Z";

function season(
  raidType: RaidRecordSeason["raidType"],
  seasonIndex: number,
  startAt: string,
  endAt: string,
): RaidRecordSeason {
  return {
    server: "kr",
    raidType,
    seasonIndex,
    boss: { uid: "hod", name: "호드" },
    terrain: Terrain.Outdoor,
    startAt,
    endAt,
    displayDefenseTypes: ["heavy"],
    scoreDefenseTypes: [{ defenseType: "heavy", maxDifficulty: "torment" }],
    counterpartSeasonIndex: null,
    rankConfirmAt: "2026-12-01T15:00:00.000Z",
  };
}

function record(overrides: Partial<RaidRecord> = {}): RaidRecord {
  return {
    uid: "record-90",
    userId: 1,
    server: "kr",
    raidType: "total_assault",
    seasonIndex: 90,
    scoreMode: "defense_type",
    scores: [{ defenseType: "heavy", score: 40_000_000 }],
    totalScore: null,
    rank: 1_234,
    rankRecordedAt: "2026-11-30T00:00:00.000Z",
    memo: "",
    parties: [],
    createdAt: "2026-11-30T00:00:00.000Z",
    updatedAt: "2026-11-30T00:00:00.000Z",
    ...overrides,
  };
}

const ended89 = season("total_assault", 89, "2026-10-01T02:00:00.000Z", "2026-10-08T02:00:00.000Z");
const ended90 = season("total_assault", 90, "2026-11-24T02:00:00.000Z", "2026-12-01T02:00:00.000Z");
const ongoing91 = season("total_assault", 91, "2026-12-15T02:00:00.000Z", "2026-12-22T02:00:00.000Z");
const upcoming92 = season("total_assault", 92, "2027-01-15T02:00:00.000Z", "2027-01-22T02:00:00.000Z");
const elimination19 = season("elimination", 19, "2026-09-01T02:00:00.000Z", "2026-09-08T02:00:00.000Z");
const elimination20 = season("elimination", 20, "2026-11-01T02:00:00.000Z", "2026-11-08T02:00:00.000Z");

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date(NOW));
  mockedGetRaidRecordSeasons.mockResolvedValue([ended89, ended90, ongoing91, upcoming92, elimination19, elimination20]);
});

afterEach(() => {
  jest.useRealTimers();
  jest.resetAllMocks();
});

describe("toRaidRecordRowView", () => {
  it("shows each score's difficulty and clear time, and offers to confirm a rank entered before the season's end", () => {
    expect(toRaidRecordRowView(record(), ended90, NOW)).toMatchObject({
      uid: "record-90",
      scores: [{ defenseType: "heavy", score: 40_000_000, difficulty: "torment", clearTimeMs: 145_000 }],
      totalScore: 40_000_000,
      rank: 1_234,
      rankStatus: "provisional",
      canConfirmRank: true,
    });
    expect(toRaidRecordRowView(record(), ended90, "2026-12-01T00:00:00.000Z")?.canConfirmRank).toBe(false);
    expect(toRaidRecordRowView(record({ scores: [] }), ended90, NOW)?.scores).toEqual([
      { defenseType: "heavy", score: null, difficulty: null, clearTimeMs: null },
    ]);
  });

  it("gives no row for a score of a defense type the season does not list", () => {
    expect(toRaidRecordRowView(record({ scores: [{ defenseType: "light", score: 1 }] }), ended90, NOW)).toBeNull();
  });
});

describe("loadRaidRecordList", () => {
  beforeEach(() => {
    mockedListRaidRecords.mockResolvedValue([
      record(),
      record({ uid: "record-unlisted", raidType: "elimination", seasonIndex: 99 }),
      record({ uid: "record-jp", server: "jp", seasonIndex: 89 }),
    ]);
  });

  it("lists the server's records and sets apart the one whose season is not listed", async () => {
    const view = await loadRaidRecordList(env, 1, "kr", null);

    expect(view.counts).toEqual({ all: 2, total_assault: 1, elimination: 1 });
    expect(view.rows.map((row) => row.uid)).toEqual(["record-90"]);
    expect(view.unavailableRecords).toEqual([{ uid: "record-unlisted", seasonIndex: 99 }]);
  });

  it.each([
    // 총력전 89 and 대결전 19 and 20 ended without a record; the running and upcoming seasons do not count.
    [null, 3],
    ["total_assault", 1],
    ["elimination", 2],
  ] as const)("counts the ended seasons without a record (%s)", async (raidType, count) => {
    expect((await loadRaidRecordList(env, 1, "kr", raidType)).unrecordedPastSeasonCount).toBe(count);
  });
});

describe("boss names on the English site", () => {
  beforeEach(() => {
    mockedListRaidRecords.mockResolvedValue([record()]);
  });

  it("shows the English name and keeps the Japanese and Korean ones for search", async () => {
    jest.mocked(getTranslatedRaidBossNames).mockResolvedValue([{ uid: "hod", name: "Hod", japaneseName: "ホド" }]);

    const view = await loadRaidRecordList(env, 1, "kr", null, undefined, "en");

    expect(view.rows[0].season.boss).toEqual({ uid: "hod", name: "Hod", searchNames: ["ホド", "호드"] });
    expect(view.namesUnavailable).toBe(false);
    for (const query of ["hod", "ホド", "호드"]) {
      expect(matchesRaidBossName(view.rows[0].season.boss, query)).toBe(true);
    }
  });

  it("says that the names could not be read and still finds the boss by its Korean one", async () => {
    jest.mocked(getTranslatedRaidBossNames).mockRejectedValue(new Error("failed"));

    const view = await loadRaidRecordList(env, 1, "kr", null, undefined, "en");

    expect(view.rows[0].season.boss).toEqual({ uid: "hod", name: "Name unavailable", searchNames: ["호드"] });
    expect(view.namesUnavailable).toBe(true);
  });

  it("leaves the season as it is on a Korean page", async () => {
    const view = await loadRaidRecordList(env, 1, "kr", null);

    expect(view.rows[0].season.boss).toEqual({ uid: "hod", name: "호드" });
  });
});

describe("loadRaidRecordTable", () => {
  it("has a row for every started season of the raid type, newest first", async () => {
    mockedListRaidRecords.mockResolvedValue([
      record(),
      record({ uid: "record-89", seasonIndex: 89, scores: [{ defenseType: "light", score: 1 }] }),
      record({ uid: "record-jp", server: "jp", seasonIndex: 91 }),
    ]);

    const view = await loadRaidRecordTable(env, 1, "kr", "total_assault");

    expect(view.rows.map((row) => [row.season.seasonIndex, row.record?.uid ?? null, row.unavailableRecordUid])).toEqual(
      [
        [91, null, null],
        [90, "record-90", null],
        [89, null, "record-89"],
      ],
    );
    expect(view.rows[1].record).toEqual({
      uid: "record-90",
      scoreMode: "defense_type",
      scores: [{ defenseType: "heavy", score: 40_000_000 }],
      totalScore: null,
      rank: 1_234,
      rankStatus: "provisional",
      updatedAt: "2026-11-30T00:00:00.000Z",
    });
  });
});
