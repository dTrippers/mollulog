// Written by scripts/build-messages.mjs from "syncDraftLabels" in messages/*/data-connection.json. Do not edit.
import { formatNumber, pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    type: {
      student_state: "학생 현재 상태, 육성 목표",
      student_tier: "학생 보유 등급",
      item_inventory: "아이템 보유 수량",
    },
    itemCount: ({ count }: { count: number }) => `아이템 ${formatNumber(count)}개`,
    studentCount: ({ count }: { count: number }) => `학생 ${formatNumber(count)}명`,
    status: {
      applied: "반영됨",
      discarded: "삭제됨",
      expired: "만료됨",
      pending: "대기 중",
    },
  },
  en: {
    type: {
      student_state: "Student Current State and Growth Goals",
      student_tier: "Student Star Levels",
      item_inventory: "Item Quantities",
    },
    itemCount: ({ count }: { count: number }) => `${formatNumber(count)} ${pluralForm("en", count) === "one" ? `item` : `items`}`,
    studentCount: ({ count }: { count: number }) => `${formatNumber(count)} ${pluralForm("en", count) === "one" ? `student` : `students`}`,
    status: {
      applied: "Applied",
      discarded: "Discarded",
      expired: "Expired",
      pending: "Pending",
    },
  },
  ja: {
    type: {
      student_state: "生徒の現在の育成状況・育成目標",
      student_tier: "生徒のレアリティ",
      item_inventory: "アイテムの所持数",
    },
    itemCount: ({ count }: { count: number }) => `アイテム${formatNumber(count)}個`,
    studentCount: ({ count }: { count: number }) => `生徒${formatNumber(count)}人`,
    status: {
      applied: "反映済み",
      discarded: "削除済み",
      expired: "期限切れ",
      pending: "確認待ち",
    },
  },
});
