// Written by scripts/build-messages.mjs from "plannerCalendar" in messages/*/planner.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    runTypes: {
      first: "최초",
      rerun: "복각",
      permanent: "상설",
    },
    raidTypes: {
      totalAssault: "총력전",
      elimination: "대결전",
    },
    recruitment: "모집",
    recruitmentPlan: "모집 계획",
    shopPlan: "상점 계획",
    apPlan: "AP 모으기 계획",
    rewardAt: ({ point }: { point: string | number }) => `보상 지급 ${point}`,
    ticketExpiresAt: ({ point }: { point: string | number }) => `10회 모집 티켓 만료 ${point}`,
    calculating: "예상 재화 계산 중",
    today: "오늘",
  },
  en: {
    runTypes: {
      first: "First",
      rerun: "Rerun",
      permanent: "Recap",
    },
    raidTypes: {
      totalAssault: "Total Assault",
      elimination: "Grand Assault",
    },
    recruitment: "Recruitment",
    recruitmentPlan: "Recruitment Plan",
    shopPlan: "Shop Plan",
    apPlan: "AP stockpile plan",
    rewardAt: ({ point }: { point: string | number }) => `Rewards: ${point}`,
    ticketExpiresAt: ({ point }: { point: string | number }) => `10-Recruitment Ticket expires ${point}`,
    calculating: "Calculating expected resources",
    today: "Today",
  },
  ja: {
    runTypes: {
      first: "初回",
      rerun: "復刻",
      permanent: "常設",
    },
    raidTypes: {
      totalAssault: "総力戦",
      elimination: "大決戦",
    },
    recruitment: "募集",
    recruitmentPlan: "募集計画",
    shopPlan: "ショップ計画",
    apPlan: "AP貯め計画",
    rewardAt: ({ point }: { point: string | number }) => `報酬支給：${point}`,
    ticketExpiresAt: ({ point }: { point: string | number }) => `10回募集チケット期限：${point}`,
    calculating: "予想所持数を計算中",
    today: "今日",
  },
});
