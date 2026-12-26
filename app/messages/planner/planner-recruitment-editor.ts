// Written by scripts/build-messages.mjs from "plannerRecruitmentEditor" in messages/*/planner.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    unknownEnd: "종료 시각을 확인할 수 없어요",
    saveFailed: "모집 계획을 저장하지 못했어요. 입력은 유지했으니 다시 시도해주세요.",
    saved: "모집 계획을 저장했어요.",
    notStarted: "저장 요청을 시작하지 못했어요. 다시 시도해주세요.",
    nothingOnDate: "선택한 날짜에 진행 중인 모집이 없어요.",
    cancel: "취소",
    choose: "모집을 선택해주세요.",
    favoriteCount: ({ total }: { total: number }) => `관심 ${total}명`,
    noPlan: "계획 없음",
    change: "모집 변경",
    favoriteStudents: "관심 학생",
    noStudents: "선택할 학생 정보가 없어요.",
    viewInPlanner: "청휘석 플래너에서 보기",
    discard: "저장하지 않은 관심 학생 선택을 버리고 이동할까요?",
    saving: "저장 중…",
    save: "저장",
  },
  en: {
    unknownEnd: "End time unavailable",
    saveFailed: "Couldn't save the recruitment plan. Your choices are kept, so try again.",
    saved: "Saved your recruitment plan.",
    notStarted: "Couldn't start saving. Please try again.",
    nothingOnDate: "No recruitment is running on the selected date.",
    cancel: "Cancel",
    choose: "Choose a recruitment.",
    favoriteCount: ({ total }: { total: number }) => `${total} ${pluralForm("en", total) === "one" ? `favorite` : `favorites`}`,
    noPlan: "No plan",
    change: "Change recruitment",
    favoriteStudents: "Favorite Students",
    noStudents: "There are no students to choose.",
    viewInPlanner: "View in the Pyroxene Planner",
    discard: "Discard your unsaved favorite student selections and leave?",
    saving: "Saving…",
    save: "Save",
  },
});
