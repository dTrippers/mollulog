// Written by scripts/build-messages.mjs from "rateQuestion" in messages/*/guide.json. Do not edit.
import { formatNumber } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    kinds: {
      pickup: "픽업 · 특별 픽업",
      fes: "페스",
    },
    kindLabel: "모집 종류",
    distribution: ({ counts, pulls }: { counts: string | number; pulls: number }) => `모집 ${formatNumber(pulls)}회의 결과 분포: ${counts}`,
    groupCount: ({ count, label }: { count: number; label: string | number }) => `${label} ${formatNumber(count)}명`,
    studentCount: ({ count }: { count: number }) => `${formatNumber(count)}명`,
    intro: "1,000회 모집했을 때 나오는 학생 수의 평균입니다. 페스 모집은 ★3 확률이 2배지만, 픽업 학생 한 명의 확률은 같습니다.",
    assumptions: "★3 픽업 학생 기준이며, 스택과 10회 모집의 ★2 이상 보장은 제외한 수치입니다.",
  },
  en: {
    kinds: {
      pickup: "Pick-Up · Unique Pick-Up",
      fes: "Fest",
    },
    kindLabel: "Recruitment type",
    distribution: ({ counts, pulls }: { counts: string | number; pulls: number }) => `Results of ${formatNumber(pulls)} pulls: ${counts}`,
    groupCount: ({ count, label }: { count: number; label: string | number }) => `${label}: ${formatNumber(count)}`,
    studentCount: ({ count }: { count: number }) => `${formatNumber(count)}`,
    intro: "The average number of students from 1,000 pulls. Fest Recruitment doubles the ★3 rate, but the rate for a single Pick-Up student is the same.",
    assumptions: "Based on a ★3 Pick-Up student. Recruitment Charge and the ★2-or-higher guarantee of a 10-pull are not included.",
  },
  ja: {
    kinds: {
      pickup: "ピックアップ・限定ピックアップ",
      fes: "フェス",
    },
    kindLabel: "募集の種類",
    distribution: ({ counts, pulls }: { counts: string | number; pulls: number }) => `募集${formatNumber(pulls)}回の結果の内訳：${counts}`,
    groupCount: ({ count, label }: { count: number; label: string | number }) => `${label}：${formatNumber(count)}人`,
    studentCount: ({ count }: { count: number }) => `${formatNumber(count)}人`,
    intro: "1,000回募集したときに出る生徒数の平均です。フェス募集は★3の確率が2倍ですが、ピックアップ生徒1人の確率は同じです。",
    assumptions: "★3のピックアップ生徒を基準とし、呼び出しチャージと10回募集の★2以上確定は含まない数値です。",
  },
});
