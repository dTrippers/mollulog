import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import protobuf from "protobufjs";
import { Defense } from "~/graphql/graphql";
import { fetchProtobufBytes } from "~/lib/ranks/base";
import {
  decodeRaidOverviewClearLevels,
  decodeRaidStatsStudentCounts,
  fetchRaidBattleUsage,
} from "~/lib/ranks/raid-battle-usage";

jest.mock("~/lib/ranks/base", () => ({
  RANK_API_BASE_URL: "https://ranks.baql.net",
  createProtobufRootCache: jest.fn(() => jest.fn()),
  fetchProtobuf: jest.fn(),
  fetchProtobufBytes: jest.fn(),
}));

const mockedFetchProtobufBytes = fetchProtobufBytes as jest.MockedFunction<typeof fetchProtobufBytes>;

function encodeTier(count: number, assistCount: number) {
  return protobuf.Writer.create().uint32(8).int32(3).uint32(24).int64(count).uint32(32).int64(assistCount).finish();
}

function encodeStudent(studentUid: string, tiers: Uint8Array[]) {
  const writer = protobuf.Writer.create().uint32(10).string(studentUid);
  for (const tier of tiers) {
    writer.uint32(18).bytes(tier);
  }
  return writer.finish();
}

function encodeStats(students: Uint8Array[]) {
  const writer = protobuf.Writer.create();
  for (const student of students) {
    writer.uint32(10).bytes(student);
  }
  return writer.finish();
}

function encodeClearLevel(difficulty: string, count: number) {
  return protobuf.Writer.create().uint32(10).string(difficulty).uint32(16).int64(count).finish();
}

function encodeOverview(clearLevels: Uint8Array[], extra?: Uint8Array) {
  const writer = protobuf.Writer.create();
  for (const clearLevel of clearLevels) {
    writer.uint32(10).bytes(clearLevel);
  }
  if (extra) {
    writer.uint32(18).bytes(extra);
  }
  return writer.finish();
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe("raid battle usage", () => {
  beforeEach(() => {
    mockedFetchProtobufBytes.mockReset();
  });

  it("decodes platinum clears by difficulty and skips other overview fields", () => {
    const bytes = encodeOverview(
      [encodeClearLevel("torment", 16970), encodeClearLevel("lunatic", 3030), encodeClearLevel("insane", 0)],
      encodeStudent("10001", [encodeTier(1, 0)]),
    );

    expect(decodeRaidOverviewClearLevels(toArrayBuffer(bytes))).toEqual({ torment: 16970, lunatic: 3030, insane: 0 });
  });

  it("sums own and assist slots over every tier of a student", () => {
    const bytes = encodeStats([
      encodeStudent("10001", [encodeTier(10, 2), encodeTier(3, 1)]),
      encodeStudent("20001", [encodeTier(7, 0)]),
      encodeStudent("30001", [encodeTier(0, 0)]),
    ]);

    expect(decodeRaidStatsStudentCounts(toArrayBuffer(bytes))).toEqual({ "10001": 16, "20001": 7 });
  });

  it("returns no clears and no students for an empty response", () => {
    expect(decodeRaidOverviewClearLevels(new ArrayBuffer(0))).toEqual({});
    expect(decodeRaidStatsStudentCounts(new ArrayBuffer(0))).toEqual({});
  });

  it("fetches the overview and the stats of one battle", async () => {
    mockedFetchProtobufBytes.mockImplementation(async ({ url }) =>
      toArrayBuffer(
        url.includes("/v1/overview")
          ? encodeOverview([encodeClearLevel("lunatic", 5)])
          : encodeStats([encodeStudent("10001", [encodeTier(4, 1)])]),
      ),
    );

    await expect(
      fetchRaidBattleUsage({ raidType: "total_assault", season: 92, defenseType: Defense.Special }),
    ).resolves.toEqual({
      clearLevels: { lunatic: 5 },
      studentCounts: { "10001": 5 },
    });
    expect(mockedFetchProtobufBytes.mock.calls.map(([options]) => options.url).sort()).toEqual([
      "https://ranks.baql.net/v1/overview?raidType=total_assault&season=92&defenseType=special",
      "https://ranks.baql.net/v1/stats?raidType=total_assault&season=92&defenseType=special",
    ]);
  });
});
