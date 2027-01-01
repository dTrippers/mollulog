// Written by scripts/build-messages.mjs from "needBreakdownContent" in messages/*/resource-planner.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    expSummary: ({ students, total }: { students: number; total: string | number }) => `필요 경험치 ${total} · 학생 ${students}명`,
    itemSummary: ({ students, total }: { students: number; total: string | number }) => `필요 ${total}개 · 학생 ${students}명`,
    count: ({ count }: { count: string | number }) => `${count}개`,
    gap: "(필요량 일부 계산 못함)",
    gapNote: "표시한 학생은 필요량을 일부 계산하지 못해, 실제보다 적을 수 있어요.",
  },
  en: {
    expSummary: ({ students, total }: { students: number; total: string | number }) => `${total} EXP needed · ${students} ${pluralForm("en", students) === "one" ? `student` : `students`}`,
    itemSummary: ({ students, total }: { students: number; total: string | number }) => `${total} needed · ${students} ${pluralForm("en", students) === "one" ? `student` : `students`}`,
    count: ({ count }: { count: string | number }) => `${count}`,
    gap: "(part of the amount couldn't be calculated)",
    gapNote: "Some amounts for the marked students couldn't be calculated, so they may be lower than the actual amounts.",
  },
  ja: {
    expSummary: ({ students, total }: { students: number; total: string | number }) => `必要経験値${total} · 生徒${students}人`,
    itemSummary: ({ students, total }: { students: number; total: string | number }) => `必要${total}個 · 生徒${students}人`,
    count: ({ count }: { count: string | number }) => `${count}個`,
    gap: "（必要数の一部を計算できていません）",
    gapNote: "表示中の生徒は必要数の一部を計算できていないため、実際より少ない可能性があります。",
  },
});
