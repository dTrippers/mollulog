/** @jest-environment jsdom */

import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ScoreDistribution } from "~/lib/ranks/score-distribution";

const fetchScoreDistribution = jest.fn<(params: { bounds: number[]; signal?: AbortSignal }) => Promise<ScoreDistribution>>();
const captureClientError = jest.fn();

jest.mock("~/lib/ranks/score-distribution", () => {
  const actual = jest.requireActual<typeof import("~/lib/ranks/score-distribution")>("~/lib/ranks/score-distribution");
  return { ...actual, fetchScoreDistribution: (params: { bounds: number[]; signal?: AbortSignal }) => fetchScoreDistribution(params) };
});
jest.mock("~/lib/observability.client", () => ({
  captureClientError: (...args: unknown[]) => captureClientError(...args),
}));

import { ScoreDistributionError } from "~/lib/ranks/score-distribution";
import {
  clearScoreDistributionCache,
  type ScoreDistributionRequest,
  useScoreDistribution,
} from "~/routes/raids.$raidType.$seasonIndex._components/use-score-distribution";

function request(bounds: number[]): ScoreDistributionRequest {
  return { raidType: "total_assault", season: 92, defenseType: "light", bounds } as ScoreDistributionRequest;
}

function distribution(bounds: number[], count: number): ScoreDistribution {
  const bins = bounds.slice(1).map((hi, index) => ({ lo: bounds[index], hi, count }));
  return { bins, totalCount: count * bins.length, minScore: bounds[0], maxScore: bounds.at(-1) ?? 0 } as ScoreDistribution;
}

type Deferred = { resolve: (value: ScoreDistribution) => void; reject: (error: unknown) => void; signal?: AbortSignal };
let pending: Deferred[];

beforeEach(() => {
  clearScoreDistributionCache();
  captureClientError.mockReset();
  pending = [];
  fetchScoreDistribution.mockReset();
  fetchScoreDistribution.mockImplementation(
    (params) =>
      new Promise<ScoreDistribution>((resolve, reject) => {
        pending.push({ resolve, reject, signal: params.signal });
      }),
  );
});

function renderDistribution(initial: ScoreDistributionRequest | null) {
  return renderHook(({ value }) => useScoreDistribution(value), { initialProps: { value: initial } });
}

describe("useScoreDistribution", () => {
  it("sends nothing without at least one bar", () => {
    const { result, rerender } = renderDistribution(null);
    expect(result.current).toMatchObject({ status: "idle", bins: null });
    rerender({ value: request([100]) });
    expect(result.current).toMatchObject({ status: "idle", bins: null });
    expect(fetchScoreDistribution).not.toHaveBeenCalled();
  });

  it("is loading until the response lands, then gives its bins", async () => {
    const { result } = renderDistribution(request([100, 200, 300]));
    expect(result.current).toMatchObject({ status: "loading", bins: null });
    await act(async () => pending[0].resolve(distribution([100, 200, 300], 5)));
    expect(result.current.status).toBe("ready");
    expect(result.current.bins?.map((bin) => bin.count)).toEqual([5, 5]);
  });

  it("shows a failure, and a retry sends the request again", async () => {
    const { result } = renderDistribution(request([100, 200]));
    await act(async () => pending[0].reject(new ScoreDistributionError("unavailable", "503")));
    expect(result.current).toMatchObject({ status: "error", bins: null });

    act(() => result.current.retry());
    expect(result.current.status).toBe("loading");
    expect(fetchScoreDistribution).toHaveBeenCalledTimes(2);
    await act(async () => pending[1].resolve(distribution([100, 200], 3)));
    expect(result.current.status).toBe("ready");
  });

  it("never gives the previous view's bins for a new view, and drops the old view's late response", async () => {
    const { result, rerender } = renderDistribution(request([100, 200]));
    await act(async () => pending[0].resolve(distribution([100, 200], 1)));
    expect(result.current.status).toBe("ready");

    rerender({ value: request([300, 400]) });
    expect(result.current).toMatchObject({ status: "loading", bins: null });
    rerender({ value: request([500, 600]) });
    expect(pending[1].signal?.aborted).toBe(true);
    await act(async () => pending[1].resolve(distribution([300, 400], 9)));
    expect(result.current).toMatchObject({ status: "loading", bins: null });

    await act(async () => pending[2].resolve(distribution([500, 600], 2)));
    expect(result.current.bins).toEqual([{ lo: 500, hi: 600, count: 2 }]);
  });

  it("gives a cached view at once without a request", async () => {
    const { result, rerender } = renderDistribution(request([100, 200]));
    await act(async () => pending[0].resolve(distribution([100, 200], 4)));
    rerender({ value: request([300, 400]) });
    rerender({ value: request([100, 200]) });
    expect(result.current).toMatchObject({ status: "ready", bins: [{ lo: 100, hi: 200, count: 4 }] });
    expect(fetchScoreDistribution).toHaveBeenCalledTimes(2);
  });

  it("coming back to a view that failed shows it loading and asks again", async () => {
    const { result, rerender } = renderDistribution(request([100, 200]));
    await act(async () => pending[0].reject(new ScoreDistributionError("unavailable", "503")));
    expect(result.current.status).toBe("error");
    rerender({ value: request([300, 400]) });
    rerender({ value: request([100, 200]) });
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(fetchScoreDistribution).toHaveBeenCalledTimes(3));
  });

  it.each([
    ["request", true],
    ["invalid-response", true],
    ["unavailable", false],
  ] as const)("reports a %s failure: %s", async (kind, reported) => {
    const { result } = renderDistribution(request([100, 200]));
    await act(async () => pending[0].reject(new ScoreDistributionError(kind, "failed")));
    expect(result.current.status).toBe("error");
    expect(captureClientError).toHaveBeenCalledTimes(reported ? 1 : 0);
  });

  it("does not report or show an aborted request", async () => {
    const { result, rerender } = renderDistribution(request([100, 200]));
    rerender({ value: null });
    await act(async () => pending[0].reject(new DOMException("aborted", "AbortError")));
    expect(result.current.status).toBe("idle");
    expect(captureClientError).not.toHaveBeenCalled();
  });
});
