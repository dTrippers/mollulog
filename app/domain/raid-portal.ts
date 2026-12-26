// The raid index (/raids): seasons, their platinum clears and student usage, as plain data the loader serializes and the
// screen filters on the client. Nothing here reads a clock or a network.

import type { GameTextLanguage } from "~/lib/game-text";

export type RaidPortalRaidType = "total_assault" | "elimination";
export type RaidPortalDefenseType = "light" | "heavy" | "special" | "elastic";
export type RaidPortalStudentRole = "striker" | "special";

export const RAID_PORTAL_DEFENSE_TYPES: readonly RaidPortalDefenseType[] = ["light", "heavy", "special", "elastic"];

export type RaidPortalSeason = {
  // `${raidType}:${seasonIndex}`, the Korean server's season.
  key: string;
  raidType: RaidPortalRaidType;
  seasonIndex: number;
  startAt: string;
  endAt: string | null;
  terrain: string | null;
  bossUid: string;
  bossName: string | null;
  // Set when the boss name is not in the language of the page.
  bossNameLanguage?: GameTextLanguage;
  // One entry per armor the season runs, in the order BAQL lists them, with the highest difficulty open to it.
  defenses: { defenseType: string; difficulty: string | null }[];
  // A season MolluLog forecasts from the Japanese server's schedule; its dates may still change.
  isForecast: boolean;
};

// One armor of one season: the Ranks API's unit. Counts are over the top platinum clears of the Japanese season the
// Korean season follows.
export type RaidPortalBattle = {
  seasonKey: string;
  defenseType: string;
  // Platinum clears by difficulty; their sum is the battle's sample size.
  clearLevels: Record<string, number>;
  // Own and assist slots per student.
  studentCounts: Record<string, number>;
};

export function raidPortalSeasonKey(raidType: string, seasonIndex: number) {
  return `${raidType}:${seasonIndex}`;
}

export function battleSampleSize(battle: Pick<RaidPortalBattle, "clearLevels">): number {
  return Object.values(battle.clearLevels).reduce((sum, count) => sum + count, 0);
}

export type RaidPortalSeasonState = "ongoing" | "upcoming" | "ended";

export function raidPortalSeasonState(
  season: Pick<RaidPortalSeason, "startAt" | "endAt">,
  now: string,
): RaidPortalSeasonState {
  const nowMs = Date.parse(now);
  if (Date.parse(season.startAt) > nowMs) return "upcoming";
  if (season.endAt && Date.parse(season.endAt) > nowMs) return "ongoing";
  return "ended";
}

// The season the page leads with: the running one, else the nearest upcoming one. Two running seasons give the one that
// started first.
export function pickFeaturedSeason<T extends Pick<RaidPortalSeason, "startAt" | "endAt">>(
  seasons: T[],
  now: string,
): T | null {
  const byStart = [...seasons].sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  return (
    byStart.find((season) => raidPortalSeasonState(season, now) === "ongoing") ??
    byStart.find((season) => raidPortalSeasonState(season, now) === "upcoming") ??
    null
  );
}

// ── Platinum clear difficulty ─────────────────────────────────────────────────────────────────────────────────────

// The difficulties the platinum clear bars show, hardest first. Lower difficulties are not platinum.
export const PLATINUM_CLEAR_LEVELS = ["lunatic", "torment", "insane"] as const;
export type PlatinumClearLevel = (typeof PLATINUM_CLEAR_LEVELS)[number];

export type PlatinumClearShares = {
  sampleSize: number;
  shares: Record<PlatinumClearLevel, number>;
};

// The share of each difficulty among the battles' platinum clears, or null with no clears.
export function platinumClearShares(battles: Pick<RaidPortalBattle, "clearLevels">[]): PlatinumClearShares | null {
  const totals: Record<string, number> = {};
  for (const battle of battles) {
    for (const [level, count] of Object.entries(battle.clearLevels)) {
      totals[level] = (totals[level] ?? 0) + count;
    }
  }
  const sampleSize = Object.values(totals).reduce((sum, count) => sum + count, 0);
  if (sampleSize <= 0) return null;
  return {
    sampleSize,
    shares: {
      lunatic: (totals.lunatic ?? 0) / sampleSize,
      torment: (totals.torment ?? 0) / sampleSize,
      insane: (totals.insane ?? 0) / sampleSize,
    },
  };
}

// ── Student usage ─────────────────────────────────────────────────────────────────────────────────────────────────

export type RaidPortalUsagePeriod = "next" | "6m" | "1y" | "2y";

export const RAID_PORTAL_USAGE_PERIOD_DAYS: Record<Exclude<RaidPortalUsagePeriod, "next">, number> = {
  "6m": 183,
  "1y": 365,
  "2y": 730,
};

export const RAID_PORTAL_USAGE_WINDOW_DAYS = RAID_PORTAL_USAGE_PERIOD_DAYS["2y"];

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type RaidPortalUsageFilter = {
  period: RaidPortalUsagePeriod;
  raidType: RaidPortalRaidType | null;
  defenseType: string | null;
  role: RaidPortalStudentRole | null;
};

export type RaidPortalUsageColumn = {
  season: RaidPortalSeason;
  // The season's battles under the armor filter, in the order of RAID_PORTAL_DEFENSE_TYPES.
  battles: RaidPortalBattle[];
  sampleSize: number;
};

// Whether a season belongs to the period: "next" is every season yet to start; the others are the seasons that started
// within that many days up to now, the running one included.
export function isInUsagePeriod(season: Pick<RaidPortalSeason, "startAt">, period: RaidPortalUsagePeriod, now: string) {
  const startMs = Date.parse(season.startAt);
  const nowMs = Date.parse(now);
  if (period === "next") return startMs > nowMs;
  return startMs <= nowMs && startMs >= nowMs - RAID_PORTAL_USAGE_PERIOD_DAYS[period] * MS_PER_DAY;
}

function defenseOrder(defenseType: string) {
  const index = RAID_PORTAL_DEFENSE_TYPES.indexOf(defenseType as RaidPortalDefenseType);
  return index < 0 ? RAID_PORTAL_DEFENSE_TYPES.length : index;
}

// The board's columns: one per season in the period and of the type, oldest first, with the battles of the armor. A
// season without any such battle with clears has no column.
export function selectUsageColumns(
  seasons: RaidPortalSeason[],
  battles: RaidPortalBattle[],
  filter: Pick<RaidPortalUsageFilter, "period" | "raidType" | "defenseType">,
  now: string,
): RaidPortalUsageColumn[] {
  const battlesBySeason = new Map<string, RaidPortalBattle[]>();
  for (const battle of battles) {
    if (filter.defenseType && battle.defenseType !== filter.defenseType) continue;
    if (battleSampleSize(battle) <= 0) continue;
    const list = battlesBySeason.get(battle.seasonKey) ?? [];
    list.push(battle);
    battlesBySeason.set(battle.seasonKey, list);
  }
  return seasons
    .filter(
      (season) =>
        (!filter.raidType || season.raidType === filter.raidType) && isInUsagePeriod(season, filter.period, now),
    )
    .flatMap((season) => {
      const seasonBattles = battlesBySeason.get(season.key);
      if (!seasonBattles?.length) return [];
      const sorted = [...seasonBattles].sort((a, b) => defenseOrder(a.defenseType) - defenseOrder(b.defenseType));
      return [
        { season, battles: sorted, sampleSize: sorted.reduce((sum, battle) => sum + battleSampleSize(battle), 0) },
      ];
    })
    .sort((a, b) => Date.parse(a.season.startAt) - Date.parse(b.season.startAt));
}

export type RaidPortalSeasonUsage = {
  // Slots over clears for the season's battles under the filter together.
  rate: number;
  // The same for each battle on its own.
  byDefense: { defenseType: string; rate: number }[];
};

export type RaidPortalUsageRow = {
  studentUid: string;
  // The mean of the season rates over every column; a season the student was not used in counts as 0.
  average: number;
  // How many of the columns used the student.
  usedSeasonCount: number;
  bySeason: Record<string, RaidPortalSeasonUsage>;
};

// `studentRoles` holds the listed students; usage keyed by any other uid (an unknown student or another form) stays out.
export function aggregateStudentUsage(
  columns: RaidPortalUsageColumn[],
  studentRoles: Record<string, string | undefined>,
  role: RaidPortalStudentRole | null,
): RaidPortalUsageRow[] {
  const rows = new Map<string, RaidPortalUsageRow>();
  for (const column of columns) {
    if (column.sampleSize <= 0) continue;
    const seasonCounts = new Map<string, { count: number; byDefense: { defenseType: string; rate: number }[] }>();
    for (const battle of column.battles) {
      const sampleSize = battleSampleSize(battle);
      for (const [studentUid, count] of Object.entries(battle.studentCounts)) {
        if (count <= 0) continue;
        const entry = seasonCounts.get(studentUid) ?? { count: 0, byDefense: [] };
        entry.count += count;
        entry.byDefense.push({ defenseType: battle.defenseType, rate: count / sampleSize });
        seasonCounts.set(studentUid, entry);
      }
    }
    for (const [studentUid, entry] of seasonCounts) {
      const row = rows.get(studentUid) ?? { studentUid, average: 0, usedSeasonCount: 0, bySeason: {} };
      row.bySeason[column.season.key] = { rate: entry.count / column.sampleSize, byDefense: entry.byDefense };
      row.usedSeasonCount += 1;
      rows.set(studentUid, row);
    }
  }
  const columnCount = columns.length;
  return [...rows.values()]
    .filter((row) => studentRoles[row.studentUid] !== undefined && (!role || studentRoles[row.studentUid] === role))
    .map((row) => ({
      ...row,
      average:
        columnCount > 0 ? Object.values(row.bySeason).reduce((sum, usage) => sum + usage.rate, 0) / columnCount : 0,
    }));
}

// By the focused season's rate when one is chosen, else by the average; ties go to the higher average, then to the
// student used in more seasons, then to the uid so the order is stable.
export function sortUsageRows(rows: RaidPortalUsageRow[], focusSeasonKey: string | null): RaidPortalUsageRow[] {
  const value = (row: RaidPortalUsageRow) => (focusSeasonKey ? (row.bySeason[focusSeasonKey]?.rate ?? 0) : row.average);
  return [...rows].sort(
    (a, b) =>
      value(b) - value(a) ||
      b.average - a.average ||
      b.usedSeasonCount - a.usedSeasonCount ||
      a.studentUid.localeCompare(b.studentUid),
  );
}

// The heat step of a cell, 0 (used, rarely) to 5 (nearly every clear).
export function usageHeatLevel(rate: number): 0 | 1 | 2 | 3 | 4 | 5 {
  if (rate >= 0.9) return 5;
  if (rate >= 0.7) return 4;
  if (rate >= 0.5) return 3;
  if (rate >= 0.3) return 2;
  if (rate >= 0.15) return 1;
  return 0;
}

// "34%", or "<1%" for a use that rounds to nothing.
export function formatUsageRate(rate: number): string {
  if (rate > 0 && rate < 0.005) return "<1%";
  return `${Math.round(rate * 100)}%`;
}

// A share of clears: "24%", or "–" when no clear was at that difficulty.
export function formatClearShare(share: number): string {
  if (share <= 0) return "–";
  if (share < 0.005) return "<1%";
  return `${Math.round(share * 100)}%`;
}

// The smallest share of a battle's clears a student keeps in the loader's data. Smaller uses show as no use: they are
// under the board's 1% display step, and leaving them out keeps the page's data small.
export const RAID_PORTAL_MIN_STORED_RATE = 0.001;

export function compactStudentCounts(
  studentCounts: Record<string, number>,
  sampleSize: number,
): Record<string, number> {
  if (sampleSize <= 0) return {};
  const minCount = sampleSize * RAID_PORTAL_MIN_STORED_RATE;
  return Object.fromEntries(Object.entries(studentCounts).filter(([, count]) => count >= minCount));
}
