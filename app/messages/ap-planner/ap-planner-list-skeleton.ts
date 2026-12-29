// Written by scripts/build-messages.mjs from "apPlannerListSkeleton" in messages/*/ap-planner.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    loading: "이벤트 별 AP 계획을 불러오고 있어요",
    monthEvents: ({ month }: { month: string | number }) => `${month} 이벤트 AP`,
  },
  en: {
    loading: "Loading AP plans by event",
    monthEvents: ({ month }: { month: string | number }) => `Event AP, ${month}`,
  },
  ja: {
    loading: "イベント別のAP計画を読み込んでいます",
    monthEvents: ({ month }: { month: string | number }) => `${month}のイベントAP`,
  },
});
