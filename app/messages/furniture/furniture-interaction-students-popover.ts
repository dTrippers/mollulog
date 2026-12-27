// Written by scripts/build-messages.mjs from "furnitureInteractionStudentsPopover" in messages/*/furniture.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    heading: "상호작용 학생",
    show: ({ count, furnitureName }: { count: number; furnitureName: string | number }) => `${furnitureName} 상호작용 학생 ${count}명 보기`,
    nameUnavailable: "이름 확인 불가",
  },
  en: {
    heading: "Interacting Students",
    show: ({ count, furnitureName }: { count: number; furnitureName: string | number }) => `View the ${pluralForm("en", count) === "one" ? `student` : `${count} students`} who can interact with ${furnitureName}`,
    nameUnavailable: "Name unavailable",
  },
  ja: {
    heading: "家具モーションのある生徒",
    show: ({ count, furnitureName }: { count: number; furnitureName: string | number }) => `${furnitureName}の家具モーションがある生徒${count}人を表示`,
    nameUnavailable: "名前不明",
  },
});
