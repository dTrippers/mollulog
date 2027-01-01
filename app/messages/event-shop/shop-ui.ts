// Written by scripts/build-messages.mjs from "shopUi" in messages/*/event-shop.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    noImageOf: ({ name }: { name: string | number }) => `${name} 이미지 없음`,
    noCurrencyImage: "재화 이미지 없음",
  },
  en: {
    noImageOf: ({ name }: { name: string | number }) => `${name}: no image`,
    noCurrencyImage: "Currency: no image",
  },
  ja: {
    noImageOf: ({ name }: { name: string | number }) => `${name}の画像なし`,
    noCurrencyImage: "財貨の画像なし",
  },
});
