/** @jest-environment jsdom */
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { cleanup, renderHook, waitFor } from "@testing-library/react";

jest.mock("~/lib/ranks/ranks", () => ({
  fetchRanks: jest.fn(),
}));

import { Defense } from "~/graphql/graphql";
import { fetchRanks, type ParsedRaidRankDocument } from "~/lib/ranks/ranks";
import { useRaidRanks } from "~/routes/raids.$raidType.$seasonIndex._components/use-raid-ranks";

const mockedFetchRanks = jest.mocked(fetchRanks);

const apiFilter = {
  exactParties: [],
  includeStudents: [],
  excludeStudents: [],
  score: undefined,
  showUnrecruitedStudents: false,
};

function makePendingFetch() {
  let resolve!: (value: { totalCount: number; ranks: ParsedRaidRankDocument[] }) => void;
  let capturedSignal: AbortSignal | undefined;
  mockedFetchRanks.mockImplementationOnce(({ signal }) => {
    capturedSignal = signal;
    return new Promise((res, rej) => {
      resolve = res;
      signal?.addEventListener("abort", () => rej(signal.reason ?? new DOMException("Aborted", "AbortError")));
    });
  });
  return {
    get signal() {
      return capturedSignal;
    },
    resolve: (value: { totalCount: number; ranks: ParsedRaidRankDocument[] }) => resolve(value),
  };
}

describe("useRaidRanks request cancellation", () => {
  afterEach(() => {
    cleanup();
    jest.clearAllMocks();
  });

  it("aborts the in-flight request when the defense type changes, without showing an error", async () => {
    const first = makePendingFetch();
    const second = makePendingFetch();
    const { result, rerender } = renderHook(
      ({ defenseType }: { defenseType: Defense }) =>
        useRaidRanks({ raidType: "elimination", season: 36, defenseType, apiFilter, partyCount: null, page: 1 }),
      { initialProps: { defenseType: Defense.Light } },
    );

    await waitFor(() => expect(mockedFetchRanks).toHaveBeenCalledTimes(1));
    expect(first.signal?.aborted).toBe(false);

    rerender({ defenseType: Defense.Heavy });
    await waitFor(() => expect(mockedFetchRanks).toHaveBeenCalledTimes(2));
    expect(first.signal?.aborted).toBe(true);
    expect(second.signal?.aborted).toBe(false);

    second.resolve({ totalCount: 0, ranks: [] });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.data).toEqual({ totalCount: 0, ranks: [] });
  });

  it("passes the party count and aborts the request on unmount", async () => {
    const first = makePendingFetch();
    const { unmount } = renderHook(() =>
      useRaidRanks({
        raidType: "elimination",
        season: 36,
        defenseType: Defense.Light,
        apiFilter,
        partyCount: { gte: 4 },
        page: 2,
      }),
    );

    await waitFor(() => expect(mockedFetchRanks).toHaveBeenCalledTimes(1));
    expect(mockedFetchRanks.mock.calls[0][0]).toMatchObject({ partyCount: { gte: 4 }, page: 2 });
    unmount();
    expect(first.signal?.aborted).toBe(true);
  });
});
