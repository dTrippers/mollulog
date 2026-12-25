import { normalizeBossUid, scoreToDifficultyAndTime } from "~/domain/raid-score";
import { compareInstantDesc, nowUtcIso, type UtcIsoString } from "~/lib/date-time";
import type { ClearTimeDifficultyBand } from "~/lib/ranks/clear-time-distribution";
import type { RaidCutline } from "~/lib/ranks/overview";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";

// Known difficulties from the lowest to the highest. A difficulty the game adds later is not in this list; it sorts
// above every known one and shows its key as the label until the locale names it.
const KNOWN_DIFFICULTY_ORDER = [
  "normal",
  "hard",
  "very_hard",
  "hardcore",
  "extreme",
  "insane",
  "torment",
  "lunatic",
] as const;

export function difficultyRank(difficulty: string): number {
  const index = (KNOWN_DIFFICULTY_ORDER as readonly string[]).indexOf(difficulty);
  return index < 0 ? KNOWN_DIFFICULTY_ORDER.length : index;
}

// The words of the formatters below. A caller that names no language gets Korean.
const messages = defineMessages({
  ko: {
    platinumCutline: "플래티넘 컷",
    difficultyCutline: (difficulty: string) => `${difficulty} 컷`,
    rank: (rank: number) => `${rank.toLocaleString()}위`,
    parties: (count: number) => `${count}파티`,
    partiesFrom: (count: number) => `${count}파티+`,
    allParties: "전체",
    scoreBetween: (from: number, to: number) => `${from.toLocaleString()}점 ~ ${to.toLocaleString()}점`,
    scoreFrom: (from: number) => `${from.toLocaleString()}점 이상`,
    scoreUnder: (to: number) => `${to.toLocaleString()}점 미만`,
    seconds: (seconds: string) => `${seconds}초`,
    minutes: (minutes: number) => `${minutes}분`,
    minutesSeconds: (minutes: number, seconds: number) => `${minutes}분 ${seconds}초`,
    similarTime: "시간 비슷",
    faster: (amount: string) => `${amount} 빠름`,
    slower: (amount: string) => `${amount} 느림`,
    similarPartyCount: "파티 수 비슷",
    fewerParties: (amount: string) => `평균 ${amount}파티 적음`,
    moreParties: (amount: string) => `평균 ${amount}파티 많음`,
  },
  en: {
    platinumCutline: "Platinum Cutoff",
    difficultyCutline: (difficulty: string) => `${difficulty} Cutoff`,
    rank: (rank: number) => `#${rank.toLocaleString("en-US")}`,
    parties: (count: number) => (count === 1 ? "1 team" : `${count} teams`),
    partiesFrom: (count: number) => `${count}+ teams`,
    allParties: "All",
    scoreBetween: (from: number, to: number) => `${from.toLocaleString("en-US")}–${to.toLocaleString("en-US")} pts`,
    scoreFrom: (from: number) => `${from.toLocaleString("en-US")} pts or more`,
    scoreUnder: (to: number) => `Under ${to.toLocaleString("en-US")} pts`,
    seconds: (seconds: string) => `${seconds}s`,
    minutes: (minutes: number) => `${minutes}m`,
    minutesSeconds: (minutes: number, seconds: number) => `${minutes}m ${seconds}s`,
    similarTime: "Similar time",
    faster: (amount: string) => `${amount} faster`,
    slower: (amount: string) => `${amount} slower`,
    similarPartyCount: "Similar team count",
    fewerParties: (amount: string) => `${amount} fewer teams on average`,
    moreParties: (amount: string) => `${amount} more teams on average`,
  },
});

export function difficultyLabel(difficulty: string, language: SiteLanguage = "ko"): string {
  return gameTerms[language].difficulty[difficulty] ?? difficulty;
}

// The difficulties that appear in the data, highest first. Bands order by their scores when the order is known from
// them, so a future difficulty above the known ones still lands where its scores put it.
export function orderDifficulties(difficulties: Iterable<string>, bands: ClearTimeDifficultyBand[] = []): string[] {
  const bandMinScore = new Map(bands.map((band) => [band.difficulty, band.minScore]));
  return [...new Set(difficulties)].filter(Boolean).sort((left, right) => {
    const leftScore = bandMinScore.get(left);
    const rightScore = bandMinScore.get(right);
    if (leftScore !== undefined && rightScore !== undefined && leftScore !== rightScore) {
      return rightScore - leftScore;
    }
    return difficultyRank(right) - difficultyRank(left);
  });
}

// The difficulties of a season with entries: the bands with samples, else the clear levels with counts.
export function seasonDifficulties({
  bands,
  clearLevels,
}: {
  bands: ClearTimeDifficultyBand[];
  clearLevels: Record<string, number>;
}): string[] {
  const withBands = bands.filter((band) => band.sampleCount > 0).map((band) => band.difficulty);
  if (withBands.length > 0) {
    return orderDifficulties(withBands, bands);
  }
  return orderDifficulties(
    Object.entries(clearLevels)
      .filter(([, count]) => count > 0)
      .map(([difficulty]) => difficulty),
  );
}

export type DisplayCutline = {
  key: string;
  kind: RaidCutline["kind"];
  rank: number;
  score: number;
  // The difficulty of the row's score. A boundary row names its difficulty in `label` instead.
  difficulty: string;
  label: string;
};

const DISPLAY_CUTLINE_PRIORITY: Record<RaidCutline["kind"], number> = {
  rank: 0,
  difficulty_boundary: 1,
  platinum_cut: 2,
};

// The cutlines the ranks service gives, or the ones the clear time bands give exactly when it gives none: the top
// score, the lowest score of each difficulty above the lowest, and for total assault the lowest score of the sample
// (플래티넘 컷). Ranks in between (100위, 1,000위 …) are not exact from bands, so they are left out. When the service
// emits both a rank checkpoint and a difficulty boundary (or platinum cut) at the same rank so comparisons keep every
// checkpoint, the table collapses them to the more specific row.
export function buildDisplayCutlines({
  cutlines,
  bands,
  includePlatinumCut = true,
  language = "ko",
}: {
  cutlines: RaidCutline[];
  bands: ClearTimeDifficultyBand[];
  includePlatinumCut?: boolean;
  language?: SiteLanguage;
}): DisplayCutline[] {
  const rows = cutlines.length > 0 ? cutlines : deriveCutlinesFromBands(bands, { includePlatinumCut });
  const byRank = new Map<number, RaidCutline>();
  for (const cutline of rows) {
    const existing = byRank.get(cutline.rank);
    if (!existing || DISPLAY_CUTLINE_PRIORITY[cutline.kind] > DISPLAY_CUTLINE_PRIORITY[existing.kind]) {
      byRank.set(cutline.rank, cutline);
    }
  }
  return [...byRank.values()]
    .map((cutline) => ({
      key: `${cutline.kind}:${cutline.rank}:${cutline.difficulty}`,
      kind: cutline.kind,
      rank: cutline.rank,
      score: cutline.score,
      difficulty: cutline.difficulty,
      label: cutlineLabel(cutline, language),
    }))
    .sort((left, right) => right.score - left.score || left.rank - right.rank);
}

function cutlineLabel(cutline: RaidCutline, language: SiteLanguage): string {
  const t = messages[language];
  if (cutline.kind === "platinum_cut") {
    return t.platinumCutline;
  }
  if (cutline.kind === "difficulty_boundary") {
    return t.difficultyCutline(difficultyLabel(cutline.difficulty, language));
  }
  return t.rank(cutline.rank);
}

export function deriveCutlinesFromBands(
  bands: ClearTimeDifficultyBand[],
  { includePlatinumCut = true }: { includePlatinumCut?: boolean } = {},
): RaidCutline[] {
  const sampled = bands.filter((band) => band.sampleCount > 0).sort((left, right) => right.maxScore - left.maxScore);
  if (sampled.length === 0) {
    return [];
  }

  const top = sampled[0];
  const rows: RaidCutline[] = [{ kind: "rank", rank: 1, score: top.maxScore, difficulty: top.difficulty }];
  let cumulative = 0;
  for (const [index, band] of sampled.entries()) {
    cumulative += band.sampleCount;
    // The lowest band's last entry is the 플래티넘 컷 row below (for total assault), so the band gets no boundary row.
    if (index < sampled.length - 1) {
      rows.push({ kind: "difficulty_boundary", rank: cumulative, score: band.minScore, difficulty: band.difficulty });
    }
  }
  if (includePlatinumCut) {
    const lowest = sampled[sampled.length - 1];
    rows.push({ kind: "platinum_cut", rank: cumulative, score: lowest.minScore, difficulty: lowest.difficulty });
  }
  return rows;
}

// The difficulty and the clear time of a score. The boss's score table decides it when the boss is known; else the
// clear time bands do. Null when neither can place the score.
export function scoreToClearTime({
  bossUid,
  score,
  bands,
  timeBudgetSec,
}: {
  bossUid: string;
  score: number;
  bands: ClearTimeDifficultyBand[];
  timeBudgetSec: number;
}): { difficulty: string; clearTimeMillisec: number } | null {
  const boss = normalizeBossUid(bossUid);
  if (boss) {
    try {
      return scoreToDifficultyAndTime(boss, score);
    } catch {
      // A score the table cannot place falls back to the bands.
    }
  }
  const band = bands.find((item) => score >= item.minScore && score <= item.maxScore && item.scorePerSecond > 0);
  if (!band || timeBudgetSec <= 0) {
    return null;
  }
  const seconds = timeBudgetSec - (score - band.floorScore) / band.scorePerSecond;
  return { difficulty: band.difficulty, clearTimeMillisec: Math.max(0, Math.round(seconds * 1000)) };
}

export function formatClearTimeMillisec(clearTimeMillisec: number): string {
  const total = Math.max(0, Math.round(clearTimeMillisec));
  const minute = Math.floor(total / 60_000);
  const second = Math.floor((total % 60_000) / 1_000);
  const millisecond = total % 1_000;
  return `${minute.toString().padStart(2, "0")}:${second.toString().padStart(2, "0")}.${millisecond.toString().padStart(3, "0")}`;
}

export type PartyCountOption = {
  key: string;
  label: string;
  filter: { eq?: number; gte?: number } | null;
};

export const PARTY_COUNT_GROUP_FROM = 4;

// Party counts from this one are shown as one "7파티+" bar in the distributions.
export const PARTY_COUNT_TAIL_FROM = 7;

export type PartyCountBar = { key: string; label: string; entryCount: number };

// The party-count distribution in ascending order, the counts from `from` summed into one tail bar.
export function groupPartyCountTail(
  buckets: { partyCount: number; entryCount: number }[],
  from: number = PARTY_COUNT_TAIL_FROM,
  language: SiteLanguage = "ko",
): PartyCountBar[] {
  const t = messages[language];
  const sorted = [...buckets].sort((a, b) => a.partyCount - b.partyCount);
  const bars: PartyCountBar[] = sorted
    .filter((bucket) => bucket.partyCount < from)
    .map((bucket) => ({
      key: `${bucket.partyCount}`,
      label: t.parties(bucket.partyCount),
      entryCount: bucket.entryCount,
    }));
  const tail = sorted.filter((bucket) => bucket.partyCount >= from);
  if (tail.length > 0) {
    bars.push({
      key: `${from}+`,
      label: t.partiesFrom(from),
      entryCount: tail.reduce((sum, bucket) => sum + bucket.entryCount, 0),
    });
  }
  return bars;
}

// The party counts a season has: 전체 plus every count that has entries, labeled by its number alone.
export function buildPartyCountOptions(counts: Iterable<number>, language: SiteLanguage = "ko"): PartyCountOption[] {
  const sorted = [...new Set(counts)].filter((count) => Number.isInteger(count) && count > 0).sort((a, b) => a - b);
  return [
    { key: "all", label: messages[language].allParties, filter: null },
    ...sorted.map((count) => ({ key: `eq:${count}`, label: `${count}`, filter: { eq: count } })),
  ];
}

export function partyCountFilterKey(filter: { eq?: number; gte?: number } | null): string {
  if (filter?.eq !== undefined) {
    return `eq:${filter.eq}`;
  }
  if (filter?.gte !== undefined) {
    return `gte:${filter.gte}`;
  }
  return "all";
}

// `?partyCount=3` or `?partyCount=4+`.
export function parsePartyCountParam(value: string | null): { eq?: number; gte?: number } | null {
  if (!value) {
    return null;
  }
  const gte = /^(\d+)\+$/.exec(value);
  if (gte) {
    const count = Number(gte[1]);
    return count > 0 ? { gte: count } : null;
  }
  const count = Number(value);
  return Number.isInteger(count) && count > 0 ? { eq: count } : null;
}

export function formatPartyCountParam(filter: { eq?: number; gte?: number } | null): string | null {
  if (filter?.eq !== undefined) {
    return String(filter.eq);
  }
  if (filter?.gte !== undefined) {
    return `${filter.gte}+`;
  }
  return null;
}

export function partyCountMatches(filter: { eq?: number; gte?: number } | null, count: number): boolean {
  if (!filter) {
    return true;
  }
  if (filter.eq !== undefined) {
    return count === filter.eq;
  }
  return filter.gte === undefined || count >= filter.gte;
}

// Seven bars of the tier breakdown, highest first: 고유 무기 4 to 1, ★5 without it, ★4, then ★3 and lower.
export const TIER_BUCKETS = [
  { key: "w4", tiers: [9], weapon: 4, label: "4", colorClassName: "bg-v2-viz-tier-9" },
  { key: "w3", tiers: [8], weapon: 3, label: "3", colorClassName: "bg-v2-viz-tier-7" },
  { key: "w2", tiers: [7], weapon: 2, label: "2", colorClassName: "bg-v2-viz-tier-6" },
  { key: "w1", tiers: [6], weapon: 1, label: "1", colorClassName: "bg-v2-viz-tier-5" },
  { key: "s5", tiers: [5], weapon: null, label: "★5", colorClassName: "bg-v2-viz-tier-4" },
  { key: "s4", tiers: [4], weapon: null, label: "★4", colorClassName: "bg-v2-viz-tier-3" },
  { key: "s3", tiers: [3, 2, 1], weapon: null, label: "★3↓", colorClassName: "bg-v2-viz-tier-1" },
] as const;

export type TierBucketKey = (typeof TIER_BUCKETS)[number]["key"];

export function tierBucketOf(totalTier: number): TierBucketKey | null {
  return TIER_BUCKETS.find((bucket) => (bucket.tiers as readonly number[]).includes(totalTier))?.key ?? null;
}

export function bucketTierCounts(tierCounts: { tier: number; count: number }[]): Record<TierBucketKey, number> {
  const result = Object.fromEntries(TIER_BUCKETS.map((bucket) => [bucket.key, 0])) as Record<TierBucketKey, number>;
  for (const { tier, count } of tierCounts) {
    const key = tierBucketOf(tier);
    if (key) {
      result[key] += count;
    }
  }
  return result;
}

export type TierBucketShare = { bucket: (typeof TIER_BUCKETS)[number]; share: number };

/** Each bucket's share of the counted tiers, in the order of `TIER_BUCKETS`. Every share is 0 when nothing counts. */
export function tierBucketShares(tierCounts: { tier: number; count: number }[]): TierBucketShare[] {
  const counts = bucketTierCounts(tierCounts);
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return TIER_BUCKETS.map((bucket) => ({ bucket, share: total > 0 ? counts[bucket.key] / total : 0 }));
}

// The share of entries with the student decides whether a with/without comparison means anything: under 1% or over
// 97% the other side has too few entries.
export type ImpactState =
  | { kind: "value"; diffSec: number; partyCountDiff: number }
  | { kind: "insufficient" }
  | { kind: "unavailable" };

export function studentImpactState(
  impact: {
    medianClearTimeDiffSec: number;
    avgPartyCountDiff?: number;
    withCount: number;
    withoutCount: number;
  } | null,
): ImpactState {
  if (!impact) {
    return { kind: "unavailable" };
  }
  const total = impact.withCount + impact.withoutCount;
  if (total <= 0) {
    return { kind: "unavailable" };
  }
  const adoption = impact.withCount / total;
  if (adoption < 0.01 || adoption > 0.97) {
    return { kind: "insufficient" };
  }
  return { kind: "value", diffSec: impact.medianClearTimeDiffSec, partyCountDiff: impact.avgPartyCountDiff ?? 0 };
}

// ── Formatting ────────────────────────────────────────────────────────────────────────────────────────────────────────

// In its own module: the copy text of an AL-1S answer needs it, and `api/`, which bundles that, cannot load this one.
export { formatShare } from "~/domain/format-share";

/** The selected score range for a filter chip: both ends, or the one end the range has. */
export function formatScoreRangeLabel(
  scoreGte: number | null | undefined,
  scoreLt: number | null | undefined,
  language: SiteLanguage = "ko",
): string {
  const t = messages[language];
  const hasGte = typeof scoreGte === "number" && Number.isFinite(scoreGte);
  const hasLt = typeof scoreLt === "number" && Number.isFinite(scoreLt);
  if (hasGte && hasLt) return t.scoreBetween(scoreGte, scoreLt);
  if (hasGte) return t.scoreFrom(scoreGte);
  if (hasLt) return t.scoreUnder(scoreLt);
  return "";
}

/** A change between two shares in percentage points with its sign, such as "+3.2%p" or "−1.0%p". */
export function formatPercentPointDelta(delta: number, language: SiteLanguage = "ko"): string {
  const unit = language === "ko" ? "%p" : "pp";
  const points = delta * 100;
  if (!Number.isFinite(points) || Math.abs(points) < 0.05) return `0${unit}`;
  const sign = points > 0 ? "+" : "−";
  return `${sign}${Math.abs(points).toFixed(1)}${unit}`;
}

/** A clear time difference in seconds with one decimal and its sign: faster (negative) reads "−1.2초". */
export function formatSecondsDelta(seconds: number, language: SiteLanguage = "ko"): string {
  const t = messages[language];
  if (!Number.isFinite(seconds) || Math.abs(seconds) < 0.05) return t.seconds("0");
  const sign = seconds > 0 ? "+" : "−";
  return `${sign}${t.seconds(Math.abs(seconds).toFixed(1))}`;
}

/** A difference in the average party count with two decimals and its sign, such as "+0.05" or "−0.20". */
export function formatPartyCountDelta(diff: number): string {
  if (!Number.isFinite(diff) || Math.abs(diff) < 0.005) return "0";
  const sign = diff > 0 ? "+" : "−";
  return `${sign}${Math.abs(diff).toFixed(2)}`;
}

/** Human-readable Korean clear-time difference for a student (with vs without): e.g. "5분 32초 빠름", "12.4초 느림". */
export function formatClearTimeImpact(seconds: number, language: SiteLanguage = "ko"): string {
  const t = messages[language];
  if (!Number.isFinite(seconds) || Math.abs(seconds) < 0.05) return t.similarTime;
  const abs = Math.abs(seconds);
  let amount: string;
  if (abs >= 60) {
    const rounded = Math.round(abs);
    const mins = Math.floor(rounded / 60);
    const secs = rounded % 60;
    amount = secs > 0 ? t.minutesSeconds(mins, secs) : t.minutes(mins);
  } else {
    amount = t.seconds(abs.toFixed(1));
  }
  return seconds < 0 ? t.faster(amount) : t.slower(amount);
}

/** Human-readable Korean party-count difference for a student (with vs without): e.g. "평균 1.98파티 적음". */
export function formatPartyCountImpact(diff: number, language: SiteLanguage = "ko"): string {
  const t = messages[language];
  if (!Number.isFinite(diff) || Math.abs(diff) < 0.005) return t.similarPartyCount;
  const amount = Math.abs(diff).toFixed(2);
  return diff < 0 ? t.fewerParties(amount) : t.moreParties(amount);
}

/** Totals of a student's usage across a range: entries that fielded the student, by its own copy or by a helper. */
export function studentUsageRatio(usage: { ownCount: number; assistCount: number }, sampleSize: number): number {
  return sampleSize > 0 ? (usage.ownCount + usage.assistCount) / sampleSize : 0;
}

// ── Season links ──────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * A season screen path with the query that keeps the chosen defense type and the screen's own parameters. Parameters
 * with an undefined or null value are left out.
 */
export function seasonScreenPath(
  path: string,
  defenseQuery: string,
  params: Record<string, string | number | null | undefined> = {},
): string {
  const query = new URLSearchParams(defenseQuery);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) {
      query.set(key, String(value));
    }
  }
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

type ComparableRaid = {
  uid: string;
  defenseTypeSets: { primaryDefenseType: string }[];
};

/**
 * The season a comparison starts from when none is chosen: the latest earlier hosting of the same boss and terrain
 * (`sameOccurrenceRaids`, newest first) with the same defense type. Hostings that started after the current one are
 * skipped, so a past season is not compared with a later one.
 */
export function findPreviousComparableRaid<T extends ComparableRaid & { startAt: string | null }>(
  sameOccurrenceRaids: T[],
  currentStartAt: string | null,
  defenseType: string,
): T | null {
  return (
    sameOccurrenceRaids.find(
      (raid) =>
        (currentStartAt === null || raid.startAt === null || raid.startAt < currentStartAt) &&
        raid.defenseTypeSets.some((set) => set.primaryDefenseType === defenseType),
    ) ?? null
  );
}

type BossComparableRaid = ComparableRaid & {
  raidBoss: { uid: string };
  startAt: UtcIsoString | null;
  jpSchedule: { seasonIndex: number } | null;
};

/**
 * Every other hosting of the same boss with the same defense type and JP-server statistics, newest first. It spans
 * both 총력전 and 대결전 and every terrain, so a season can be compared with the other content's hosting of the fight.
 */
export function getSameBossComparableRaids<T extends BossComparableRaid>(
  allRaids: T[],
  currentRaid: BossComparableRaid,
  defenseType: string,
): T[] {
  const fallbackNow = currentRaid.startAt ?? nowUtcIso();
  return allRaids
    .filter(
      (raid) =>
        raid.raidBoss.uid === currentRaid.raidBoss.uid &&
        raid.jpSchedule !== null &&
        raid.uid !== currentRaid.uid &&
        raid.defenseTypeSets.some((set) => set.primaryDefenseType === defenseType),
    )
    .sort((a, b) => compareInstantDesc(a.startAt ?? fallbackNow, b.startAt ?? fallbackNow));
}

/** The mean number of parties per entry, weighted by entry count; null without entries. */
export function averagePartyCount(buckets: { partyCount: number; entryCount: number }[]): number | null {
  let entries = 0;
  let parties = 0;
  for (const bucket of buckets) {
    entries += bucket.entryCount;
    parties += bucket.partyCount * bucket.entryCount;
  }
  return entries > 0 ? parties / entries : null;
}

// ── Season comparison ─────────────────────────────────────────────────────────────────────────────────────────────────

export type DifficultyShareChange = { difficulty: string; previous: number; current: number; delta: number };

/** Each difficulty's share of the clears in both seasons, highest difficulty first; a missing one counts as 0%. */
export function compareDifficultyShares(
  currentLevels: Record<string, number>,
  previousLevels: Record<string, number>,
): DifficultyShareChange[] {
  const total = (levels: Record<string, number>) => Object.values(levels).reduce((sum, count) => sum + count, 0);
  const currentTotal = total(currentLevels);
  const previousTotal = total(previousLevels);
  const share = (levels: Record<string, number>, sum: number, difficulty: string) =>
    sum > 0 ? (levels[difficulty] ?? 0) / sum : 0;
  const difficulties = orderDifficulties(
    [...Object.keys(currentLevels), ...Object.keys(previousLevels)].filter(
      (difficulty) => (currentLevels[difficulty] ?? 0) > 0 || (previousLevels[difficulty] ?? 0) > 0,
    ),
  );
  return difficulties.map((difficulty) => {
    const current = share(currentLevels, currentTotal, difficulty);
    const previous = share(previousLevels, previousTotal, difficulty);
    return { difficulty, previous, current, delta: current - previous };
  });
}

export type CutlineChange = { key: string; label: string; previous: number; current: number };

/** What a cutline names, so the same line can be found in another season: a rank, a difficulty's lowest clear, or 플래티넘 컷. */
export function cutlineMatchKey(cutline: Pick<RaidCutline, "kind" | "rank" | "difficulty">): string {
  return cutline.kind === "rank"
    ? `rank:${cutline.rank}`
    : cutline.kind === "difficulty_boundary"
      ? `boundary:${cutline.difficulty}`
      : "platinum_cut";
}

/**
 * The cutlines both seasons report, matched by what they name: a rank by its rank, 플래티넘 컷 by itself, and a
 * difficulty's lowest clear by its difficulty. Rows only one season has are left out. Highest current score first.
 */
export function compareCutlines(
  current: RaidCutline[],
  previous: RaidCutline[],
  language: SiteLanguage = "ko",
): CutlineChange[] {
  const keyOf = cutlineMatchKey;
  const previousByKey = new Map(previous.map((cutline) => [keyOf(cutline), cutline]));
  return current
    .flatMap((cutline) => {
      const matched = previousByKey.get(keyOf(cutline));
      return matched
        ? [
            {
              key: keyOf(cutline),
              label: cutlineLabel(cutline, language),
              previous: matched.score,
              current: cutline.score,
            },
          ]
        : [];
    })
    .sort((left, right) => right.current - left.current);
}

export type StudentUsageChange = { studentUid: string; previous: number; current: number; delta: number };

/** Each student's usage share in both seasons and the change, for students either season fielded. */
export function compareStudentUsage(
  current: { sampleSize: number; studentUsage: { studentUid: string; ownCount: number; assistCount: number }[] },
  previous: { sampleSize: number; studentUsage: { studentUid: string; ownCount: number; assistCount: number }[] },
): StudentUsageChange[] {
  const ratios = (stats: typeof current) =>
    new Map(stats.studentUsage.map((usage) => [usage.studentUid, studentUsageRatio(usage, stats.sampleSize)]));
  const currentRatios = ratios(current);
  const previousRatios = ratios(previous);
  return [...new Set([...currentRatios.keys(), ...previousRatios.keys()])].map((studentUid) => {
    const currentRatio = currentRatios.get(studentUid) ?? 0;
    const previousRatio = previousRatios.get(studentUid) ?? 0;
    return { studentUid, previous: previousRatio, current: currentRatio, delta: currentRatio - previousRatio };
  });
}
