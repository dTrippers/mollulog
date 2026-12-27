// Written by scripts/build-messages.mjs from "resourceCard" in messages/*/common.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    imageAlt: "아이템 이미지",
    noImage: "이미지 없음",
    noImageOf: ({ name }: { name: string | number }) => `${name} 이미지 없음`,
    noItemImage: "아이템 이미지 없음",
    favoriteLevel: ({ level }: { level: string | number }) => `호감 레벨 ${level}`,
  },
  en: {
    imageAlt: "Item image",
    noImage: "No image",
    noImageOf: ({ name }: { name: string | number }) => `No image for ${name}`,
    noItemImage: "No image for item",
    favoriteLevel: ({ level }: { level: string | number }) => `Gift reaction level ${level}`,
  },
  ja: {
    imageAlt: "アイテム画像",
    noImage: "画像なし",
    noImageOf: ({ name }: { name: string | number }) => `${name}の画像なし`,
    noItemImage: "アイテム画像なし",
    favoriteLevel: ({ level }: { level: string | number }) => `好み度${level}`,
  },
});
