// Written by scripts/build-messages.mjs from "studentRaidSummaryModel" in messages/*/student-detail.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    insufficient: {
      value: "지표 부족",
      description: "판단을 위한 정보가 부족해요",
    },
    assist: {
      value: "조력 학생 위주",
      description: "조력 학생으로 클리어 한 비율이 높아요",
    },
    even: {
      value: "모집/조력 비슷",
      description: "모집 학생과 조력 학생이 비슷하게 쓰였어요",
    },
    own: {
      value: "모집 학생 위주",
      description: "직접 모집한 학생의 출전 비율이 높아요",
    },
  },
  en: {
    insufficient: {
      value: "Not Enough Data",
      description: "There isn't enough data to tell.",
    },
    assist: {
      value: "Mostly Assist",
      description: "A high share of entries used an Assist copy.",
    },
    even: {
      value: "Balanced Own and Assist",
      description: "Owned and Assist copies were used about equally.",
    },
    own: {
      value: "Mostly Own",
      description: "A high share of entries used an owned copy.",
    },
  },
  ja: {
    insufficient: {
      value: "データ不足",
      description: "判断するための情報が足りません",
    },
    assist: {
      value: "助っ人中心",
      description: "助っ人でクリアした割合が高めです",
    },
    even: {
      value: "自前・助っ人半々",
      description: "自前と助っ人が同じくらい使われています",
    },
    own: {
      value: "自前中心",
      description: "自前の生徒で編成した割合が高めです",
    },
  },
});
