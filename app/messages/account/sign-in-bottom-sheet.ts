// Written by scripts/build-messages.mjs from "signInBottomSheet" in messages/*/account.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "로그인",
    close: "로그인 창 닫기",
    google: "Google 계정으로 로그인",
    discord: "Discord 계정으로 로그인",
    github: "GitHub 계정으로 로그인",
    passkey: "Passkey로 로그인",
    description: "로그인 후 학생 정보, 미래시 계획을 관리해보세요.",
    passkeyUnavailable: "이 브라우저에서는 Passkey를 사용할 수 없어요. 다른 방법으로 로그인해주세요.",
    passkeyFailed: "Passkey 조회에 실패했어요. 다른 방법으로 로그인해주세요.",
  },
  en: {
    title: "Sign in",
    close: "Close sign-in",
    google: "Sign in with Google",
    discord: "Sign in with Discord",
    github: "Sign in with GitHub",
    passkey: "Sign in with a passkey",
    description: "Sign in to manage your students and content forecast plans.",
    passkeyUnavailable: "This browser doesn't support passkeys. Please sign in another way.",
    passkeyFailed: "Passkey sign-in failed. Please sign in another way.",
  },
  ja: {
    title: "ログイン",
    close: "ログイン画面を閉じる",
    google: "Googleアカウントでログイン",
    discord: "Discordアカウントでログイン",
    github: "GitHubアカウントでログイン",
    passkey: "パスキーでログイン",
    description: "ログインして、生徒の情報や今後の募集計画を管理しましょう。",
    passkeyUnavailable: "このブラウザではパスキーを使用できません。別の方法でログインしてください。",
    passkeyFailed: "パスキーの確認に失敗しました。別の方法でログインしてください。",
  },
});
