// Written by scripts/build-messages.mjs from "students" in messages/*/growth-planner.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    signInRequired: "로그인이 필요해요",
    unsupportedMethod: "지원하지 않는 요청 방식이에요",
    invalidSortOrder: "정렬 기준이 올바르지 않아요",
    invalidOrder: "학생 순서가 올바르지 않아요",
    invalidStateFormat: "저장 형식이 올바르지 않아요",
    studentRequired: "학생 정보가 필요해요",
    unknownStudent: "존재하지 않는 학생이에요",
    unreleasedStudent: "출시되지 않은 학생이에요",
    relationshipRequired: "현재 또는 목표 인연 랭크를 입력해주세요",
    invalidTier: "성급 범위가 올바르지 않아요",
    invalidNumber: "숫자 형식이 올바르지 않아요",
    reloadFailed: "학생 정보를 다시 불러오지 못했어요",
    orderConflict: "학생 목록이 바뀌어 순서를 저장하지 못했어요",
    saveFailed: "저장하지 못했어요",
    rejectedInput: "입력한 값을 저장할 수 없어요",
  },
  en: {
    signInRequired: "Sign in to save.",
    unsupportedMethod: "This request isn't supported.",
    invalidSortOrder: "That sort option isn't valid.",
    invalidOrder: "That student order isn't valid.",
    invalidStateFormat: "That save format isn't valid.",
    studentRequired: "Choose a student.",
    unknownStudent: "That student doesn't exist.",
    unreleasedStudent: "That student isn't released yet.",
    relationshipRequired: "Enter a current or target Relationship Rank.",
    invalidTier: "That Star Level is out of range.",
    invalidNumber: "Enter a whole number.",
    reloadFailed: "Couldn't reload this student's data.",
    orderConflict: "The student list changed, so the order wasn't saved.",
    saveFailed: "Couldn't save.",
    rejectedInput: "Some values can't be saved. Check them and try again.",
  },
});
