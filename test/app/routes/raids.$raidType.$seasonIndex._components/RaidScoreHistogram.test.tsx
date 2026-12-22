/** @jest-environment jsdom */

import "../../components/v2/layout/layout-test-polyfills";
import { beforeAll, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createBrowserRouter, RouterProvider } from "react-router";
import { Defense } from "~/graphql/graphql";
import type { ClearTimeDistribution } from "~/lib/ranks/clear-time-distribution";

// The two bands of JP 총력전 season 92 (special armor), as /v1/clear-time-distribution returned them on 2026-12-15.
const ta92 = {
  axis: { minSec: 104, maxSec: 2268, binWidthSec: 1, binCount: 2165 },
  series: [],
  totalCount: 20000,
  timeBudgetSec: 3600,
  bands: [
    {
      difficulty: "lunatic",
      scorePerSecond: 2880,
      floorScore: 44025000,
      minSec: 510,
      maxSec: 2268,
      minScore: 47861643,
      maxScore: 52926025,
      sampleCount: 3030,
    },
    {
      difficulty: "torment",
      scorePerSecond: 2400,
      floorScore: 31708000,
      minSec: 104,
      maxSec: 127,
      minScore: 40044320,
      maxScore: 40099842,
      sampleCount: 16970,
    },
  ],
} as unknown as ClearTimeDistribution;

jest.mock("~/lib/ranks/clear-time-distribution", () => ({
  fetchClearTimeDistribution: () => Promise.resolve(ta92),
}));
jest.mock("~/routes/raids.$raidType.$seasonIndex._components/use-score-distribution", () => ({
  useScoreDistribution: () => ({ status: "idle" }),
}));
jest.mock("~/routes/raids.$raidType.$seasonIndex._components/raid-range-stats", () => ({
  fetchSelectedRangeStats: () => new Promise(() => {}),
  getCachedRangeStats: () => undefined,
  getRangeStatsCacheKey: () => "key",
  selectedRangeScoreBounds: () => ({}),
  setCachedRangeStats: () => {},
}));
jest.mock("~/routes/raids.$raidType.$seasonIndex._components/RaidScoreHistogramBars", () => ({
  RaidScoreHistogramBars: () => null,
}));
jest.mock("~/routes/raids.$raidType.$seasonIndex._components/RaidRangeSnapshot", () => ({
  RANGE_SNAPSHOT_CLEAR_ID: "clear",
  RANGE_SNAPSHOT_TITLE_ID: "snapshot",
  RaidRangeSnapshot: () => null,
}));
jest.mock("~/routes/raids.$raidType.$seasonIndex._components/RaidChartMyRecord", () => ({
  RaidChartRecordLine: () => null,
  RaidChartSaveToast: () => null,
  RaidChartServerChoice: () => null,
}));

import RaidScoreHistogram from "~/routes/raids.$raidType.$seasonIndex._components/RaidScoreHistogram";
import type { RaidChartMyScore } from "~/routes/raids.$raidType.$seasonIndex._components/use-raid-chart-my-score";

const myScore = {
  value: "",
  onChange: () => {},
  serverOptions: null,
  server: "kr",
  selectServer: () => {},
  mode: "local",
  record: null,
  savedScore: null,
  status: { kind: "idle" },
  retry: () => {},
  toastVisible: false,
} as unknown as RaidChartMyScore;

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.matchMedia = (() => ({ matches: true, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
});

const SHARED = "?difficulty=torment&range=40063360-40077760";

function renderChart(onAddressChange: (search: string) => void) {
  const router = createBrowserRouter([
    {
      path: "/raids/:raidType/:seasonIndex",
      element: (
        <RaidScoreHistogram
          raidType="total_assault"
          season={92}
          defenseType={Defense.Special}
          clearLevels={{ torment: 16970, lunatic: 3030 }}
          allStudents={{}}
          recruitedStudentTiers={{}}
          hasRecruitedStudentData={false}
          myRecordContext={null}
          myScore={myScore}
          rangeLinks={() => ({ students: "/students", ranks: "/ranks" })}
          onAddressChange={onAddressChange}
        />
      ),
    },
  ]);
  render(<RouterProvider router={router} />);
  return router;
}

const checked = () => (document.querySelector("fieldset input:checked")?.closest("label")?.textContent ?? "").trim();

describe("RaidScoreHistogram address", () => {
  it("restores a shared zoom on Back instead of writing the newer view over it", async () => {
    window.history.replaceState(null, "", `/raids/total-assault/92${SHARED}`);
    const onAddressChange = jest.fn<(search: string) => void>();
    const router = renderChart(onAddressChange);

    await waitFor(() => expect(checked()).toContain("토먼트"));
    expect(window.location.search).toBe(SHARED);

    // The active 시즌 개요 tab: a new entry for the same page without the chart's query.
    await act(() => router.navigate("/raids/total-assault/92"));
    await waitFor(() => expect(checked()).toContain("전체"));
    expect(window.location.search).toBe("");

    fireEvent.click(screen.getByRole("radio", { name: /루나틱/ }));
    await waitFor(() => expect(window.location.search).toBe("?difficulty=lunatic"));

    await act(() => router.navigate(-1));
    await waitFor(() => expect(checked()).toContain("토먼트"));
    expect(window.location.search).toBe(SHARED);
    expect(onAddressChange).toHaveBeenLastCalledWith(SHARED.slice(1));

    await act(() => router.navigate(1));
    await waitFor(() => expect(checked()).toContain("루나틱"));
    expect(window.location.search).toBe("?difficulty=lunatic");
    expect(onAddressChange).toHaveBeenLastCalledWith("difficulty=lunatic");
  });
});
