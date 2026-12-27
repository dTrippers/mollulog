// Written by scripts/build-messages.mjs from "apCalculationMethodSheet" in messages/*/ap-planner.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "계산 방식",
    baseTitle: "기본 계산에 포함하는 AP",
    baseRegen: "6분마다 1 AP (계정 레벨에 따른 최대 보유 AP량까지)",
    baseCafe: "카페 1호점 생산 AP (카페 쾌적도에 따른 최대 보유 AP량까지)",
    baseDaily: "일일 미션 (150 AP)",
    optionalTitle: "플레이 조건에 따라 포함하는 AP",
    optionalPyroxene: "청휘석을 이용한 AP 충전",
    optionalTactical: "전술 대회 코인을 이용한 AP 충전",
    optionalPackage: "2주 AP 패키지 구매",
    stockpileTitle: "AP 모으기 계산 방법",
    stockpile: "이벤트 개최 하루 전에 AP를 모두 사용하고 그 뒤로 모으는 상황을 가정하여 계산해요.",
  },
  en: {
    title: "How It's Calculated",
    baseTitle: "AP in the basic calculation",
    baseRegen: "1 AP every 6 minutes (up to the max AP for your account level)",
    baseCafe: "AP produced by the first cafe (up to the storage limit for its Cafe Rank)",
    baseDaily: "Daily Tasks (150 AP)",
    optionalTitle: "AP included depending on your play settings",
    optionalPyroxene: "AP refills bought with Pyroxene",
    optionalTactical: "AP bought with Tactical Challenge coins",
    optionalPackage: "2-Week AP Pack",
    stockpileTitle: "How the AP stockpile is calculated",
    stockpile: "It assumes you spend all your AP one day before the event opens and save up from then on.",
  },
  ja: {
    title: "計算方法",
    baseTitle: "基本の計算に含むAP",
    baseRegen: "6分ごとにAP1（先生レベルに応じた最大APまで）",
    baseCafe: "カフェ1号店で生産されるAP（カフェの快適度に応じた最大保管量まで）",
    baseDaily: "デイリーミッション（AP150）",
    optionalTitle: "プレイ条件に応じて含むAP",
    optionalPyroxene: "青輝石によるAP回復",
    optionalTactical: "戦術コインによるAP回復",
    optionalPackage: "2weeksスタミナパッケージの購入",
    stockpileTitle: "AP貯めの計算方法",
    stockpile: "イベント開催の1日前にAPを使い切り、その後貯める想定で計算します。",
  },
});
