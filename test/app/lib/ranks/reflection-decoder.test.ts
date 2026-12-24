import { describe, expect, it } from "@jest/globals";
import protobuf from "protobufjs";
import { CLEAR_TIME_DISTRIBUTION_PROTO_SCHEMA } from "~/lib/ranks/clear-time-distribution";
import { OVERVIEW_PROTO_SCHEMA } from "~/lib/ranks/overview";
import { RANGE_STATS_PROTO_SCHEMA } from "~/lib/ranks/range-stats";
import { decodeByReflection } from "~/lib/ranks/reflection-decoder";
import { STATS_PROTO_SCHEMA } from "~/lib/ranks/stats";

const TO_OBJECT_OPTIONS = {
  longs: String,
  enums: String,
  bytes: String,
  defaults: true,
  arrays: true,
  objects: true,
  oneofs: true,
};

function expectSameAsToObject(schema: string, messageType: string, value: Record<string, unknown>) {
  const type = protobuf.parse(schema).root.lookupType(messageType);
  const bytes = type.encode(type.fromObject(value)).finish();
  const expected = type.toObject(type.decode(bytes), TO_OBJECT_OPTIONS);
  // A freshly parsed schema, as on the server, where nothing has compiled the types before.
  const untouched = protobuf.parse(schema).root.lookupType(messageType);
  expect(decodeByReflection(untouched, protobuf.Reader.create(bytes))).toEqual(expected);
}

const tierStatistics = [
  { tier: 5, weaponTier: 3, count: "9007199254740993", assistCount: 2 },
  { tier: 3, count: 0, assistCount: 0 },
];
const parties = [
  { students: [{ student: { uid: "10135", level: 90, tier: 5, weaponTier: 2, isAssist: true } }, { empty: {} }] },
];

describe("decodeByReflection", () => {
  it("decodes a raid overview as toObject does", () => {
    expectSameAsToObject(OVERVIEW_PROTO_SCHEMA, "overview.RaidOverviewResponse", {
      clearLevels: { lunatic: 1200, torment: "9007199254740993" },
      studentStats: [{ studentUid: "10135", statistics: tierStatistics }],
      oftenUsedParties: [{ count: 3, maxRank: 1, maxScore: 40000000, parties }],
      cutlines: [{ rank: 20000, score: 31000000, difficulty: "torment", kind: "rank" }],
    });
  });

  it("decodes range statistics as toObject does, with and without optional messages", () => {
    expectSameAsToObject(RANGE_STATS_PROTO_SCHEMA, "range_stats.RangeStatsResponse", {
      sampleSize: 20000,
      partyCounts: [{ partyCount: 1, entryCount: 1500 }],
      studentUsage: [
        {
          studentUid: "10135",
          ownCount: 10,
          assistCount: 3,
          statistics: tierStatistics,
          formUsage: [{ studentUid: "10135", partyCount: 4, ratio: 0.25 }],
          impact: { medianClearTimeDiffSec: -1.5, avgPartyCountDiff: 0.5, withCount: 5, withoutCount: 0 },
        },
        { studentUid: "10000" },
      ],
      oftenUsedParties: [{ count: 3, maxRank: 1, maxScore: 40000000, parties }],
    });
  });

  it("decodes student statistics as toObject does", () => {
    expectSameAsToObject(STATS_PROTO_SCHEMA, "stats.StudentStatisticsResponse", {
      students: [
        {
          studentUid: "10135",
          raid: { raidType: "total_assault", season: 87, defenseType: "light" },
          statistics: tierStatistics,
        },
      ],
    });
  });

  it("decodes packed counts of a clear time distribution as toObject does", () => {
    expectSameAsToObject(
      CLEAR_TIME_DISTRIBUTION_PROTO_SCHEMA,
      "clear_time_distribution.ClearTimeDistributionResponse",
      {
        axis: { minSec: 0, maxSec: 240, binWidthSec: 10, binCount: 24 },
        bands: [{ difficulty: "torment", scorePerSecond: 10, sampleCount: 20 }],
        series: [{ difficulty: "torment", counts: [0, 1, 300, -1] }],
        totalCount: 20,
        timeBudgetSec: 240,
      },
    );
  });

  it("decodes an empty response to its defaults", () => {
    expectSameAsToObject(OVERVIEW_PROTO_SCHEMA, "overview.RaidOverviewResponse", {});
  });
});
