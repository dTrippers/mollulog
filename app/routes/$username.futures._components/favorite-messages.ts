import { defineMessages } from "~/lib/messages";

/** The text of the favorite students screen of a user. */
export const favoriteMessages = defineMessages({
  ko: {
    metaTitle: (username: string) => `${username} - 관심 학생 목록 | 몰루로그`.trim(),
    metaDescription: (username: string) => `${username} 선생님의 관심 학생 목록을 확인해보세요`,
    title: "관심 학생 목록",
    loadFailed: "관심 학생 목록을 불러오지 못했어요",
    empty: "아직 관심 학생을 등록하지 않았어요",
    addFromForecast: "미래시 보고 등록하러 가기",
    materials: (name: string) => `${name} 육성 재료`,
    opinionsFailed: "의견을 불러오지 못했어요",
    opinionCount: (count: string, _value: number) => `의견 ${count}개`,
    recentOpinion: "최근 3일 내 새 의견 있음",
    noOpinion: "남긴 의견이 없어요",
  },
  en: {
    metaTitle: (username: string) => `${username} - Favorite Students | MolluLog`.trim(),
    metaDescription: (username: string) => `See Sensei ${username}'s favorite students.`,
    title: "Favorite Students",
    loadFailed: "Couldn't load the favorite students",
    empty: "No favorite students yet",
    addFromForecast: "Add them from Content Forecast",
    materials: (name: string) => `Growth materials for ${name}`,
    opinionsFailed: "Couldn't load opinions",
    opinionCount: (count: string, value: number) => `${count} ${value === 1 ? "opinion" : "opinions"}`,
    recentOpinion: "New opinions in the last 3 days",
    noOpinion: "No pinned opinion",
  },
});
