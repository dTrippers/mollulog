import { useEffect, useState } from "react";
import { RANKS_PER_PAGE, type buildRaidRankApiFilter } from "~/domain/raid-rank-filter";
import type { Defense } from "~/graphql/graphql";
import { fetchRanks, type ParsedRaidRankDocument } from "~/lib/ranks/ranks";
import type { RaidType } from "~/models/content.d";

export { RANKS_PER_PAGE };

type RanksState =
  | { status: "loading"; data: { totalCount: number; ranks: ParsedRaidRankDocument[] } | null }
  | { status: "ready"; data: { totalCount: number; ranks: ParsedRaidRankDocument[] } }
  | { status: "error"; data: null; message: string };

// Reads a page of ranks. A newer request aborts the one in flight, so a quick filter or defense type change never
// shows an older answer or its abort as an error.
export function useRaidRanks({
  raidType,
  season,
  defenseType,
  apiFilter,
  partyCount,
  page,
}: {
  raidType: RaidType;
  season: number;
  defenseType: Defense;
  apiFilter: ReturnType<typeof buildRaidRankApiFilter>;
  partyCount: { eq?: number; gte?: number } | null;
  page: number;
}): RanksState {
  const [state, setState] = useState<RanksState>({ status: "loading", data: null });
  const requestKey = JSON.stringify({ raidType, season, defenseType, apiFilter, partyCount, page });

  // biome-ignore lint/correctness/useExhaustiveDependencies: The request key names every input of the request.
  useEffect(() => {
    const controller = new AbortController();
    setState((previous) => ({ status: "loading", data: previous.data }));
    fetchRanks({
      raidType,
      season,
      defenseType,
      score: apiFilter.score,
      exactParties: apiFilter.exactParties,
      includeStudents: apiFilter.includeStudents,
      excludeStudents: apiFilter.excludeStudents,
      maxBorrowedSlots: apiFilter.maxBorrowedSlots,
      partyCount: partyCount ?? undefined,
      perPage: RANKS_PER_PAGE,
      page,
      signal: controller.signal,
    }).then(
      (data) => {
        if (!controller.signal.aborted) setState({ status: "ready", data });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState({ status: "error", data: null, message: error instanceof Error ? error.message : String(error) });
        }
      },
    );
    return () => controller.abort();
  }, [requestKey]);

  return state;
}
