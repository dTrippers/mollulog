// Written by scripts/build-messages.mjs from "eventLocation" in messages/*/event-minigames.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    menuTitle: "이벤트 스케줄",
    expectedRewards: "기대 보상",
    oparts: "오파츠 · 장소에 따라 종류가 달라져요",
    opartsTotal: ({ count }: { count: string | number }) => `총 ${count}`,
    unavailable: "이벤트 스케줄 정보가 아직 없어요.",
    invalid: "이벤트 스케줄 정보가 올바르지 않아 계산할 수 없어요.",
  },
  en: {
    menuTitle: "Event Lessons",
    expectedRewards: "Expected rewards",
    oparts: "Artifacts · type depends on location",
    opartsTotal: ({ count }: { count: string | number }) => `Total ${count}`,
    unavailable: "Event Lesson details aren't available yet.",
    invalid: "Couldn't check the Event Lesson settings.",
  },
  ja: {
    menuTitle: "イベントスケジュール",
    expectedRewards: "予想報酬",
    oparts: "オーパーツ・種類は場所によって変わります",
    opartsTotal: ({ count }: { count: string | number }) => `合計${count}`,
    unavailable: "イベントスケジュールの情報はまだ利用できません。",
    invalid: "イベントスケジュールの設定を確認できませんでした。",
  },
});
