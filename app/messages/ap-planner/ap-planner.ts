// Written by scripts/build-messages.mjs from "apPlanner" in messages/*/ap-planner.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    noPurchases: "구매 기록 없음",
    autoRepurchasing: "자동 재구매 중",
    noActivePackage: "진행 중인 패키지 없음",
    until: ({ date }: { date: string | number }) => `${date}까지`,
    mailboxOverflow: ({ limit, overflow, until }: { limit: string | number; overflow: string | number; until: string | number }) => ` (${limit} AP를 넘는 ${overflow} AP는 우편함으로 · ${until}까지 받기)`,
    drainBeforeStockpile: "카페 AP를 받고 AP를 모두 사용하기 · 이후 접속할 시각까지 게임에 접속하지 않기",
    startStockpile: "AP 모으기 시작 · 이후 접속할 시각까지 게임에 접속하지 않기",
    naturalFull: ({ maxAp }: { maxAp: string | number }) => `자연 회복이 최대 AP ${maxAp}에 도달하면 멈춰요`,
    natural: ({ ap }: { ap: string | number }) => `자연 회복으로 약 ${ap} AP 모아요`,
    apPackage: ({ ap, overflow }: { ap: string | number; overflow: string | number }) => `접속하면 2주 AP 패키지 +${ap} AP 자동 수령${overflow}`,
    accessTime: "접속할 시각",
    claimCafe: ({ alreadyLoggedIn, ap, overflow }: { alreadyLoggedIn: boolean; ap: string | number; overflow: string | number }) => `${alreadyLoggedIn ? `` : `접속해서 `}카페 AP ${ap} 받기${overflow}`,
    claimCafeLater: ({ ap, limit }: { ap: string | number; limit: string | number }) => `보유 AP가 ${limit}라 카페 AP ${ap}는 AP를 쓴 뒤 받기`,
    refills: ({ count }: { count: number }) => `AP 충전 ${count}회`,
    tacticalPurchase: ({ ap }: { ap: string | number }) => `전술 대회 AP ${ap} 구매`,
    afterAccess: ({ actions, until }: { actions: string | number; until: string | number }) => `AP를 쓰면서 ${actions} (${until} 전까지)`,
    mailbox: ({ ap, limit, until }: { ap: string | number; limit: string | number; until: string | number }) => `AP를 쓴 뒤 우편함 AP ${ap} 받기 (받은 뒤 ${limit} AP를 넘지 않을 때만 · ${until}까지)`,
  },
  en: {
    noPurchases: "No purchases",
    autoRepurchasing: "Auto-repurchasing",
    noActivePackage: "No active package",
    until: ({ date }: { date: string | number }) => `Until ${date}`,
    mailboxOverflow: ({ limit, overflow, until }: { limit: string | number; overflow: string | number; until: string | number }) => ` (${overflow} AP over ${limit} AP goes to the mailbox · claim by ${until})`,
    drainBeforeStockpile: "Collect cafe AP and spend all AP · Stay out of the game until your login time",
    startStockpile: "Start stockpiling AP · Stay out of the game until your login time",
    naturalFull: ({ maxAp }: { maxAp: string | number }) => `Natural recovery stops at your max of ${maxAp} AP`,
    natural: ({ ap }: { ap: string | number }) => `About ${ap} AP from natural recovery`,
    apPackage: ({ ap, overflow }: { ap: string | number; overflow: string | number }) => `Log in to receive +${ap} AP from the 2-Week AP Pack${overflow}`,
    accessTime: "Login time",
    claimCafe: ({ alreadyLoggedIn, ap, overflow }: { alreadyLoggedIn: boolean; ap: string | number; overflow: string | number }) => `${alreadyLoggedIn ? `Collect` : `Log in and collect`} ${ap} cafe AP${overflow}`,
    claimCafeLater: ({ ap, limit }: { ap: string | number; limit: string | number }) => `You're holding ${limit} AP, so collect the ${ap} cafe AP after spending AP`,
    refills: ({ count }: { count: number }) => `${count} AP ${pluralForm("en", count) === "one" ? `refill` : `refills`}`,
    tacticalPurchase: ({ ap }: { ap: string | number }) => `Tactical Challenge purchase (${ap} AP)`,
    afterAccess: ({ actions, until }: { actions: string | number; until: string | number }) => `While spending AP: ${actions} (before ${until})`,
    mailbox: ({ ap, limit, until }: { ap: string | number; limit: string | number; until: string | number }) => `After spending AP, claim ${ap} AP from the mailbox (only if you stay within ${limit} AP · by ${until})`,
  },
});
