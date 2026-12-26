// Written by scripts/build-messages.mjs from "costQuestion" in messages/*/guide.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    intro: "스택 0에서 시작해 픽업 학생 한 명을 모집할 확률과, 그때까지 필요한 재화입니다.",
    certain: "확정",
    outcomeCertain: "픽업 학생 확정",
    outcomeChance: ({ probability }: { probability: string | number }) => `픽업 학생을 모집할 확률 ${probability}`,
    recruits: ({ pulls }: { pulls: number }) => `${pulls}회 모집`,
    chart: ({ outcome, pulls }: { outcome: string | number; pulls: number }) => `모집 횟수별 픽업 학생을 모집할 확률. ${pulls}회 모집하면 ${outcome}`,
    slider: "모집 횟수",
    sliderSuffix: "회",
    valueText: ({ outcome, recruits }: { outcome: string | number; recruits: string | number }) => `${recruits}, ${outcome}`,
    pyroxene: "청휘석",
    ticket: "10회 모집 티켓",
    ticketCount: ({ count }: { count: number }) => `${count}장`,
    assumption: "마일리지 보상으로 받은 10회 모집 티켓을 즉시 사용한 기준입니다.",
  },
  en: {
    intro: "The chance of getting one Pick-Up student, starting from 0 Recruitment Charges, and the resources you need by that point.",
    certain: "Guaranteed",
    outcomeCertain: "Pick-Up student guaranteed",
    outcomeChance: ({ probability }: { probability: string | number }) => `${probability} chance of getting the Pick-Up student`,
    recruits: ({ pulls }: { pulls: number }) => `${pluralForm("en", pulls) === "one" ? `1 pull` : `${pulls} pulls`}`,
    chart: ({ outcome, pulls }: { outcome: string | number; pulls: number }) => `Chance of getting the Pick-Up student by number of pulls. ${pulls} ${pluralForm("en", pulls) === "one" ? `pull` : `pulls`}: ${outcome}`,
    slider: "Number of pulls",
    sliderSuffix: " pulls",
    valueText: ({ outcome, recruits }: { outcome: string | number; recruits: string | number }) => `${recruits}: ${outcome}`,
    pyroxene: "Pyroxenes",
    ticket: "10-Recruitment Ticket",
    ticketCount: ({ count }: { count: number }) => `${pluralForm("en", count) === "one" ? `1 ticket` : `${count} tickets`}`,
    assumption: "Assumes you use the 10-Recruitment Tickets from Mileage rewards right away.",
  },
});
