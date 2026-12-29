// Written by scripts/build-messages.mjs from "leave" in messages/*/account.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "회원 탈퇴",
    back: "프로필 관리",
    failed: "탈퇴 처리에 실패했어요. 잠시 후 다시 시도해주세요.",
    submit: "회원 탈퇴",
    submitting: "탈퇴 처리 중...",
  },
  en: {
    title: "Delete Account",
    back: "Edit Profile",
    failed: "Couldn't delete your account. Please try again in a moment.",
    submit: "Delete account",
    submitting: "Deleting account...",
  },
  ja: {
    title: "退会",
    back: "プロフィール管理",
    failed: "退会処理に失敗しました。しばらくしてからもう一度お試しください。",
    submit: "退会する",
    submitting: "退会処理中…",
  },
});
