import { describe, expect, it, jest } from "@jest/globals";
import { Defense } from "~/graphql/graphql";
import { fetchProtobuf } from "~/lib/ranks/base";
import { convertRawPartySlot, convertToTotalTier, fetchRanks } from "~/lib/ranks/ranks";

jest.mock("~/lib/ranks/base", () => ({
  RANK_API_BASE_URL: "http://localhost:8080",
  createProtobufRootCache: jest.fn(() => jest.fn()),
  fetchProtobuf: jest.fn(),
}));

const mockedFetchProtobuf = jest.mocked(fetchProtobuf);

describe("raid rank party conversion", () => {
  it("combines equipment and weapon tiers from a video party slot", () => {
    expect(
      convertRawPartySlot(
        {
          uid: "10085",
          level: 90,
          tier: 5,
          weaponTier: 4,
          isAssist: true,
        },
        2,
      ),
    ).toEqual({
      slotIndex: 2,
      tier: 9,
      level: 90,
      isAssist: true,
      studentUid: "10085",
    });
  });

  it("keeps an empty video party slot explicit", () => {
    expect(convertRawPartySlot(null, 4)).toEqual({
      slotIndex: 4,
      tier: null,
      level: null,
      isAssist: null,
      studentUid: null,
    });
  });

  it("keeps a valid starting skill order on a raw party slot", () => {
    expect(convertRawPartySlot({ uid: "10085", tier: 5, startingSkillOrder: 4 }, 0)).toMatchObject({
      startingSkillOrder: 4,
      studentUid: "10085",
    });
  });

  it("converts stored equipment and weapon tiers to the combined tier", () => {
    expect(convertToTotalTier(5, 3)).toBe(8);
  });

  it("sends exact parties in the rank request body", async () => {
    mockedFetchProtobuf.mockResolvedValue({ totalCount: 0, ranks: [] });

    await fetchRanks({
      raidType: "total_assault",
      season: 84,
      defenseType: Defense.Special,
      exactParties: [
        ["A", "B", "C", "D", "E", "F"],
        ["G", "H", "I", "J", "K", "L"],
      ],
      includeStudents: [],
      excludeStudents: [],
      perPage: 10,
      page: 1,
    });

    expect(mockedFetchProtobuf).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          perPage: 10,
          page: 1,
          includeStudents: [],
          excludeStudents: [],
          exactParties: [
            ["A", "B", "C", "D", "E", "F"],
            ["G", "H", "I", "J", "K", "L"],
          ],
        }),
      }),
    );
  });

  it("sends borrowable exclusions and the maximum borrowed slot count", async () => {
    mockedFetchProtobuf.mockResolvedValue({ totalCount: 0, ranks: [] });

    await fetchRanks({
      raidType: "total_assault",
      season: 84,
      defenseType: Defense.Special,
      includeStudents: [],
      excludeStudents: [{ uid: "10085", tiers: [], borrowable: true }],
      maxBorrowedSlots: 1,
      perPage: 10,
      page: 1,
    });

    expect(mockedFetchProtobuf).toHaveBeenCalledWith(
      expect.objectContaining({
        body: JSON.stringify({
          perPage: 10,
          page: 1,
          includeStudents: [],
          excludeStudents: [{ uid: "10085", tiers: [], borrowable: true }],
          maxBorrowedSlots: 1,
        }),
      }),
    );
  });

  it("sends a party count filter only when one is set", async () => {
    mockedFetchProtobuf.mockResolvedValue({ totalCount: 0, ranks: [] });
    const base = {
      raidType: "total_assault" as const,
      season: 84,
      defenseType: Defense.Special,
      includeStudents: [],
      excludeStudents: [],
      perPage: 10,
      page: 1,
    };

    await fetchRanks({ ...base, partyCount: { gte: 4 } });
    expect(JSON.parse(String(mockedFetchProtobuf.mock.calls.at(-1)?.[0].body)).partyCount).toEqual({ gte: 4 });

    await fetchRanks({ ...base, partyCount: { eq: 2 } });
    expect(JSON.parse(String(mockedFetchProtobuf.mock.calls.at(-1)?.[0].body)).partyCount).toEqual({ eq: 2 });

    await fetchRanks({ ...base, partyCount: {} });
    expect(JSON.parse(String(mockedFetchProtobuf.mock.calls.at(-1)?.[0].body))).not.toHaveProperty("partyCount");

    await fetchRanks(base);
    expect(JSON.parse(String(mockedFetchProtobuf.mock.calls.at(-1)?.[0].body))).not.toHaveProperty("partyCount");
  });

  it("forwards an AbortSignal to fetchProtobuf", async () => {
    mockedFetchProtobuf.mockResolvedValue({ totalCount: 0, ranks: [] });
    const controller = new AbortController();

    await fetchRanks({
      raidType: "elimination",
      season: 36,
      defenseType: Defense.Light,
      includeStudents: [],
      excludeStudents: [],
      perPage: 10,
      page: 1,
      signal: controller.signal,
    });

    expect(mockedFetchProtobuf).toHaveBeenCalledWith(
      expect.objectContaining({
        signal: controller.signal,
      }),
    );
  });
});
