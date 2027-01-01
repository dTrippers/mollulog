// Written by scripts/build-messages.mjs from "farming" in messages/*/resource-planner.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "파밍 계산기",
    description: "필요 장비를 얻기 위한 스테이지를 확인해요",
    settings: "계산 설정",
    difficulty: "스테이지 난이도",
    normal: "노말",
    hard: "하드",
    highTierFirst: "상위티어 우선",
    highTierFirstDescription: "설계도 단가를 반영하여 계산해요",
    apply: "적용",
  },
  en: {
    title: "Farming Calculator",
    description: "Find stages for the equipment you need.",
    settings: "Settings",
    difficulty: "Stage Difficulty",
    normal: "Normal",
    hard: "Hard",
    highTierFirst: "Prioritize Higher Tiers",
    highTierFirstDescription: "Weights each blueprint by its cost.",
    apply: "Apply",
  },
  ja: {
    title: "周回計算機",
    description: "必要な装備を入手するためのステージを確認します",
    settings: "計算設定",
    difficulty: "ステージ難易度",
    normal: "NORMAL",
    hard: "HARD",
    highTierFirst: "上位Tier優先",
    highTierFirstDescription: "設計図の単価を反映して計算します",
    apply: "適用",
  },
});
