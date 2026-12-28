// Written by scripts/build-messages.mjs from "favorite" in messages/*/profile.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    metaTitle: ({ username }: { username: string | number }) => `${username} - 관심 학생 목록 | 몰루로그`,
    metaDescription: ({ username }: { username: string | number }) => `${username} 선생님의 관심 학생 목록을 확인해보세요`,
    title: "관심 학생 목록",
    loadFailed: "관심 학생 목록을 불러오지 못했어요",
    empty: "아직 관심 학생을 등록하지 않았어요",
    addFromForecast: "미래시 보고 등록하러 가기",
    materials: ({ name }: { name: string | number }) => `${name} 육성 재료`,
    opinionsFailed: "의견을 불러오지 못했어요",
    opinionCount: ({ count }: { count: string | number; value: number }) => `의견 ${count}개`,
    recentOpinion: "최근 3일 내 새 의견 있음",
    noOpinion: "남긴 의견이 없어요",
  },
  en: {
    metaTitle: ({ username }: { username: string | number }) => `${username} - Favorite Students | MolluLog`,
    metaDescription: ({ username }: { username: string | number }) => `See Sensei ${username}'s favorite students.`,
    title: "Favorite Students",
    loadFailed: "Couldn't load favorite students",
    empty: "No favorite students yet",
    addFromForecast: "Add them from Content Forecast",
    materials: ({ name }: { name: string | number }) => `Growth materials for ${name}`,
    opinionsFailed: "Couldn't load opinions",
    opinionCount: ({ count, value }: { count: string | number; value: number }) => `${count} ${pluralForm("en", value) === "one" ? `opinion` : `opinions`}`,
    recentOpinion: "New opinions in the last 3 days",
    noOpinion: "No pinned opinion",
  },
  ja: {
    metaTitle: ({ username }: { username: string | number }) => `${username} - お気に入り生徒一覧 | MolluLog`,
    metaDescription: ({ username }: { username: string | number }) => `${username}先生のお気に入り生徒一覧を確認できます`,
    title: "お気に入り生徒一覧",
    loadFailed: "お気に入り生徒一覧を読み込めませんでした",
    empty: "お気に入り生徒はまだ登録されていません",
    addFromForecast: "開催予定を見て登録する",
    materials: ({ name }: { name: string | number }) => `${name}の育成素材`,
    opinionsFailed: "意見を読み込めませんでした",
    opinionCount: ({ count }: { count: string | number; value: number }) => `意見${count}件`,
    recentOpinion: "直近3日以内の新しい意見あり",
    noOpinion: "残した意見はありません",
  },
});
