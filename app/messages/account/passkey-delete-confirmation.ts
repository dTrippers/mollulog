// Written by scripts/build-messages.mjs from "passkeyDeleteConfirmation" in messages/*/account.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    trigger: "이 Passkey 삭제",
    legend: "Passkey 삭제 확인",
    notice: "정말 삭제할까요? 삭제된 Passkey는 복구할 수 없어요.",
    cancel: "취소",
    deleting: "삭제 중...",
    confirm: "삭제",
  },
  en: {
    trigger: "Delete this passkey",
    legend: "Confirm deleting the passkey",
    notice: "Delete this passkey? A deleted passkey can't be recovered.",
    cancel: "Cancel",
    deleting: "Deleting...",
    confirm: "Delete",
  },
  ja: {
    trigger: "このパスキーを削除",
    legend: "パスキー削除の確認",
    notice: "本当に削除しますか？削除したパスキーは復元できません。",
    cancel: "キャンセル",
    deleting: "削除中…",
    confirm: "削除",
  },
});
