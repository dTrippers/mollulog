import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";

export const RELATIONSHIP_EXP_TABLE = [
  { level: 1, expToNext: 15, accumulatedExp: 0 },
  { level: 2, expToNext: 30, accumulatedExp: 15 },
  { level: 3, expToNext: 30, accumulatedExp: 45 },
  { level: 4, expToNext: 35, accumulatedExp: 75 },
  { level: 5, expToNext: 35, accumulatedExp: 110 },
  { level: 6, expToNext: 35, accumulatedExp: 145 },
  { level: 7, expToNext: 40, accumulatedExp: 180 },
  { level: 8, expToNext: 40, accumulatedExp: 220 },
  { level: 9, expToNext: 40, accumulatedExp: 260 },
  { level: 10, expToNext: 60, accumulatedExp: 300 },
  { level: 11, expToNext: 90, accumulatedExp: 360 },
  { level: 12, expToNext: 105, accumulatedExp: 450 },
  { level: 13, expToNext: 120, accumulatedExp: 555 },
  { level: 14, expToNext: 140, accumulatedExp: 675 },
  { level: 15, expToNext: 160, accumulatedExp: 815 },
  { level: 16, expToNext: 180, accumulatedExp: 975 },
  { level: 17, expToNext: 205, accumulatedExp: 1155 },
  { level: 18, expToNext: 230, accumulatedExp: 1360 },
  { level: 19, expToNext: 255, accumulatedExp: 1590 },
  { level: 20, expToNext: 285, accumulatedExp: 1845 },
  { level: 21, expToNext: 315, accumulatedExp: 2130 },
  { level: 22, expToNext: 345, accumulatedExp: 2445 },
  { level: 23, expToNext: 375, accumulatedExp: 2790 },
  { level: 24, expToNext: 410, accumulatedExp: 3165 },
  { level: 25, expToNext: 445, accumulatedExp: 3575 },
  { level: 26, expToNext: 480, accumulatedExp: 4020 },
  { level: 27, expToNext: 520, accumulatedExp: 4500 },
  { level: 28, expToNext: 560, accumulatedExp: 5020 },
  { level: 29, expToNext: 600, accumulatedExp: 5580 },
  { level: 30, expToNext: 645, accumulatedExp: 6180 },
  { level: 31, expToNext: 690, accumulatedExp: 6825 },
  { level: 32, expToNext: 735, accumulatedExp: 7515 },
  { level: 33, expToNext: 780, accumulatedExp: 8250 },
  { level: 34, expToNext: 830, accumulatedExp: 9030 },
  { level: 35, expToNext: 880, accumulatedExp: 9860 },
  { level: 36, expToNext: 930, accumulatedExp: 10740 },
  { level: 37, expToNext: 985, accumulatedExp: 11670 },
  { level: 38, expToNext: 1040, accumulatedExp: 12655 },
  { level: 39, expToNext: 1095, accumulatedExp: 13695 },
  { level: 40, expToNext: 1155, accumulatedExp: 14790 },
  { level: 41, expToNext: 1215, accumulatedExp: 15945 },
  { level: 42, expToNext: 1275, accumulatedExp: 17160 },
  { level: 43, expToNext: 1335, accumulatedExp: 18435 },
  { level: 44, expToNext: 1400, accumulatedExp: 19770 },
  { level: 45, expToNext: 1465, accumulatedExp: 21170 },
  { level: 46, expToNext: 1530, accumulatedExp: 22635 },
  { level: 47, expToNext: 1600, accumulatedExp: 24165 },
  { level: 48, expToNext: 1670, accumulatedExp: 25765 },
  { level: 49, expToNext: 1740, accumulatedExp: 27435 },
  { level: 50, expToNext: 1815, accumulatedExp: 29175 },
  { level: 51, expToNext: 1890, accumulatedExp: 30990 },
  { level: 52, expToNext: 1965, accumulatedExp: 32880 },
  { level: 53, expToNext: 2040, accumulatedExp: 34845 },
  { level: 54, expToNext: 2120, accumulatedExp: 36885 },
  { level: 55, expToNext: 2200, accumulatedExp: 39005 },
  { level: 56, expToNext: 2280, accumulatedExp: 41205 },
  { level: 57, expToNext: 2365, accumulatedExp: 43485 },
  { level: 58, expToNext: 2450, accumulatedExp: 45850 },
  { level: 59, expToNext: 2535, accumulatedExp: 48300 },
  { level: 60, expToNext: 2625, accumulatedExp: 50835 },
  { level: 61, expToNext: 2715, accumulatedExp: 53460 },
  { level: 62, expToNext: 2805, accumulatedExp: 56175 },
  { level: 63, expToNext: 2895, accumulatedExp: 58980 },
  { level: 64, expToNext: 2990, accumulatedExp: 61875 },
  { level: 65, expToNext: 3085, accumulatedExp: 64865 },
  { level: 66, expToNext: 3180, accumulatedExp: 67950 },
  { level: 67, expToNext: 3280, accumulatedExp: 71130 },
  { level: 68, expToNext: 3380, accumulatedExp: 74410 },
  { level: 69, expToNext: 3480, accumulatedExp: 77790 },
  { level: 70, expToNext: 3585, accumulatedExp: 81270 },
  { level: 71, expToNext: 3690, accumulatedExp: 84855 },
  { level: 72, expToNext: 3795, accumulatedExp: 88545 },
  { level: 73, expToNext: 3900, accumulatedExp: 92340 },
  { level: 74, expToNext: 4010, accumulatedExp: 96240 },
  { level: 75, expToNext: 4120, accumulatedExp: 100250 },
  { level: 76, expToNext: 4230, accumulatedExp: 104370 },
  { level: 77, expToNext: 4345, accumulatedExp: 108600 },
  { level: 78, expToNext: 4460, accumulatedExp: 112945 },
  { level: 79, expToNext: 4575, accumulatedExp: 117405 },
  { level: 80, expToNext: 4695, accumulatedExp: 121980 },
  { level: 81, expToNext: 4815, accumulatedExp: 126675 },
  { level: 82, expToNext: 4935, accumulatedExp: 131490 },
  { level: 83, expToNext: 5055, accumulatedExp: 136425 },
  { level: 84, expToNext: 5180, accumulatedExp: 141480 },
  { level: 85, expToNext: 5305, accumulatedExp: 146660 },
  { level: 86, expToNext: 5430, accumulatedExp: 151965 },
  { level: 87, expToNext: 5560, accumulatedExp: 157395 },
  { level: 88, expToNext: 5690, accumulatedExp: 162955 },
  { level: 89, expToNext: 5820, accumulatedExp: 168645 },
  { level: 90, expToNext: 5955, accumulatedExp: 174465 },
  { level: 91, expToNext: 6090, accumulatedExp: 180420 },
  { level: 92, expToNext: 6225, accumulatedExp: 186510 },
  { level: 93, expToNext: 6360, accumulatedExp: 192735 },
  { level: 94, expToNext: 6500, accumulatedExp: 199095 },
  { level: 95, expToNext: 6640, accumulatedExp: 205595 },
  { level: 96, expToNext: 6780, accumulatedExp: 212235 },
  { level: 97, expToNext: 6925, accumulatedExp: 219015 },
  { level: 98, expToNext: 7070, accumulatedExp: 225940 },
  { level: 99, expToNext: 7215, accumulatedExp: 233010 },
  { level: 100, expToNext: 0, accumulatedExp: 240225 },
] as const;

export type RelationshipLevelInput = {
  currentLevel: number | null;
  targetLevel: number | null;
};

export function getAccumulatedRelationshipExpForLevel(level: number): number {
  return RELATIONSHIP_EXP_TABLE.find((entry) => entry.level === level)?.accumulatedExp ?? 0;
}

const messages = defineMessages({
  ko: {
    currentRange: "현재 인연 랭크는 1부터 100 사이만 입력할 수 있어요",
    targetRange: "목표 인연 랭크는 1부터 100 사이만 입력할 수 있어요",
    targetBelowCurrent: "목표 인연 랭크는 현재 인연 랭크보다 낮을 수 없어요",
    giftPlanFormat: "선물 계획 형식이 올바르지 않아요",
  },
  en: {
    currentRange: "The current Relationship Rank must be between 1 and 100.",
    targetRange: "The target Relationship Rank must be between 1 and 100.",
    targetBelowCurrent: "The target Relationship Rank can't be lower than the current one.",
    giftPlanFormat: "The gift plan isn't in a valid format.",
  },
});

export function getRelationshipLevelValidationError(
  input: RelationshipLevelInput,
  allowTargetBelowCurrent = false,
  language: SiteLanguage = "ko",
): string | null {
  const { currentLevel, targetLevel } = input;
  const t = messages[language];

  if (currentLevel != null && (!Number.isInteger(currentLevel) || currentLevel < 1 || currentLevel > 100)) {
    return t.currentRange;
  }

  if (targetLevel != null && (!Number.isInteger(targetLevel) || targetLevel < 1 || targetLevel > 100)) {
    return t.targetRange;
  }

  if (!allowTargetBelowCurrent && currentLevel != null && targetLevel != null && targetLevel < currentLevel) {
    return t.targetBelowCurrent;
  }

  return null;
}

export function getRelationshipGiftPlanValidationError(items: unknown, language: SiteLanguage = "ko"): string | null {
  const t = messages[language];
  if (items == null || typeof items !== "object" || Array.isArray(items)) {
    return t.giftPlanFormat;
  }
  for (const quantity of Object.values(items)) {
    if (typeof quantity !== "number" || !Number.isFinite(quantity)) {
      return t.giftPlanFormat;
    }
  }
  return null;
}
