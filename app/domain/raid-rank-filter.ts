import { convertTier } from "~/lib/ranks/ranks";
import type { RaidPartyStudentMap } from "./raid-party";

export type RaidRankStudentFilter = { uid: string; tiers: number[] };

/** Records on a page of the ranks screen. */
export const RANKS_PER_PAGE = 10;

/** The query parameter of a student a link includes in or excludes from the ranks screen: `uid`, or `uid:tier`. */
export function raidRankStudentParam({ uid, tier }: { uid: string; tier: number | null }): string {
  return tier === null ? uid : `${uid}:${tier}`;
}

function parseRaidRankStudentParam(value: string): { uid: string; tier: number | null } | null {
  const match = /^([^:\s]+)(?::(\d+))?$/.exec(value.trim());
  if (!match) return null;
  if (match[2] === undefined) return { uid: match[1] as string, tier: null };
  // The total tier: 1–5 stars, 6–9 exclusive weapon levels 1–4.
  const tier = Number(match[2]);
  return tier >= 1 && tier <= 9 ? { uid: match[1] as string, tier } : null;
}

function parseRaidRankStudentParams(values: string[]): RaidRankStudentFilter[] {
  const students: RaidRankStudentFilter[] = [];
  for (const value of values) {
    const parsed = parseRaidRankStudentParam(value);
    if (!parsed) continue;
    const found = students.find((student) => student.uid === parsed.uid);
    if (!found) {
      students.push({ uid: parsed.uid, tiers: parsed.tier === null ? [] : [parsed.tier] });
    } else if (parsed.tier === null || found.tiers.length === 0) {
      // A student named without a tier is any tier, which the tiers named beside it do not narrow.
      found.tiers = [];
    } else if (!found.tiers.includes(parsed.tier)) {
      found.tiers.push(parsed.tier);
    }
  }
  return students;
}

/**
 * The students a link to the ranks screen includes and excludes: every `include` and `exclude` parameter, each `uid` for
 * any tier or `uid:tier` for one total tier. A parameter that is neither is skipped.
 */
export function parseRaidRankStudentLinkParams(searchParams: URLSearchParams): {
  includeStudents: RaidRankStudentFilter[];
  excludeStudents: RaidRankStudentFilter[];
} {
  return {
    includeStudents: parseRaidRankStudentParams(searchParams.getAll("include")),
    excludeStudents: parseRaidRankStudentParams(searchParams.getAll("exclude")),
  };
}

export type RaidRankFilterState = {
  filterNotOwned: boolean;
  allowBorrowedStudent: boolean;
  exactParties: string[][];
  includeStudents: RaidRankStudentFilter[];
  excludeStudents: RaidRankStudentFilter[];
  // A difficulty key from the season's data, such as "torment". Null for every difficulty.
  difficulty: string | null;
};

/** Adds a student to a filter list, or replaces its tiers when the list has it. */
export function mergeFilteredStudents(
  prev: RaidRankStudentFilter[],
  toMerge: RaidRankStudentFilter,
): RaidRankStudentFilter[] {
  let found = false;
  const results = prev.map((student) => {
    if (student.uid === toMerge.uid) {
      found = true;
      return { ...student, tiers: toMerge.tiers };
    }
    return student;
  });
  if (!found) {
    results.push(toMerge);
  }
  return results;
}

/**
 * Adds one tier of a student to the exclusions and keeps the tiers excluded before it. A student already excluded at
 * any tier stays so.
 */
export function addExcludedStudentTier(
  prev: RaidRankStudentFilter[],
  { uid, tier }: { uid: string; tier: number },
): RaidRankStudentFilter[] {
  const tiers = prev.find((student) => student.uid === uid)?.tiers;
  if (tiers && (tiers.length === 0 || tiers.includes(tier))) return prev;
  return mergeFilteredStudents(prev, { uid, tiers: [...(tiers ?? []), tier] });
}

type RaidRankApiStudentFilter = {
  uid: string;
  tiers: Array<[number] | [number, number]>;
  borrowable?: true;
};

/**
 * The Ranks API request filter of the rank filter state. The caller gives the score range of the chosen difficulty,
 * which comes from the season's clear time bands.
 */
export function buildRaidRankApiFilter({
  filterState,
  allStudents,
  recruitedStudentTiers,
  signedIn,
  score,
}: {
  filterState: RaidRankFilterState;
  allStudents: RaidPartyStudentMap;
  recruitedStudentTiers: Record<string, number>;
  signedIn: boolean;
  score?: { gte?: number; lt?: number };
}) {
  const borrowMode = signedIn && filterState.filterNotOwned && filterState.allowBorrowedStudent;
  const toApiStudentFilter = (student: RaidRankStudentFilter): RaidRankApiStudentFilter => ({
    uid: student.uid,
    tiers: student.tiers.map((totalTier) => {
      const { tier, weaponTier } = convertTier(totalTier);
      // The API reads [5] as five stars with any exclusive weapon level, and [5, 0] as five stars without the weapon.
      return tier === 5 ? [tier, weaponTier ?? 0] : [tier];
    }),
  });
  const includeStudents = filterState.includeStudents.map(toApiStudentFilter);
  const excludeStudents = filterState.excludeStudents.map(toApiStudentFilter);

  if (signedIn && filterState.filterNotOwned) {
    const unownedStudentUids = Object.entries(allStudents)
      .filter(([uid, student]) => !recruitedStudentTiers[student.primaryUid ?? uid])
      .map(([uid]) => uid);
    const existingExcludeUids = new Set(excludeStudents.map((student) => student.uid));
    const allTierExcludeUids = new Set(
      excludeStudents.filter((student) => student.tiers.length === 0).map((student) => student.uid),
    );
    for (const uid of unownedStudentUids) {
      if (borrowMode && !allTierExcludeUids.has(uid)) {
        excludeStudents.push({ uid, tiers: [], borrowable: true });
      } else if (!borrowMode && !existingExcludeUids.has(uid)) {
        excludeStudents.push({ uid, tiers: [] });
      }
    }
  }

  return {
    exactParties: filterState.exactParties,
    includeStudents,
    excludeStudents,
    score,
    ...(borrowMode ? { maxBorrowedSlots: 1 as const } : {}),
    showUnrecruitedStudents: borrowMode,
  };
}

/** The score range of a difficulty from the season's clear time bands. Undefined when no band names it. */
export function difficultyScoreRange(
  difficulty: string | null,
  bands: { difficulty: string; minScore: number; maxScore: number }[],
): { gte: number; lt: number } | undefined {
  if (!difficulty) return undefined;
  const band = bands.find((item) => item.difficulty === difficulty);
  return band ? { gte: band.minScore, lt: band.maxScore + 1 } : undefined;
}

type FilterSlot = { uid: string | null; tier: number | null; unrecruited: boolean };

function slotMatches(slot: FilterSlot, filter: RaidRankStudentFilter): boolean {
  return (
    slot.uid === filter.uid && (filter.tiers.length === 0 || (slot.tier !== null && filter.tiers.includes(slot.tier)))
  );
}

/**
 * Whether a popular formation passes the rank filter: every included student is in it, no excluded student is, its
 * party count matches, and, for a Sensei who hides unrecruited students, no unrecruited student is in it (one with
 * 조력자 1명 허용).
 */
export function formationMatchesFilter({
  parties,
  filterState,
  signedIn,
  partyCount,
}: {
  parties: FilterSlot[][];
  filterState: Pick<
    RaidRankFilterState,
    "includeStudents" | "excludeStudents" | "filterNotOwned" | "allowBorrowedStudent"
  >;
  signedIn: boolean;
  partyCount: { eq?: number; gte?: number } | null;
}): boolean {
  if (partyCount?.eq !== undefined && parties.length !== partyCount.eq) return false;
  if (partyCount?.gte !== undefined && parties.length < partyCount.gte) return false;
  const slots = parties.flat().filter((slot) => slot.uid !== null);
  if (!filterState.includeStudents.every((filter) => slots.some((slot) => slotMatches(slot, filter)))) return false;
  if (filterState.excludeStudents.some((filter) => slots.some((slot) => slotMatches(slot, filter)))) return false;
  if (signedIn && filterState.filterNotOwned) {
    const unrecruited = slots.filter((slot) => slot.unrecruited).length;
    if (unrecruited > (filterState.allowBorrowedStudent ? 1 : 0)) return false;
  }
  return true;
}
