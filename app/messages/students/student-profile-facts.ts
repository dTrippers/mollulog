// Written by scripts/build-messages.mjs from "studentProfileFacts" in messages/*/students.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    profile: "프로필",
    club: "동아리",
    age: "나이",
    height: "키",
    hobby: "취미",
    unknown: "알 수 없음",
    outfits: "다른 의상",
    furniture: "상호작용 가구",
    furnitureCompact: "상호작용 가구",
    showName: ({ name }: { name: string | number }) => `${name} 이름 표시`,
  },
  en: {
    profile: "Profile",
    club: "Club",
    age: "Age",
    height: "Height",
    hobby: "Hobby",
    unknown: "Unknown",
    outfits: "Variants",
    furniture: "Interactive Furniture",
    furnitureCompact: "Furniture",
    showName: ({ name }: { name: string | number }) => `Show the name of ${name}`,
  },
  ja: {
    profile: "プロフィール",
    club: "部活",
    age: "年齢",
    height: "身長",
    hobby: "趣味",
    unknown: "不明",
    outfits: "別衣装",
    furniture: "家具モーション",
    furnitureCompact: "家具",
    showName: ({ name }: { name: string | number }) => `${name}の名前を表示`,
  },
});
