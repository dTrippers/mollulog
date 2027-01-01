// Written by scripts/build-messages.mjs from "friend" in messages/*/profile.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    metaTitle: ({ username }: { username: string | number }) => `${username} - 친구 목록 | 몰루로그`,
    title: "친구 목록",
    tabsLabel: "친구 목록 구분",
    following: ({ count }: { count: string | number }) => `팔로잉 ${count}`,
    followers: ({ count }: { count: string | number }) => `팔로워 ${count}`,
    noFollowing: "아직 팔로우한 선생님이 없어요",
    noFollowers: "아직 팔로워가 없어요",
    friendCode: ({ code }: { code: string | number }) => `친구 코드 ${code}`,
  },
  en: {
    metaTitle: ({ username }: { username: string | number }) => `${username} - Friends | MolluLog`,
    title: "Friends",
    tabsLabel: "Friend lists",
    following: ({ count }: { count: string | number }) => `Following ${count}`,
    followers: ({ count }: { count: string | number }) => `Followers ${count}`,
    noFollowing: "Not following any Senseis yet",
    noFollowers: "No followers yet",
    friendCode: ({ code }: { code: string | number }) => `Friend Code ${code}`,
  },
  ja: {
    metaTitle: ({ username }: { username: string | number }) => `${username} - フレンドリスト | MolluLog`,
    title: "フレンドリスト",
    tabsLabel: "フレンドリストの区分",
    following: ({ count }: { count: string | number }) => `フォロー中（${count}）`,
    followers: ({ count }: { count: string | number }) => `フォロワー（${count}）`,
    noFollowing: "フォローしている先生はまだいません",
    noFollowers: "フォロワーはまだいません",
    friendCode: ({ code }: { code: string | number }) => `フレンドコード：${code}`,
  },
});
