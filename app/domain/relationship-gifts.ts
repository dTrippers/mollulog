import type { GameTextLanguage } from "~/lib/game-text";
import { RELATIONSHIP_ITEMS } from "~/models/constants";
import { getAccumulatedRelationshipExpForLevel, RELATIONSHIP_EXP_TABLE } from "./relationship-level";

export type StudentFavoriteGift = {
  favorited: boolean;
  favoriteLevel: number;
  exp: number;
  item: { uid: string; name: string; nameLanguage?: GameTextLanguage; rarity: number };
};

export type RelationshipGiftQuantityBreakdown = {
  requiredQuantities: Record<string, number>;
  breakdowns: Record<
    string,
    Array<{ studentUid: string; name: string; nameLanguage?: GameTextLanguage; quantity: number }>
  >;
};

// One of the eight fixed ways to fill the EXP that is still missing: a gift of one reaction level, a cafe visit, or a
// schedule. `RELATIONSHIP_ITEMS` defines the order and the EXP of each.
export type RelationshipRequiredGift = {
  key: string;
  type: "item" | "cafe" | "schedule";
  name: string;
  exp: number;
  favoriteLevel: number | null;
  rarity: number | null;
  quantity: number;
};

// Every count uses the EXP that is still missing after the gifts already entered or owned, never the EXP the student
// would need from nothing, so the cells and the result above them always agree.
export function getRelationshipRequiredGifts(remainingExp: number): RelationshipRequiredGift[] {
  const missingExp = Math.max(remainingExp, 0);
  return RELATIONSHIP_ITEMS.map((entry) => {
    const type = entry.type as RelationshipRequiredGift["type"];
    const item = "item" in entry ? entry.item : null;
    return {
      key: `${type}-${entry.name}-${entry.exp}`,
      type,
      name: entry.name,
      exp: entry.exp,
      favoriteLevel: item?.favoriteLevel ?? null,
      rarity: item?.rarity ?? null,
      quantity: Math.ceil(missingExp / entry.exp),
    };
  });
}

export function getAvailableOwnedGiftQuantities(
  ownedQuantities: Record<string, number>,
  breakdowns: RelationshipGiftQuantityBreakdown["breakdowns"],
  currentStudentUid: string,
  excludeOtherStudents: boolean,
): Record<string, number> {
  return Object.fromEntries(
    Object.entries(ownedQuantities).map(([itemUid, ownedQuantity]) => {
      const allocatedToOthers = excludeOtherStudents
        ? (breakdowns[itemUid] ?? [])
            .filter((entry) => entry.studentUid !== currentStudentUid)
            .reduce((total, entry) => total + entry.quantity, 0)
        : 0;
      return [itemUid, Math.max(ownedQuantity - allocatedToOthers, 0)];
    }),
  );
}

export function getOwnedGiftPlanQuantities(
  favoriteItems: readonly Pick<StudentFavoriteGift, "item">[] | null | undefined,
  ownedQuantities: Record<string, number> | null,
): Record<string, number> {
  if (!favoriteItems || !ownedQuantities) return {};
  return Object.fromEntries(
    favoriteItems
      .map(({ item }) => [item.uid, ownedQuantities[item.uid] ?? 0] as const)
      .filter(([, quantity]) => quantity > 0),
  );
}

export function getRelationshipGiftQuantityBreakdown(
  students: readonly { uid: string; name: string; nameLanguage?: GameTextLanguage; items: Record<string, number> }[],
): RelationshipGiftQuantityBreakdown {
  const requiredQuantities: Record<string, number> = {};
  const breakdowns: RelationshipGiftQuantityBreakdown["breakdowns"] = {};
  for (const student of students) {
    for (const [itemUid, quantity] of Object.entries(student.items)) {
      if (quantity <= 0) continue;
      requiredQuantities[itemUid] = (requiredQuantities[itemUid] ?? 0) + quantity;
      breakdowns[itemUid] = [
        ...(breakdowns[itemUid] ?? []),
        {
          studentUid: student.uid,
          name: student.name,
          ...(student.nameLanguage ? { nameLanguage: student.nameLanguage } : {}),
          quantity,
        },
      ];
    }
  }
  for (const entries of Object.values(breakdowns)) {
    entries.sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, "ko"));
  }
  return { requiredQuantities, breakdowns };
}

export function getRelationshipLevelForExp(exp: number): number {
  const nextLevel = RELATIONSHIP_EXP_TABLE.find((entry) => entry.accumulatedExp > exp);
  return nextLevel ? nextLevel.level - 1 : (RELATIONSHIP_EXP_TABLE.at(-1)?.level ?? 100);
}

export type RelationshipShortfallSummary = {
  expectedExp: number;
  expectedLevel: number;
  // Null at the highest rank, where no next rank exists.
  nextRankExp: number | null;
  // The EXP still missing for the target after the gifts. Zero once the target is reached.
  remainingExp: number;
  excessExp: number;
  reached: boolean;
  // EXP from the gifts that counts toward the target, and the EXP the target needs from the current EXP.
  coveredExp: number;
  totalExp: number;
};

// A rank or a target that is not entered holds the calculation: the result is null, never a zero.
export function getRelationshipShortfallSummary(input: {
  currentLevel: number | null;
  currentExp: number | null;
  targetLevel: number | null;
  giftExp: number;
}): RelationshipShortfallSummary | null {
  if (input.currentLevel == null || input.targetLevel == null) return null;
  const currentExp = input.currentExp ?? getAccumulatedRelationshipExpForLevel(input.currentLevel);
  const expectedExp = currentExp + input.giftExp;
  const expectedLevel = getRelationshipLevelForExp(expectedExp);
  const targetExp = getAccumulatedRelationshipExpForLevel(input.targetLevel);
  const remainingExp = targetExp - expectedExp;
  const nextRankExp =
    expectedLevel >= 100 ? null : getAccumulatedRelationshipExpForLevel(expectedLevel + 1) - expectedExp;
  const totalExp = Math.max(targetExp - currentExp, 0);
  return {
    expectedExp,
    expectedLevel,
    nextRankExp,
    remainingExp: Math.max(remainingExp, 0),
    excessExp: Math.max(-remainingExp, 0),
    reached: remainingExp <= 0,
    coveredExp: Math.min(Math.max(input.giftExp, 0), totalExp),
    totalExp,
  };
}
