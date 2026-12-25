// Written by scripts/build-messages.mjs from "resourceInventoryModel" in messages/*/resource-planner.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    underOneStudent: "1명분 미만",
    students: ({ count }: { count: number }) => `${count}명분`,
    noMatch: "조건에 맞는 재화가 없어요",
    noMatchingShortage: "조건에 맞는 부족 재화가 없어요",
    noShortageInCalculated: "계산된 필요량으로는 부족한 재화가 없어요",
    noShortage: "부족한 재화가 없어요",
    noGoals: "학생들의 성장 목표를 선택하여 필요 재화량을 계산해보세요",
    noNeededInCalculated: "계산된 범위에서는 여기에 필요한 재화가 없어요",
    noNeeded: "여기에는 성장 목표에 필요한 재화가 없어요",
    nothingToShow: "표시할 재화가 없어요",
    choiceBoxes: "선택 상자",
    universal: "만능",
    sources: {
      level: "학생 레벨",
      tier: "성급",
      skill: "스킬",
      equipment: "장비 티어",
      gear: "애용품",
      ability: "능력 개방",
      relationship: "인연",
    },
  },
  en: {
    underOneStudent: "Less than 1 student",
    students: ({ count }: { count: number }) => `${count} ${pluralForm("en", count) === "one" ? `student` : `students`}`,
    noMatch: "No items match.",
    noMatchingShortage: "No matching items are short.",
    noShortageInCalculated: "Nothing is short in the amounts that could be calculated.",
    noShortage: "Nothing is short.",
    noGoals: "Set growth goals for your students to see the items you need.",
    noNeededInCalculated: "Nothing here is needed in the amounts that could be calculated.",
    noNeeded: "Your growth goals need nothing here.",
    nothingToShow: "No items to show.",
    choiceBoxes: "Choice Boxes",
    universal: "Any",
    sources: {
      level: "Level",
      tier: "Star Level",
      skill: "Skills",
      equipment: "Equipment",
      gear: "Unique Item",
      ability: "Talent Unlock",
      relationship: "Relationship",
    },
  },
});
