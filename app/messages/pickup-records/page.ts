// Written by scripts/build-messages.mjs from "page" in messages/*/pickup-records.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    pageTitle: "모집 기록",
    description: ({ username }: { username: string | number }) => `${username} 선생님이 모집한 학생 목록을 확인해보세요`,
    uidMissing: "삭제할 모집 기록을 확인할 수 없어요",
    loadFailed: "모집 기록을 불러오지 못했어요",
  },
  en: {
    pageTitle: "Recruitment History",
    description: ({ username }: { username: string | number }) => `See the students Sensei ${username} has recruited.`,
    uidMissing: "Couldn't find the recruitment record to delete.",
    loadFailed: "Couldn't load the recruitment history.",
  },
  ja: {
    pageTitle: "募集履歴",
    description: ({ username }: { username: string | number }) => `${username}先生が募集した生徒の一覧を確認できます`,
    uidMissing: "削除する募集記録を確認できません",
    loadFailed: "募集記録を読み込めませんでした",
  },
});
