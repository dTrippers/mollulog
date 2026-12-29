// Written by scripts/build-messages.mjs from "accountLeaveNotice" in messages/*/account.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    heading: "회원 탈퇴를 진행할까요?",
    description: "탈퇴하면 모든 데이터에 접근할 수 없고 복구할 수 없어요. 정말 진행할까요?",
  },
  en: {
    heading: "Delete your account?",
    description: "Once you delete your account, you can't access any of your data, and it can't be recovered. Do you want to continue?",
  },
  ja: {
    heading: "退会手続きを進めますか？",
    description: "退会するとすべてのデータにアクセスできなくなり、復元もできません。本当に進めますか？",
  },
});
