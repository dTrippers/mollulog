import { defineMessages } from "~/lib/messages";

// Tag constants for better maintainability
export const STUDENT_GRADING_TAG_CONSTANTS = {
  PERFORMANCE: "performance",
  UNIVERSAL: "universal",
  GROWTH: "growth",
  LOVE: "love",
} as const;

export type StudentGradingTagKey = keyof typeof STUDENT_GRADING_TAG_CONSTANTS;
export type StudentGradingTagValue = (typeof STUDENT_GRADING_TAG_CONSTANTS)[StudentGradingTagKey];

// The tag labels of screens that exist in both languages.
export const STUDENT_GRADING_TAG_LABELS = defineMessages({
  ko: {
    performance: "성능이 강해요",
    universal: "범용적으로 활약해요",
    growth: "저성급으로 충분해요",
    love: "애정해요",
  },
  en: {
    performance: "Strong Performance",
    universal: "Versatile",
    growth: "Fine at Low Stars",
    love: "Favorite",
  },
});

// Tag display mapping
export const STUDENT_GRADING_TAG_DISPLAY: Record<StudentGradingTagValue, string> = STUDENT_GRADING_TAG_LABELS.ko;

export type StudentGradingTag = {
  uid: string;
  gradingUid: string;
  studentUid: string;
  tagValue: StudentGradingTagValue;
};

export const ALL_STUDENT_GRADING_TAG_VALUES: StudentGradingTagValue[] = Object.values(STUDENT_GRADING_TAG_CONSTANTS);

export function sortStudentGradingTags(tags: StudentGradingTagValue[]) {
  return [...tags].sort(
    (a, b) => ALL_STUDENT_GRADING_TAG_VALUES.indexOf(a) - ALL_STUDENT_GRADING_TAG_VALUES.indexOf(b),
  );
}

export type StudentGradingTagCount = {
  tag: StudentGradingTagValue;
  displayName: string;
  count: number;
};
