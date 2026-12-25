// Written by scripts/build-messages.mjs from "farmingRecommendationPanel" in messages/*/growth-planner.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    noStudents: "관리 중인 학생이 없어요",
    noStudentsDescription: "성장 목표 탭에서 학생을 추가하면 필요한 장비 설계도를 기준으로 파밍 스테이지를 계산할 수 있어요.",
    nothingToFarm: "파밍이 필요한 장비 설계도가 없어요",
    nothingToFarmDescription: "관리 중인 학생들의 장비 설계도 필요량이 이미 보유량으로 충족되어 있어요.",
    recommended: "추천 파밍 임무",
    recommendedDescription: "필요한 장비를 모으기 위해 소탕 우선순위를 추천해요. 우선순위는 판단 기준에 따라 다를 수 있으니 참고로만 사용해주세요.",
    noRecommendation: "'학생 성장 플래너'에서 목표를 입력하거나 난이도를 선택해주세요",
    normal: "노말",
    hard: "하드",
    otherDifficulty: ({ difficulty }: { difficulty: string | number }) => `난이도 ${difficulty}`,
  },
  en: {
    noStudents: "No students in your planner yet",
    noStudentsDescription: "Add students in the Student Growth Planner to find stages for the equipment blueprints they need.",
    nothingToFarm: "No equipment blueprints to farm",
    nothingToFarmDescription: "You already own the equipment blueprints your planned students need.",
    recommended: "Recommended Stages",
    recommendedDescription: "Stages to Sweep first for the equipment you need. The best order depends on what you value, so treat it as a guide.",
    noRecommendation: "Enter goals in the Student Growth Planner or choose a difficulty.",
    normal: "Normal",
    hard: "Hard",
    otherDifficulty: ({ difficulty }: { difficulty: string | number }) => `Difficulty ${difficulty}`,
  },
});
