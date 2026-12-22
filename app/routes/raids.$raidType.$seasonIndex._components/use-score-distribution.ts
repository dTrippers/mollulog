import { useEffect, useState } from "react";
import type { Defense } from "~/graphql/graphql";
import { captureClientError } from "~/lib/observability.client";
import { fetchScoreDistribution, ScoreDistributionError } from "~/lib/ranks/score-distribution";
import type { RaidType } from "~/models/content.d";
import type { DistributionBin } from "./raid-score-distribution-model";

// The bar counts of the view on screen. One request per view: its bounds are the bars, the gaps between difficulties,
// and the scores above the view (for the rank line).

export type ScoreDistributionRequest = {
  raidType: RaidType;
  season: number;
  defenseType: Defense;
  bounds: number[];
};

// idle: no request (no bars to count). loading: the request for the current bounds has not settled, so no bins are
// given, never those of an earlier view. error: it failed; `retry` sends it again.
export type ScoreDistributionState = {
  status: "idle" | "loading" | "ready" | "error";
  bins: DistributionBin[] | null;
  retry: () => void;
};

const binsCache = new Map<string, DistributionBin[]>();
const BINS_CACHE_MAX_SIZE = 40;

function requestKey(request: ScoreDistributionRequest | null): string | null {
  if (!request || request.bounds.length < 2) {
    return null;
  }
  return `${request.raidType}:${request.season}:${request.defenseType}:${request.bounds.join(",")}`;
}

function rememberBins(key: string, bins: DistributionBin[]) {
  binsCache.delete(key);
  binsCache.set(key, bins);
  while (binsCache.size > BINS_CACHE_MAX_SIZE) {
    const oldest = binsCache.keys().next().value;
    if (oldest === undefined) {
      return;
    }
    binsCache.delete(oldest);
  }
}

// For tests: forget every cached response.
export function clearScoreDistributionCache() {
  binsCache.clear();
}

// A request the client refused or a response that broke the contract is a bug worth a report; a network failure or
// an unavailable API is not.
function reportFailure(error: unknown, key: string) {
  if (error instanceof ScoreDistributionError && error.kind !== "unavailable") {
    captureClientError(error, { source: "raid_score_distribution", kind: error.kind, request: key });
  }
}

export function useScoreDistribution(request: ScoreDistributionRequest | null): ScoreDistributionState {
  const key = requestKey(request);
  const [attempt, setAttempt] = useState(0);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  // Re-renders the hook when a response lands in the cache.
  const [, setLoadedKey] = useState<string | null>(null);
  // Coming back to a view whose request failed sends it again, and shows it loading rather than the old failure.
  const [shownKey, setShownKey] = useState(key);
  if (shownKey !== key) {
    setShownKey(key);
    setFailedKey(null);
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for the request; `attempt` re-runs a failed one.
  useEffect(() => {
    if (!key || !request || binsCache.has(key)) {
      return;
    }
    const controller = new AbortController();
    fetchScoreDistribution({ ...request, signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) {
          return;
        }
        rememberBins(key, response.bins);
        setFailedKey((current) => (current === key ? null : current));
        setLoadedKey(key);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        reportFailure(error, key);
        setFailedKey(key);
      });
    return () => controller.abort();
  }, [key, attempt]);

  const retry = () => {
    setFailedKey(null);
    setAttempt((value) => value + 1);
  };

  if (!key) {
    return { status: "idle", bins: null, retry };
  }
  const cached = binsCache.get(key);
  if (cached) {
    return { status: "ready", bins: cached, retry };
  }
  if (failedKey === key) {
    return { status: "error", bins: null, retry };
  }
  return { status: "loading", bins: null, retry };
}
