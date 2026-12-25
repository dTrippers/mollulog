// Written by scripts/build-messages.mjs from "quickPanel" in messages/*/students.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    fullName: ({ name, variant }: { name: string | number; variant: string | number }) => `${name}(${variant})`,
    panelLabel: ({ name }: { name: string | number }) => `${name} 빠른 보기`,
    profile: "학생부 보기 (평가·통계)",
    removeFavorite: "관심 학생에서 해제",
    addFavorite: "관심 학생에 등록",
    deleteRecord: "모집 기록 삭제",
    markRecruited: "모집 완료로 표시",
    preparing: "정보 준비 중",
    aiTitle: "AI 모집 추천",
    aiDescription: "\"모집 추천\" 메뉴에서 상세 정보를 확인해보세요",
    signInNote: "로그인 후 더 많은 정보를 확인해보세요",
    favoritedCount: ({ count }: { count: string | number; people: number }) => `${count}명 등록`,
    enterResult: "모집 결과 상세 입력",
  },
  en: {
    fullName: ({ name, variant }: { name: string | number; variant: string | number }) => `${name} (${variant})`,
    panelLabel: ({ name }: { name: string | number }) => `Quick view of ${name}`,
    profile: "Student profile (ratings, statistics)",
    removeFavorite: "Remove from favorite students",
    addFavorite: "Add to favorite students",
    deleteRecord: "Delete recruitment record",
    markRecruited: "Mark as recruited",
    preparing: "Information is being prepared",
    aiTitle: "AI Recruitment Advice",
    aiDescription: "See the details in Recruitment Advice",
    signInNote: "Sign in to see more",
    favoritedCount: ({ count, people }: { count: string | number; people: number }) => `${count} ${pluralForm("en", people) === "one" ? `Sensei` : `Senseis`}`,
    enterResult: "Enter recruitment result details",
  },
});
