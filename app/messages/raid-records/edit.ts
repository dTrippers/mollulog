// Written by scripts/build-messages.mjs from "edit" in messages/*/raid-records.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    documentTitle: "총력전·대결전 기록 수정",
    list: "총력전·대결전 기록",
    title: "기록 수정",
    deleteRecord: "기록 삭제",
    score: ({ score }: { score: string | number }) => `${score}점`,
    confirmation: " 기록을 삭제할까요? 점수·순위·메모·편성이 모두 사라지고 되돌릴 수 없어요.",
    confirmationStart: "",
    cancel: "취소",
    deleting: "삭제 중…",
    delete: "삭제",
  },
  en: {
    documentTitle: "Edit Record",
    list: "Total / Grand Assault Records",
    title: "Edit Record",
    deleteRecord: "Delete record",
    score: ({ score }: { score: string | number }) => `${score} points`,
    confirmation: ")? Its score, rank, memo and teams will be removed for good.",
    confirmationStart: "Delete this record (",
    cancel: "Cancel",
    deleting: "Deleting…",
    delete: "Delete",
  },
});
