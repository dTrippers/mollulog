/** @jest-environment jsdom */
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { cleanup, render, waitFor } from "@testing-library/react";

jest.mock("react-router", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  return {
    Link: ({ to, children, ...props }: { to: string; children: React.ReactNode }) =>
      React.createElement("a", { ...props, href: to }, children),
  };
});

jest.mock("~/lib/ranks/ranks", () => ({
  convertTier: (totalTier: number) => (totalTier <= 5 ? { tier: totalTier } : { tier: 5, weaponTier: totalTier - 5 }),
  fetchRanks: jest.fn(),
}));

import type { RaidRankFilterState } from "~/components/features/raids/RaidRankFilter";
import RaidRankScreen from "~/components/features/raids/RaidRankScreen";
import type { RaidPartyStudentMap } from "~/components/features/raids/toRaidPartyRow";
import { Attack, Defense } from "~/graphql/graphql";
import { fetchRanks, type ParsedRaidRankDocument } from "~/lib/ranks/ranks";

const mockedFetchRanks = jest.mocked(fetchRanks);

const allStudents: RaidPartyStudentMap = {
  "10001": { name: "학생A", attackType: Attack.Explosive, defenseType: Defense.Light, role: "striker" },
};

const baseFilter: RaidRankFilterState = {
  filterNotOwned: false,
  allowBorrowedStudent: false,
  exactParties: [],
  includeStudents: [],
  excludeStudents: [],
  difficulty: null,
};

function makePendingFetch() {
  let resolve!: (value: { totalCount: number; ranks: ParsedRaidRankDocument[] }) => void;
  let reject!: (reason?: unknown) => void;
  let capturedSignal: AbortSignal | undefined;

  mockedFetchRanks.mockImplementationOnce(({ signal }) => {
    capturedSignal = signal;
    return new Promise((res, rej) => {
      resolve = res;
      reject = rej;
      signal?.addEventListener("abort", () => {
        rej(signal.reason ?? new DOMException("Aborted", "AbortError"));
      });
    });
  });

  return {
    get signal() {
      return capturedSignal;
    },
    resolve: (value: { totalCount: number; ranks: ParsedRaidRankDocument[] }) => resolve(value),
    reject: (reason?: unknown) => reject(reason),
  };
}

describe("RaidRankScreen request cancellation", () => {
  afterEach(() => {
    cleanup();
    jest.clearAllMocks();
  });

  it("aborts the in-flight rank request when switching defense types without showing an error", async () => {
    const first = makePendingFetch();
    const second = makePendingFetch();

    const { rerender, queryByText } = render(
      <RaidRankScreen
        currentRaid={{
          boss: "binah",
          since: "2026-12-01T00:00:00Z",
          raidType: "elimination",
          seasonIndex: 36,
          defenseType: Defense.Light,
        }}
        filterState={baseFilter}
        allStudents={allStudents}
        recruitedStudentTiers={{}}
        signedIn={false}
        onIncludeStudent={jest.fn()}
        onExcludeStudent={jest.fn()}
      />,
    );

    await waitFor(() => expect(mockedFetchRanks).toHaveBeenCalledTimes(1));
    expect(first.signal).toBeDefined();
    expect(first.signal?.aborted).toBe(false);

    rerender(
      <RaidRankScreen
        currentRaid={{
          boss: "binah",
          since: "2026-12-01T00:00:00Z",
          raidType: "elimination",
          seasonIndex: 36,
          defenseType: Defense.Heavy,
        }}
        filterState={baseFilter}
        allStudents={allStudents}
        recruitedStudentTiers={{}}
        signedIn={false}
        onIncludeStudent={jest.fn()}
        onExcludeStudent={jest.fn()}
      />,
    );

    await waitFor(() => expect(mockedFetchRanks).toHaveBeenCalledTimes(2));
    expect(first.signal?.aborted).toBe(true);
    expect(second.signal?.aborted).toBe(false);

    second.resolve({ totalCount: 0, ranks: [] });
    await waitFor(() => expect(queryByText("조건에 맞는 순위 정보가 없어요.")).not.toBeNull());
    expect(queryByText(/오류가 발생했어요/)).toBeNull();
  });

  it("aborts the in-flight rank request when unmounting", async () => {
    const first = makePendingFetch();

    const { unmount } = render(
      <RaidRankScreen
        currentRaid={{
          boss: "binah",
          since: "2026-12-01T00:00:00Z",
          raidType: "elimination",
          seasonIndex: 36,
          defenseType: Defense.Light,
        }}
        filterState={baseFilter}
        allStudents={allStudents}
        recruitedStudentTiers={{}}
        signedIn={false}
        onIncludeStudent={jest.fn()}
        onExcludeStudent={jest.fn()}
      />,
    );

    await waitFor(() => expect(mockedFetchRanks).toHaveBeenCalledTimes(1));
    expect(first.signal?.aborted).toBe(false);

    unmount();
    expect(first.signal?.aborted).toBe(true);
  });
});
