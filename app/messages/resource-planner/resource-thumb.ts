// Written by scripts/build-messages.mjs from "resourceThumb" in messages/*/resource-planner.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    item: "아이템",
    noImage: "이미지 없음",
    noImageOf: ({ name }: { name: string | number }) => `${name} 이미지 없음`,
    showName: ({ name }: { name: string | number }) => `${name} 이름 표시`,
    showNameWithCount: ({ count, name }: { count: string | number; name: string | number }) => `${name} ${count}개 이름 표시`,
  },
  en: {
    item: "Item",
    noImage: "No image",
    noImageOf: ({ name }: { name: string | number }) => `${name}: no image`,
    showName: ({ name }: { name: string | number }) => `Show the name of ${name}`,
    showNameWithCount: ({ count, name }: { count: string | number; name: string | number }) => `Show the name of ${name} ×${count}`,
  },
  ja: {
    item: "アイテム",
    noImage: "画像なし",
    noImageOf: ({ name }: { name: string | number }) => `${name}の画像なし`,
    showName: ({ name }: { name: string | number }) => `${name}の名前を表示`,
    showNameWithCount: ({ count, name }: { count: string | number; name: string | number }) => `${name}（${count}個）の名前を表示`,
  },
});
