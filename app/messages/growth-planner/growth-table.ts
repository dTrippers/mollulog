// Written by scripts/build-messages.mjs from "growthTable" in messages/*/growth-planner.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    empty: "상단의 학생 추가 버튼으로 성장 목표를 관리할 학생을 등록해주세요.",
    addFailed: "학생을 추가하지 못했어요",
    groupTabs: "성장 상태 묶음",
    reorderHint: "위아래 방향키로 순서를 옮길 수 있어요.",
    table: "학생 성장 목표",
    student: "학생",
    setAll: "일괄 적용",
  },
  en: {
    empty: "Use the Add student button above to choose the students whose growth goals you want to manage.",
    addFailed: "Couldn't add the student",
    groupTabs: "Growth fields",
    reorderHint: "Use the up and down arrow keys to reorder.",
    table: "Student growth goals",
    student: "Student",
    setAll: "Set All",
  },
  ja: {
    empty: "上部の「生徒を追加」ボタンから、育成目標を管理する生徒を登録してください。",
    addFailed: "生徒を追加できませんでした",
    groupTabs: "育成状況のグループ",
    reorderHint: "上下の矢印キーで順番を移動できます。",
    table: "生徒の育成目標",
    student: "生徒",
    setAll: "一括適用",
  },
});
