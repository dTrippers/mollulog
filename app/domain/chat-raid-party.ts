import type { PartySlotView } from "~/domain/raid-party";
import { raidSeasonPagePath } from "~/domain/raid";
import { RANKS_PER_PAGE, raidRankStudentParam } from "~/domain/raid-rank-filter";
import { formatClearTimeMillisec, scoreToClearTime } from "~/domain/raid-season-detail";
import type { AnswerBlock, AnswerPartyCondition, AnswerPartyPage } from "~/models/al1s-question-contract";

// The raid party card of an AL-1S answer: one ranked record, drawn as the ranks screen draws it, and the address of the
// ranks screen that shows the same records.

export type RaidPartyBlock = Extract<AnswerBlock, { type: "raid_party" }>;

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
 * The difficulty and the clear time of a card's score, from its boss's score table. Null when the card has no boss or
 * the table cannot place the score: the card then shows the score alone.
 */
export function raidPartyDifficultyAndTime(block: RaidPartyBlock): { difficulty: string; time: string } | null {
  if (block.boss === undefined) return null;
  const placed = scoreToClearTime({ bossUid: block.boss, score: block.score, bands: [], timeBudgetSec: 0 });
  return placed ? { difficulty: placed.difficulty, time: formatClearTimeMillisec(placed.clearTimeMillisec) } : null;
}

/** The formation of a card in words, for the copy of an answer. */
export function raidPartyCopyText(block: RaidPartyBlock): string {
  const lines = block.parties.map((party, index) => {
    const students = party.flatMap((student) =>
      student === null
        ? []
        : [
            `${student.name} ${student.studentTier}성${student.weaponTier > 0 ? `·전용무기 ${student.weaponTier}성` : ""}${student.isAssist ? "(조력)" : ""}`,
          ],
    );
    return `- ${index + 1}파티: ${students.join(", ")}`;
  });
  return [`${block.rank.toLocaleString("ko-KR")}위 기록 (점수 ${block.score.toLocaleString("ko-KR")}점)`, ...lines].join("\n");
}
