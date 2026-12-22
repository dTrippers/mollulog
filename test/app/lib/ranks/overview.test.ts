import { afterEach, describe, expect, it, jest } from "@jest/globals";
import protobuf from "protobufjs";
import { Defense } from "~/graphql/graphql";
import { convertRaidOverview, fetchRaidOverview, OVERVIEW_PROTO_SCHEMA } from "~/lib/ranks/overview";

const responseType = protobuf.parse(OVERVIEW_PROTO_SCHEMA).root.lookupType("overview.RaidOverviewResponse");

function mockOverviewResponse(payload: Record<string, unknown>) {
  const bytes = Uint8Array.from(responseType.encode(responseType.create(payload)).finish());
  jest.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), {
      headers: { "Content-Type": "application/x-protobuf" },
    }),
  );
}

describe("raid overview cutlines", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("uses the backend's field numbers for the cutlines", () => {
    expect(responseType.fields.cutlines.id).toBe(5);
    const cutline = responseType.root.lookupType("overview.RankCutline");
    expect(Object.fromEntries(Object.values(cutline.fields).map((field) => [field.name, field.id]))).toEqual({
      rank: 1,
      score: 2,
      difficulty: 3,
      kind: 4,
    });
  });

  it("decodes the cutlines with 64-bit scores as numbers", async () => {
    mockOverviewResponse({
      clearLevels: { lunatic: "120" },
      cutlines: [
        { rank: 1, score: "53123456", difficulty: "lunatic", kind: "rank" },
        { rank: 3030, score: "44100000", difficulty: "lunatic", kind: "difficulty_boundary" },
      ],
    });

    const overview = await fetchRaidOverview({ raidType: "total_assault", season: 84, defenseType: Defense.Special });

    expect(overview.cutlines).toEqual([
      { rank: 1, score: 53123456, difficulty: "lunatic", kind: "rank" },
      { rank: 3030, score: 44100000, difficulty: "lunatic", kind: "difficulty_boundary" },
    ]);
    expect(overview.clearLevels).toEqual({ lunatic: "120" });
  });

  it("gives an empty list when an older response has no cutlines", async () => {
    mockOverviewResponse({ clearLevels: { torment: "10" } });

    const overview = await fetchRaidOverview({ raidType: "total_assault", season: 84, defenseType: Defense.Special });

    expect(overview.cutlines).toEqual([]);
  });

  it("leaves out a cutline of an unknown kind or without a rank", () => {
    const overview = convertRaidOverview({
      clearLevels: {},
      studentStats: [],
      oftenUsedParties: [],
      cutlines: [
        { rank: 100, score: "1", difficulty: "lunatic", kind: "estimate" },
        { rank: 0, score: "2", difficulty: "lunatic", kind: "rank" },
        { rank: 20000, score: "3", difficulty: "insane", kind: "platinum_cut" },
      ],
    });

    expect(overview.cutlines).toEqual([{ rank: 20000, score: 3, difficulty: "insane", kind: "platinum_cut" }]);
  });
});
