// Written by scripts/build-messages.mjs from "discordSigninFeedback" in messages/*/account.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    identityInUse: "이미 연결된 Discord 계정이에요. 다른 계정으로 다시 시도해주세요.",
    cancelled: "Discord 로그인을 취소했어요. 다시 시도해주세요.",
    failed: "Discord 로그인에 실패했어요. 다시 시도해주세요.",
  },
  en: {
    identityInUse: "This Discord account is already connected. Please try again with another account.",
    cancelled: "Discord sign-in was cancelled. Please try again.",
    failed: "Discord sign-in failed. Please try again.",
  },
  ja: {
    identityInUse: "このDiscordアカウントはすでに連携されています。別のアカウントでもう一度お試しください。",
    cancelled: "Discordログインをキャンセルしました。もう一度お試しください。",
    failed: "Discordログインに失敗しました。もう一度お試しください。",
  },
});
