// Written by scripts/build-messages.mjs from "navigationAccountPopover" in messages/*/layout.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    signIn: "로그인",
    account: "계정",
    accountOf: ({ username }: { username: string | number }) => `계정 ${username}`,
    accountMenu: "계정 메뉴",
  },
  en: {
    signIn: "Sign in",
    account: "Account",
    accountOf: ({ username }: { username: string | number }) => `Account: ${username}`,
    accountMenu: "Account menu",
  },
  ja: {
    signIn: "ログイン",
    account: "アカウント",
    accountOf: ({ username }: { username: string | number }) => `アカウント：${username}`,
    accountMenu: "アカウントメニュー",
  },
});
