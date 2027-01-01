import { raidSeasonPagePath } from "~/domain/raid";
import { buildExactPartiesPath } from "~/domain/raid-exact-parties";
import type { PartySlotView } from "~/domain/raid-party";
import { RANKS_PER_PAGE, raidRankStudentParam } from "~/domain/raid-rank-filter";
import { formatClearTimeMillisec, scoreToClearTime } from "~/domain/raid-season-detail";
import type { AnswerBlock, AnswerPartyCondition, AnswerPartyPage } from "~/models/al1s-question-contract";

// The formation cards of an AL-1S answer, drawn as the raid screens draw them: one ranked record or one popular
// formation, and the address of the ranks screen that shows the same records.

export type RaidPartyBlock = Extract<AnswerBlock, { type: "raid_party" }>;
export type RaidComboBlock = Extract<AnswerBlock, { type: "raid_combo" }>;

// A condition as the ranks screen reads it: one total tier (1–5 stars, 6–9 exclusive weapon levels 1–4), or none for any
// tier. A 5-star condition without a weapon tier is the total tier 5, which the screen matches whatever its weapon tier.
function conditionParam({ uid, studentTier, weaponTier }: AnswerPartyCondition): string {
  if (weaponTier !== null) return raidRankStudentParam({ uid, tier: 5 + weaponTier });
  return raidRankStudentParam({ uid, tier: studentTier });
}

/**
 * The address of the ranks screen of a card's season with the card's conditions: the page of a rank, the bounds of a
 * score range, or every student of a student filter. It names the defense type, so a season with several sets opens the
 * one the record belongs to. Null when the season has no page.
 */
export function raidRanksPath(page: AnswerPartyPage, rank: number): string | null {
  const seasonPath = raidSeasonPagePath(page);
  if (seasonPath === null) return null;
  const query = new URLSearchParams({ defenseType: page.defenseType });
  const { lookup } = page;
  if (lookup.type === "rank") {
    const pageNumber = Math.ceil(rank / RANKS_PER_PAGE);
    if (pageNumber > 1) query.set("page", String(pageNumber));
  } else if (lookup.type === "score_range") {
    query.set("scoreGte", String(lookup.scoreGte));
    query.set("scoreLt", String(lookup.scoreLt));
  } else {
    for (const condition of lookup.include) query.append("include", conditionParam(condition));
    for (const condition of lookup.exclude) query.append("exclude", conditionParam(condition));
  }
  return `${seasonPath}/ranks?${query.toString()}`;
}

/**
 * The address each block's button leads to, by block. When several cards of an answer lead to the same address, only the
 * last of them has the button; a block that is no card, or has no page, has none.
 */
export function raidPartyButtonPaths(blocks: readonly AnswerBlock[]): Array<string | null> {
  const paths = blocks.map((block) => (block.type === "raid_party" && block.page ? raidRanksPath(block.page, block.rank) : null));
  return paths.map((path, index) => (path !== null && paths.lastIndexOf(path) === index ? path : null));
}

/** The party rows of a card, with each student's total tier. */
export function raidPartySlots(block: RaidPartyBlock): PartySlotView[][] {
  return block.parties.map((party) =>
    party.map(
      (student): PartySlotView =>
        student
          ? {
              uid: student.uid,
              name: student.name,
              tier: student.studentTier + student.weaponTier,
              isAssist: student.isAssist,
              unrecruited: false,
            }
          : { uid: null, name: null, tier: null, isAssist: false, unrecruited: false },
    ),
  );
}

/**
 * The difficulty and the clear time of a score, from its boss's score table. Null when the boss is unknown or the table
 * cannot place the score: the card then shows the score alone.
 */
export function raidPartyDifficultyAndTime({
  boss,
  score,
}: {
  boss?: string;
  score: number;
}): { difficulty: string; time: string } | null {
  if (boss === undefined) return null;
  const placed = scoreToClearTime({ bossUid: boss, score, bands: [], timeBudgetSec: 0 });
  return placed ? { difficulty: placed.difficulty, time: formatClearTimeMillisec(placed.clearTimeMillisec) } : null;
}

/** The party rows of a popular formation, which has no growth, assist or ownership. */
export function raidComboSlots(block: RaidComboBlock): PartySlotView[][] {
  return block.parties.map((party) =>
    party.map((student) => ({
      uid: student?.uid ?? null,
      name: student?.name ?? null,
      tier: null,
      isAssist: false,
      unrecruited: false,
    })),
  );
}

/**
 * The address of the ranks screen with the records of exactly this formation, as the 인기 조합 screen links to it. Null
 * when the card has no page or the season has none.
 */
export function raidComboRanksPath({ page, parties }: RaidComboBlock): string | null {
  const seasonPath = page ? raidSeasonPagePath(page) : null;
  if (!page || seasonPath === null) return null;
  const query = new URLSearchParams({ defenseType: page.defenseType });
  return buildExactPartiesPath(
    `${seasonPath}/ranks?${query.toString()}`,
    parties.map((party) => party.flatMap((student) => (student ? [student.uid] : []))),
  );
}
