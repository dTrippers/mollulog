// Written by scripts/build-messages.mjs from "navigationMenuRow" in messages/*/layout.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    addFavorite: "즐겨찾기에 추가",
    removeFavorite: "즐겨찾기에서 제거",
    addMenuFavorite: ({ menu }: { menu: string | number }) => `${menu} 즐겨찾기에 추가`,
    removeMenuFavorite: ({ menu }: { menu: string | number }) => `${menu} 즐겨찾기에서 제거`,
  },
  en: {
    addFavorite: "Add to favorites",
    removeFavorite: "Remove from favorites",
    addMenuFavorite: ({ menu }: { menu: string | number }) => `Add ${menu} to favorites`,
    removeMenuFavorite: ({ menu }: { menu: string | number }) => `Remove ${menu} from favorites`,
  },
});
