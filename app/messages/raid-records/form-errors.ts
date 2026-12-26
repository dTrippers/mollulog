// Written by scripts/build-messages.mjs from "formErrors" in messages/*/raid-records.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    invalidRequest: "요청을 확인하지 못했어요.",
    deleteFailed: "기록을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.",
    seasonRequired: "시즌을 골라 주세요.",
    seasonFixed: "기록의 서버와 시즌은 바꿀 수 없어요.",
    seasonClosed: "기록할 수 있는 시즌이 아니에요.",
    totalOnlyElimination: "합산 점수는 대결전 기록에만 입력할 수 있어요.",
    totalScoreRequired: "합산 점수를 입력해 주세요.",
    anyScoreRequired: "방어 타입 점수를 하나 이상 입력해 주세요.",
    scoreRequired: "점수를 입력해 주세요.",
    rankRequired: "순위를 입력해 주세요.",
    studentsUnavailable: "학생 정보를 불러오지 못해 저장하지 못했어요. 잠시 후 다시 시도해 주세요.",
    notFound: "기록을 찾을 수 없어요. 목록에서 다시 열어 주세요.",
    seasonTaken: "이 시즌에는 이미 기록이 있어요.",
    saveFailed: "저장하지 못했어요. 잠시 후 다시 시도해 주세요.",
  },
  en: {
    invalidRequest: "Couldn't read the request.",
    deleteFailed: "Couldn't delete the record. Please try again in a moment.",
    seasonRequired: "Choose a season.",
    seasonFixed: "A record's server and season can't be changed.",
    seasonClosed: "This season can't be recorded.",
    totalOnlyElimination: "A total score can only be entered for a Grand Assault record.",
    totalScoreRequired: "Enter the total score.",
    anyScoreRequired: "Enter a score for at least one defense type.",
    scoreRequired: "Enter a score.",
    rankRequired: "Enter a rank.",
    studentsUnavailable: "Couldn't load student data, so nothing was saved. Please try again in a moment.",
    notFound: "Record not found. Open it again from the list.",
    seasonTaken: "This season already has a record.",
    saveFailed: "Couldn't save. Please try again in a moment.",
  },
});
