// Written by scripts/build-messages.mjs from "discordProfileFeedback" in messages/*/account.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    linked: "Discord 로그인 계정이 연결됐어요.",
    identityInUse: "이미 다른 선생님 계정에 연결된 Discord 계정이에요.",
    signinRequired: "로그인 후 다시 시도해주세요.",
    cancelled: "Discord 로그인을 취소했어요. 다시 시도해주세요.",
    failed: "Discord 계정 연결에 실패했어요. 다시 시도해주세요.",
  },
  en: {
    linked: "Discord sign-in account connected.",
    identityInUse: "This Discord account is already connected to another Sensei's account.",
    signinRequired: "Please sign in and try again.",
    cancelled: "Discord sign-in was canceled. Please try again.",
    failed: "Couldn't connect your Discord account. Please try again.",
  },
  ja: {
    linked: "Discordログインアカウントを連携しました。",
    identityInUse: "このDiscordアカウントは、すでに別の先生のアカウントに連携されています。",
    signinRequired: "ログインしてからもう一度お試しください。",
    cancelled: "Discordログインをキャンセルしました。もう一度お試しください。",
    failed: "Discordアカウントの連携に失敗しました。もう一度お試しください。",
  },
});
