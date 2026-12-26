// Written by scripts/build-messages.mjs from "statistics" in messages/*/student-detail.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    fallbackTitle: "학생 통계",
    title: ({ fullName }: { fullName: string | number }) => `${fullName} - 총력전/대결전 통계`,
    description: ({ name }: { name: string | number }) => `블루 아카이브 ${name}의 편성 추이, 성장도, 보스별 활용도와 함께 편성한 학생을 확인해보세요.`,
    scope: "총력전/대결전 통계만 포함되어 있어요",
    scopeLabel: "통계 범위 안내",
    scopeDetail: "제약해제결전 등 다른 컨텐츠에서 활약하는 학생은 추천도가 낮게 표현될 수 있어요",
    mergedForms: "모든 폼의 기록을 합친 통계예요",
  },
  en: {
    fallbackTitle: "Student Stats",
    title: ({ fullName }: { fullName: string | number }) => `${fullName} - Total Assault and Grand Assault Stats`,
    description: ({ name }: { name: string | number }) => `See ${name}'s usage trend, growth, bosses and students used together in Blue Archive Total Assault and Grand Assault. Stats are from the Japanese server, and dates follow the Korean server.`,
    scope: "Japanese server Total Assault and Grand Assault stats only",
    scopeLabel: "About these stats",
    scopeDetail: "Students who shine in other content, such as Final Restriction Release, can look weaker here. Dates follow the Korean server.",
    mergedForms: "These stats combine the records of every form.",
  },
});
