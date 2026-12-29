// Written by scripts/build-messages.mjs from "confirmRankDialog" in messages/*/raid-records.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "순위 확정하기",
    label: "확정 순위",
    suffix: "위",
    required: "순위를 입력해 주세요.",
    hint: "게임에서 확인한 순위와 같으면 그대로 저장해 주세요.",
    cancel: "취소",
    saving: "저장 중…",
    save: "확정 순위로 저장",
  },
  en: {
    title: "Confirm Rank",
    label: "Confirmed Rank",
    suffix: "",
    required: "Enter a rank.",
    hint: "If this matches the rank you saw in the game, save it as it is.",
    cancel: "Cancel",
    saving: "Saving…",
    save: "Save as confirmed rank",
  },
  ja: {
    title: "順位を確定",
    label: "確定順位",
    suffix: "位",
    required: "順位を入力してください。",
    hint: "ゲームで確認した順位と同じなら、そのまま保存してください。",
    cancel: "キャンセル",
    saving: "保存中…",
    save: "確定順位で保存",
  },
});
