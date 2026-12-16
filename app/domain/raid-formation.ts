// A formation is the whole set of parties one clear used. Guides (raid_walkthroughs) and clear videos (raid_videos)
// that used the same boss, defense type, and formation are listed together under it.
//
// The key ignores the order of the parties and of the students in a party, and the raid type: guides carry no raid
// type, and the same boss, armor, and parties make the same clear in 총력전 and 대결전.

import { LEGACY_BOSS_UIDS, normalizeBossUid } from "~/domain/raid-score";

// A boss can have an older uid in stored rows (악몽 열차 is `nightmare_train` in the jp schedules and many videos, and
// `nightmare` elsewhere). Formations compare and group bosses by `normalizeBossUid`'s uid, keeping a uid it does not
// know as it is.
export function raidFormationBoss(uid: string): string {
  return normalizeBossUid(uid) ?? uid;
}

/** Every stored uid of the boss: its own and the older ones that normalize to it. */
export function raidFormationBossUids(uid: string): string[] {
  const boss = raidFormationBoss(uid);
  return [boss, ...Object.keys(LEGACY_BOSS_UIDS).filter((legacy) => LEGACY_BOSS_UIDS[legacy] === boss)];
}

export const RAID_FORMATION_SORTS = ["recent", "score"] as const;
export type RaidFormationSort = (typeof RAID_FORMATION_SORTS)[number];
export const DEFAULT_RAID_FORMATION_SORT: RaidFormationSort = "recent";

export function parseRaidFormationSort(value: string | null | undefined): RaidFormationSort {
  return RAID_FORMATION_SORTS.find((sort) => sort === value) ?? DEFAULT_RAID_FORMATION_SORT;
}

/** Each party's student uids, ignoring empty slots; parties without a student are left out. */
export type RaidFormationParties = string[][];

export function raidFormationKey(parties: RaidFormationParties): string {
  return parties
    .map((party) => [...party].sort().join(","))
    .filter((party) => party.length > 0)
    .sort()
    .join("|");
}

/** Students of the formation, one per slot, across all its parties. */
export function raidFormationStudentUids(key: string): string[] {
  return key.split("|").flatMap((party) => (party ? party.split(",") : []));
}

/** How many students a formation may borrow (조력자) and still count as one the Sensei can field, as in the ranks. */
export const RAID_FORMATION_MAX_BORROWED = 1;

/**
 * Whether the Sensei has recruited a student. Another form of a student counts as its representative, as the ranks'
 * "모집한 학생" filter reads it.
 */
export function isRecruitedStudent(
  uid: string,
  recruitedStudentTiers: Record<string, number>,
  studentForms: Record<string, { primaryUid: string }>,
): boolean {
  return Boolean(recruitedStudentTiers[studentForms[uid]?.primaryUid ?? uid]);
}

/**
 * Whether the Sensei can field a formation: its students not recruited, counted over all its parties together, are at
 * most the one helper (조력자) a raid allows.
 */
export function canFieldRaidFormation(key: string, isRecruited: (uid: string) => boolean): boolean {
  const unrecruited = raidFormationStudentUids(key).filter((uid) => !isRecruited(uid)).length;
  return unrecruited <= RAID_FORMATION_MAX_BORROWED;
}

/** One student slot of a guide or a video, with the total tier (1–9) it was cleared with, or null when unknown. */
export type RaidFormationTierSlot = { uid: string; tier: number | null };

/**
 * Whether the Sensei can clear a guide or a video with their own students' tiers and one helper (조력자). A slot is short
 * when the Sensei has not recruited its student (another form counting as its representative, as
 * `isRecruitedStudent` does) or their total tier is below the slot's; the shorts across all parties are at most the
 * helpers a raid allows. Every slot counts the same, a helper's included: a Sensei with the student at that tier uses
 * their own and borrows another. Without a known tier for every slot it is never true.
 */
export function canClearWithRecruitedTiers(
  slots: RaidFormationTierSlot[] | null,
  recruitedStudentTiers: Record<string, number>,
  studentForms: Record<string, { primaryUid: string }>,
): boolean {
  if (!slots || slots.length === 0 || slots.some((slot) => slot.tier === null)) return false;
  const short = slots.filter((slot) => {
    const tier = recruitedStudentTiers[studentForms[slot.uid]?.primaryUid ?? slot.uid];
    return !tier || tier < (slot.tier ?? Number.POSITIVE_INFINITY);
  }).length;
  return short <= RAID_FORMATION_MAX_BORROWED;
}

/** One end of a formation's score range: a video's score, and whether only its approximate score was known. */
export type RaidFormationScoreEnd = { value: number; approximate: boolean };

/** The lowest and highest scores of a formation's videos that pass the filters. */
export type RaidFormationScoreRange = { min: RaidFormationScoreEnd; max: RaidFormationScoreEnd };

/** One boss, terrain, defense type, and formation, with what its videos and guides add up to. */
export type RaidFormationEntry = {
  boss: string;
  /** The terrain the guides were written for or the videos were cleared on; null when no source tells it. */
  terrain: string | null;
  defenseType: string;
  key: string;
  /** The latest video upload or guide update; null when neither has a real date. */
  latestAt: string | null;
  /** The best video score (the exact score, else the approximate one), or null when no video has either. */
  bestScore: number | null;
  /** The videos' lowest and highest scores, or null when no video has one. */
  scoreRange: RaidFormationScoreRange | null;
  videoCount: number;
};

/** A formation's id. A formation whose terrain is unknown has an empty terrain part, apart from every known terrain. */
export function raidFormationId(entry: Pick<RaidFormationEntry, "boss" | "terrain" | "defenseType" | "key">): string {
  return `${entry.boss}:${entry.terrain ?? ""}:${entry.defenseType}:${entry.key}`;
}

function compareText(left: string, right: string) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function compareNullableDesc<T extends string | number>(left: T | null, right: T | null) {
  if (left === right) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return left < right ? 1 : -1;
}

/**
 * The order the Sensei chose: the most recent appearance first, or the best score first (ties by recency). The rest
 * only makes the order stable; the number of guides or videos never moves a formation.
 */
export function compareRaidFormations(sort: RaidFormationSort) {
  return (left: RaidFormationEntry, right: RaidFormationEntry) =>
    (sort === "score" ? compareNullableDesc(left.bestScore, right.bestScore) : 0) ||
    compareNullableDesc(left.latestAt, right.latestAt) ||
    compareText(left.boss, right.boss) ||
    compareText(left.terrain ?? "", right.terrain ?? "") ||
    compareText(left.defenseType, right.defenseType) ||
    compareText(left.key, right.key);
}

/** A video as a formation card shows it. */
export type RaidFormationCardVideo = {
  youtubeId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  /** Null when YouTube gave no real date. */
  publishedAt: string | null;
  raidType: string;
  score: number | null;
  /** Shown, marked as approximate, only when the exact score is unknown. */
  approximateScore: number | null;
  rank: number | null;
  /** Whether the signed-in Sensei can clear it with their students' tiers (`canClearWithRecruitedTiers`). */
  clearableWithTiers: boolean;
};

/** A guide as a formation card lists it. */
export type RaidFormationCardGuide = {
  uid: string;
  title: string;
  author: string | null;
  updatedAt: string;
  isAuto: boolean;
  visibility: "public" | "unlisted" | "private";
  liked: boolean;
  likeCount: number;
  canLike: boolean;
  /** Whether the signed-in Sensei can clear it with their students' tiers (`canClearWithRecruitedTiers`). */
  clearableWithTiers: boolean;
};

export type RaidFormationCard = {
  id: string;
  boss: string;
  bossName: string | null;
  /** The card's terrain, or null for the videos whose terrain no source tells; its next videos are asked for by it. */
  terrain: string | null;
  defenseType: string;
  /** `raidFormationKey` of the parties; the card's next videos are asked for by it. */
  key: string;
  latestAt: string | null;
  bestScore: number | null;
  scoreRange: RaidFormationScoreRange | null;
  videoCount: number;
  parties: RaidFormationParties;
  guides: RaidFormationCardGuide[];
  /** The first videos in the chosen order; the rest load on request. */
  videos: RaidFormationCardVideo[];
  /** Where the next videos start, or null when the card shows them all. */
  nextCursor: string | null;
};

/** A card's next videos, as `/api/raid-formation-videos` returns them, and where the ones after them start. */
export type RaidFormationVideosData = { videos: RaidFormationCardVideo[]; nextCursor: string | null };

/**
 * A video's place in its formation's order: what `raidFormationVideoCursor` encodes and the next page starts after. The
 * score is the one the order uses: the exact score, else the approximate one.
 */
export type RaidFormationVideoPosition = { score: number | null; publishedAt: string | null; youtubeId: string };

export function raidFormationVideoCursor(position: RaidFormationVideoPosition): string {
  return JSON.stringify([position.score, position.publishedAt, position.youtubeId]);
}

/** The position a cursor names, or null when it is not one `raidFormationVideoCursor` made. */
export function parseRaidFormationVideoCursor(cursor: string | null): RaidFormationVideoPosition | null {
  if (!cursor) return null;
  try {
    const value: unknown = JSON.parse(cursor);
    if (!Array.isArray(value) || value.length !== 3) return null;
    const [score, publishedAt, youtubeId] = value;
    if (score !== null && !Number.isSafeInteger(score)) return null;
    if (publishedAt !== null && (typeof publishedAt !== "string" || Number.isNaN(Date.parse(publishedAt)))) return null;
    if (typeof youtubeId !== "string" || youtubeId.length === 0) return null;
    return { score, publishedAt, youtubeId };
  } catch {
    return null;
  }
}
