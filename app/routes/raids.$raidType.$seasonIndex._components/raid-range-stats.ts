import type { Defense } from "~/graphql/graphql";
import type { ClearTimeDistribution } from "~/lib/ranks/clear-time-distribution";
import { fetchRangeStats, type RangeStats } from "~/lib/ranks/range-stats";
import type { RaidType } from "~/models/content.d";

// The range the details under the season chart describe, and how they are fetched and cached.

export type ScoreRange = {
  gte: number;
  lt?: number;
};

export type SelectedRange = {
  // Set when the range is a whole difficulty chosen with the 난이도 control, not a drag. Range stats are then requested
  // by difficulty, which names the difficulty's entries directly.
  difficulty?: string;
  scoreRanges: ScoreRange[];
};

const rangeStatsCache = new Map<string, RangeStats>();
const RANGE_STATS_CACHE_MAX_SIZE = 50;

export function getCachedRangeStats(cacheKey: string): RangeStats | undefined {
  const cached = rangeStatsCache.get(cacheKey);
  if (!cached) {
    return undefined;
  }

  rangeStatsCache.delete(cacheKey);
  rangeStatsCache.set(cacheKey, cached);
  return cached;
}

export function setCachedRangeStats(cacheKey: string, stats: RangeStats): void {
  rangeStatsCache.delete(cacheKey);
  rangeStatsCache.set(cacheKey, stats);

  while (rangeStatsCache.size > RANGE_STATS_CACHE_MAX_SIZE) {
    const oldestKey = rangeStatsCache.keys().next().value;
    if (!oldestKey) {
      return;
    }
    rangeStatsCache.delete(oldestKey);
  }
}

// Merges the stats of separate score ranges. A formation found in several ranges adds up its counts and shows the
// parties of its best ranked entry, as each range already does.
export function mergeRangeStats(stats: RangeStats[]): RangeStats {
  if (stats.length === 0) {
    return {
      sampleSize: 0,
      partyCounts: [],
      studentUsage: [],
      oftenUsedParties: [],
    };
  }
  if (stats.length === 1) {
    return stats[0];
  }

  const partyCounts = new Map<number, number>();
  const studentUsage = new Map<
    string,
    {
      ownCount: number;
      assistCount: number;
      slotsByTier: Map<number, number>;
      assistsByTier: Map<number, number>;
    }
  >();
  const oftenUsedParties = new Map<string, RangeStats["oftenUsedParties"][number]>();

  for (const item of stats) {
    for (const bucket of item.partyCounts) {
      partyCounts.set(bucket.partyCount, (partyCounts.get(bucket.partyCount) ?? 0) + bucket.entryCount);
    }

    for (const usage of item.studentUsage) {
      const merged = studentUsage.get(usage.studentUid) ?? {
        ownCount: 0,
        assistCount: 0,
        slotsByTier: new Map<number, number>(),
        assistsByTier: new Map<number, number>(),
      };
      merged.ownCount += usage.ownCount;
      merged.assistCount += usage.assistCount;
      for (const tier of usage.slotsByTier) {
        merged.slotsByTier.set(tier.tier, (merged.slotsByTier.get(tier.tier) ?? 0) + tier.count);
      }
      for (const tier of usage.assistsByTier) {
        merged.assistsByTier.set(tier.tier, (merged.assistsByTier.get(tier.tier) ?? 0) + tier.count);
      }
      studentUsage.set(usage.studentUid, merged);
    }

    for (const party of item.oftenUsedParties) {
      const key = getOftenUsedPartySignature(party);
      const current = oftenUsedParties.get(key);
      if (!current) {
        oftenUsedParties.set(key, { ...party });
        continue;
      }
      current.count += party.count;
      if (party.maxRank < current.maxRank) {
        current.maxRank = party.maxRank;
        current.parties = party.parties;
      }
      current.maxScore = Math.max(current.maxScore, party.maxScore);
    }
  }

  return {
    sampleSize: stats.reduce((sum, item) => sum + item.sampleSize, 0),
    partyCounts: Array.from(partyCounts.entries())
      .map(([partyCount, entryCount]) => ({ partyCount, entryCount }))
      .sort((a, b) => a.partyCount - b.partyCount),
    studentUsage: Array.from(studentUsage.entries())
      .map(([studentUid, usage]) => ({
        studentUid,
        ownCount: usage.ownCount,
        assistCount: usage.assistCount,
        slotsByTier: mapTierCountsToSortedArray(usage.slotsByTier),
        assistsByTier: mapTierCountsToSortedArray(usage.assistsByTier),
        // Form usage and the with/without comparison of separate ranges do not add up, so a merged range has neither.
        formUsage: [],
        impact: null,
      }))
      .sort((a, b) => b.ownCount + b.assistCount - (a.ownCount + a.assistCount)),
    oftenUsedParties: Array.from(oftenUsedParties.values()).sort((a, b) => {
      if (a.count !== b.count) {
        return b.count - a.count;
      }
      return a.maxRank - b.maxRank;
    }),
  };
}

function mapTierCountsToSortedArray(tierCounts: Map<number, number>): { tier: number; count: number }[] {
  return Array.from(tierCounts.entries())
    .map(([tier, count]) => ({ tier, count }))
    .sort((a, b) => b.tier - a.tier);
}

// The same formation in any party or slot order, as the Ranks API groups entries: the sorted UIDs of each party, with
// the parties sorted.
function getOftenUsedPartySignature(party: RangeStats["oftenUsedParties"][number]): string {
  return party.parties
    .map((members) =>
      members.students
        .flatMap((slot) => (slot.student ? [slot.student.uid] : []))
        .sort()
        .join(","),
    )
    .filter((members) => members !== "")
    .sort()
    .join("|");
}

export async function fetchSelectedRangeStats({
  raidType,
  season,
  defenseType,
  range,
}: {
  raidType: RaidType;
  season: number;
  defenseType: Defense;
  range: SelectedRange | null;
}): Promise<RangeStats> {
  if (!range) {
    return fetchRangeStats({ raidType, season, defenseType, topParties: 5 });
  }
  if (range.difficulty) {
    return fetchRangeStats({ raidType, season, defenseType, difficulty: range.difficulty, topParties: 5 });
  }
  return mergeRangeStats(
    await Promise.all(
      range.scoreRanges.map((scoreRange) =>
        fetchRangeStats({
          raidType,
          season,
          defenseType,
          scoreGte: scoreRange.gte,
          scoreLt: scoreRange.lt,
          topParties: range.scoreRanges.length > 1 ? 20 : 5,
        }),
      ),
    ),
  );
}

export function getRangeStatsCacheKey(params: {
  raidType: RaidType;
  season: number;
  defenseType: Defense;
  range: SelectedRange | null;
}) {
  if (!params.range) {
    return `${params.raidType}:${params.season}:${params.defenseType}:all`;
  }
  if (params.range.difficulty) {
    return `${params.raidType}:${params.season}:${params.defenseType}:difficulty:${params.range.difficulty}`;
  }
  const rangeKey = params.range.scoreRanges.map((range) => `${range.gte}:${range.lt ?? "open"}`).join(",");
  return `${params.raidType}:${params.season}:${params.defenseType}:${rangeKey}`;
}

function isSameRange(left: ScoreRange, right: ScoreRange): boolean {
  return left.gte === right.gte && left.lt === right.lt;
}

export function isSameSelectedRange(left: SelectedRange, right: SelectedRange): boolean {
  if (left.difficulty !== right.difficulty || left.scoreRanges.length !== right.scoreRanges.length) {
    return false;
  }
  return left.scoreRanges.every((range, index) => isSameRange(range, right.scoreRanges[index]));
}

// The lowest and highest score of a selected range, or of the whole season when nothing is selected.
export function selectedRangeScoreBounds(
  range: SelectedRange | null,
  distribution: ClearTimeDistribution,
): { scoreGte: number; scoreLt?: number } {
  const ranges = range?.scoreRanges ?? [];
  if (ranges.length === 0) {
    const minScore = Math.min(...distribution.bands.map((band) => band.minScore));
    return { scoreGte: Number.isFinite(minScore) ? minScore : 0 };
  }
  const scoreGte = Math.min(...ranges.map((scoreRange) => scoreRange.gte));
  const open = ranges.some((scoreRange) => scoreRange.lt === undefined);
  const scoreLt = open ? undefined : Math.max(...ranges.map((scoreRange) => scoreRange.lt ?? 0));
  return scoreLt === undefined ? { scoreGte } : { scoreGte, scoreLt };
}
