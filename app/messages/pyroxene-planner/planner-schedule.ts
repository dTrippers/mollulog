// Written by scripts/build-messages.mjs from "plannerSchedule" in messages/*/pyroxene-planner.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    collected: "보상 받음",
    delete: ({ label }: { label: string | number }) => `${label} 삭제`,
    schedule: "일정",
    calculating: "계산 중…",
    hideUntargeted: "관심 학생 없는 이벤트 숨기기",
    selectedMissing: "선택한 이벤트를 지금 일정에서 찾을 수 없어요.",
    empty: "표시할 일정이 없어요. 미래시에서 관심 학생을 등록하거나 수급 계획을 추가해주세요.",
    date: "날짜",
    content: "내용",
    change: "재화 증감",
    remaining: "남은 재화",
  },
  en: {
    collected: "Reward received",
    delete: ({ label }: { label: string | number }) => `Delete ${label}`,
    schedule: "Schedule",
    calculating: "Calculating…",
    hideUntargeted: "Hide events without favorite students",
    selectedMissing: "The selected event is not in the current schedule.",
    empty: "There is nothing to show. Add favorite students in Content Forecast, or add an income or spending plan.",
    date: "Date",
    content: "Details",
    change: "Change",
    remaining: "Left",
  },
  ja: {
    collected: "受取済み",
    delete: ({ label }: { label: string | number }) => `${label}を削除`,
    schedule: "予定",
    calculating: "計算中…",
    hideUntargeted: "お気に入り生徒のいないイベントを隠す",
    selectedMissing: "選択したイベントが現在の予定に見つかりません。",
    empty: "表示する予定がありません。未来視でお気に入り生徒を登録するか、獲得の計画を追加してください。",
    date: "日付",
    content: "内容",
    change: "増減",
    remaining: "残りアイテム",
  },
});
