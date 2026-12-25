import { defineMessages } from "~/lib/messages";

/** The text of the friends screen of a user. */
export const friendMessages = defineMessages({
  ko: {
    metaTitle: (username: string) => `${username} - 친구 목록 | 몰루로그`.trim(),
    title: "친구 목록",
    tabsLabel: "친구 목록 구분",
    following: (count: string) => `팔로잉 ${count}`,
    followers: (count: string) => `팔로워 ${count}`,
    noFollowing: "아직 팔로우한 선생님이 없어요",
    noFollowers: "아직 팔로워가 없어요",
    friendCode: (code: string) => `친구 코드 ${code}`,
  },
  en: {
    metaTitle: (username: string) => `${username} - Friends | MolluLog`.trim(),
    title: "Friends",
    tabsLabel: "Friend lists",
    following: (count: string) => `Following ${count}`,
    followers: (count: string) => `Followers ${count}`,
    noFollowing: "Not following any Senseis yet",
    noFollowers: "No followers yet",
    friendCode: (code: string) => `Friend Code ${code}`,
  },
});
