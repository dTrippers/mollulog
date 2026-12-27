// Written by scripts/build-messages.mjs from "apRefillTile" in messages/*/ap-planner.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    periodTitle: ({ end, from, start, to }: { end: string | number; from: string | number; start: string | number; to: string | number }) => `${start}~${end} 매일 AP 충전 ${from} → ${to}회`,
    dayTitle: ({ count, date }: { count: number; date: string | number }) => `${date} AP 충전 ${count}회`,
    applied: "적용됨",
    undo: "되돌리기",
    shortAfter: ({ ap }: { ap: string | number }) => `적용하면 ${ap} AP 부족`,
    spareAfter: ({ ap }: { ap: string | number }) => `적용하면 ${ap} AP 여유`,
    apply: "적용",
  },
  en: {
    periodTitle: ({ end, from, start, to }: { end: string | number; from: string | number; start: string | number; to: string | number }) => `${start}–${end}: daily AP refills ${from} → ${to}`,
    dayTitle: ({ count, date }: { count: number; date: string | number }) => `${date}: ${count} AP ${pluralForm("en", count) === "one" ? `refill` : `refills`}`,
    applied: "Applied",
    undo: "Undo",
    shortAfter: ({ ap }: { ap: string | number }) => `${ap} AP short if applied`,
    spareAfter: ({ ap }: { ap: string | number }) => `${ap} AP to spare if applied`,
    apply: "Apply",
  },
  ja: {
    periodTitle: ({ end, from, start, to }: { end: string | number; from: string | number; start: string | number; to: string | number }) => `${start}〜${end}の毎日AP回復：${from} → ${to}回`,
    dayTitle: ({ count, date }: { count: number; date: string | number }) => `${date}のAP回復${count}回`,
    applied: "適用済み",
    undo: "元に戻す",
    shortAfter: ({ ap }: { ap: string | number }) => `適用するとAP${ap}不足`,
    spareAfter: ({ ap }: { ap: string | number }) => `適用するとAP${ap}余り`,
    apply: "適用",
  },
});
