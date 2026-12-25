// Written by scripts/build-messages.mjs from "page" in messages/*/relationship.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "인연 랭크 계산기",
    metaDescription: "블루 아카이브 학생들의 인연 랭크를 계산하고 관리해보세요",
    description: "학생들의 목표 인연 랭크까지 필요한 선물 개수를 계산할 수 있어요.",
    invalidRequest: "요청 형식이 올바르지 않아요",
    invalidStateFormat: "저장 형식이 올바르지 않아요",
    studentRequired: "학생 정보가 필요해요",
    saveFailed: "저장하지 못했어요",
    rejectedInput: "입력한 값을 저장할 수 없어요",
    resetConfirm: "선택한 학생의 저장된 인연 랭크 정보를 초기화할까요?",
    findStudent: "학생 찾기",
    startBySearching: "저장된 학생을 고르거나 이름으로 검색하면 계산을 시작할 수 있어요.",
    chooseStudent: "학생을 선택해 주세요",
    startFromFinder: "학생 찾기에서 저장된 학생을 고르거나 이름으로 검색하면 계산을 시작할 수 있어요.",
    resourcePlannerShort: "재화 플래너",
    studentShort: "학생",
  },
  en: {
    title: "Relationship Rank Calculator",
    metaDescription: "Work out and keep track of the Relationship Rank of your Blue Archive students.",
    description: "Work out how many gifts your students need to reach their target Relationship Rank.",
    invalidRequest: "This request isn't valid.",
    invalidStateFormat: "That save format isn't valid.",
    studentRequired: "Choose a student.",
    saveFailed: "Couldn't save.",
    rejectedInput: "Some values can't be saved. Check them and try again.",
    resetConfirm: "Reset the saved Relationship Rank data of this student?",
    findStudent: "Find a Student",
    startBySearching: "Choose a saved student or search by name to start calculating.",
    chooseStudent: "Choose a student",
    startFromFinder: "Choose a saved student or search by name under Find a Student to start calculating.",
    resourcePlannerShort: "Resources",
    studentShort: "Student",
  },
});
