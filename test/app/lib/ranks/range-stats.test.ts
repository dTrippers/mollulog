import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import protobuf from "protobufjs";
import { Defense } from "~/graphql/graphql";
import { fetchProtobuf } from "~/lib/ranks/base";
import { convertRangeStats, fetchRangeStats, RANGE_STATS_PROTO_SCHEMA } from "~/lib/ranks/range-stats";

jest.mock("~/lib/ranks/base", () => ({
  RANK_API_BASE_URL: "http://localhost:8080",
  createProtobufRootCache: jest.fn(() => jest.fn()),
  fetchProtobuf: jest.fn(),
}));

type RangeStatsResponse = Parameters<typeof convertRangeStats>[0];

describe("convertRangeStats", () => {
  it("converts student tier statistics into total tier buckets", () => {
    const result = convertRangeStats({
      sampleSize: 1000,
      partyCounts: [],
      studentUsage: [
        {
          studentUid: "10000",
          ownCount: 12,
          assistCount: 5,
          statistics: [
            { tier: 5, count: 7, assistCount: 2 },
            { tier: 5, weaponTier: 1, count: 3, assistCount: 1 },
            { tier: 5, weaponTier: 1, count: 2, assistCount: 2 },
          ],
        },
      ],
      oftenUsedParties: [],
    } satisfies RangeStatsResponse);

    expect(result.studentUsage[0]).toMatchObject({
      studentUid: "10000",
      ownCount: 12,
      assistCount: 5,
      slotsByTier: [
        { tier: 6, count: 5 },
        { tier: 5, count: 7 },
      ],
      assistsByTier: [
        { tier: 6, count: 3 },
        { tier: 5, count: 2 },
      ],
    });
  });

  it("keeps old range-stats responses compatible when tier statistics are missing", () => {
    const result = convertRangeStats({
      sampleSize: 1000,
      partyCounts: [],
      studentUsage: [{ studentUid: "10000", ownCount: 12, assistCount: 5 }],
      oftenUsedParties: [],
    } satisfies RangeStatsResponse);

    expect(result.studentUsage[0]).toMatchObject({
      studentUid: "10000",
      ownCount: 12,
      assistCount: 5,
      slotsByTier: [],
      assistsByTier: [],
    });
  });
});

describe("range-stats student form usage and impact", () => {
  const root = protobuf.parse(RANGE_STATS_PROTO_SCHEMA).root;
  const responseType = root.lookupType("range_stats.RangeStatsResponse");

  function fieldIds(typeName: string): Record<string, number> {
    return Object.fromEntries(Object.values(root.lookupType(typeName).fields).map((field) => [field.name, field.id]));
  }

  it("uses the backend's field numbers", () => {
    expect(fieldIds("range_stats.RangeStudentUsage")).toMatchObject({ formUsage: 5, impact: 6 });
    expect(fieldIds("range_stats.StudentFormUsage")).toEqual({ studentUid: 1, partyCount: 2, ratio: 3 });
    expect(fieldIds("range_stats.StudentImpact")).toEqual({
      medianClearTimeDiffSec: 1,
      avgPartyCountDiff: 2,
      withCount: 3,
      withoutCount: 4,
    });
  });

  it("decodes the new fields from protobuf into numbers", () => {
    const message = responseType.decode(
      responseType
        .encode(
          responseType.create({
            sampleSize: "10",
            studentUsage: [
              {
                studentUid: "10000",
                ownCount: "4",
                assistCount: "1",
                formUsage: [{ studentUid: "10000", partyCount: "3", ratio: 0.3 }],
                impact: { medianClearTimeDiffSec: -12.5, avgPartyCountDiff: -0.4, withCount: "5", withoutCount: "5" },
              },
            ],
            oftenUsedParties: [{ count: "3", maxRank: 1, maxScore: "100" }],
          }),
        )
        .finish(),
    );
    const result = convertRangeStats(
      responseType.toObject(message, { defaults: true, arrays: true, longs: String }) as RangeStatsResponse,
    );

    expect(result.studentUsage[0]).toMatchObject({
      formUsage: [{ studentUid: "10000", partyCount: 3, ratio: 0.3 }],
      impact: { medianClearTimeDiffSec: -12.5, avgPartyCountDiff: -0.4, withCount: 5, withoutCount: 5 },
    });
  });

  it("gives empty values when an older response has none of the new fields", () => {
    const result = convertRangeStats({
      sampleSize: 1,
      partyCounts: [],
      studentUsage: [{ studentUid: "10000", ownCount: 1, assistCount: 0 }],
      oftenUsedParties: [{ count: 1, maxRank: 1, maxScore: 1, parties: [] }],
    } satisfies RangeStatsResponse);

    expect(result.studentUsage[0]).toMatchObject({ formUsage: [], impact: null });
  });
});

describe("fetchRangeStats", () => {
  const fetchProtobufMock = fetchProtobuf as jest.MockedFunction<typeof fetchProtobuf>;

  function requestedParams(): URLSearchParams {
    const { url } = fetchProtobufMock.mock.calls.at(-1)?.[0] ?? { url: "" };
    return new URL(url).searchParams;
  }

  beforeEach(() => {
    fetchProtobufMock.mockReset();
    fetchProtobufMock.mockResolvedValue({ sampleSize: 0, partyCounts: [], studentUsage: [], oftenUsedParties: [] });
  });

  it("requests a difficulty band by difficulty without score bounds", async () => {
    await fetchRangeStats({
      raidType: "elimination",
      season: 38,
      defenseType: Defense.Heavy,
      difficulty: "insane",
      topParties: 5,
    });

    const params = requestedParams();
    expect(params.get("difficulty")).toBe("insane");
    expect(params.has("scoreGte")).toBe(false);
    expect(params.has("scoreLt")).toBe(false);
    expect(params.get("topParties")).toBe("5");
  });

  it("requests a score range without difficulty", async () => {
    await fetchRangeStats({
      raidType: "total_assault",
      season: 85,
      defenseType: Defense.Heavy,
      scoreGte: 100,
      scoreLt: 200,
      topParties: 20,
    });

    const params = requestedParams();
    expect(params.has("difficulty")).toBe(false);
    expect(params.get("scoreGte")).toBe("100");
    expect(params.get("scoreLt")).toBe("200");
  });
});
