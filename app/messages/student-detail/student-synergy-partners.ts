// Written by scripts/build-messages.mjs from "studentSynergyPartners" in messages/*/student-detail.json. Do not edit.
import { formatNumber, pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "함께 쓰는 학생",
    retry: "다시 시도",
    failed: "분석 정보를 불러오지 못했어요",
    together: ({ count }: { count: number }) => `함께 출전 ${formatNumber(count)}회`,
    myStudent: "내 학생",
    notRecruited: "미모집",
  },
  en: {
    title: "Used Together",
    retry: "Try again",
    failed: "Couldn't load the analysis.",
    together: ({ count }: { count: number }) => `${formatNumber(count)} ${pluralForm("en", count) === "one" ? `time` : `times`}`,
    myStudent: "My student:",
    notRecruited: "not recruited",
  },
  ja: {
    title: "一緒に使う生徒",
    retry: "もう一度試す",
    failed: "分析情報を読み込めませんでした",
    together: ({ count }: { count: number }) => `一緒に編成${formatNumber(count)}回`,
    myStudent: "自分の生徒",
    notRecruited: "未募集",
  },
});
