import { ResourceTypeEnum } from "~/graphql/graphql";
import type { RewardItem } from "~/domain/event-shop";
import type { CardGamePlan, CardGameResource, CardGameView } from "./card-game";

// Stage B1 stand-in for the data the card game screen will read. The values are the JP rerun (ccg_id 10848) of 여름 하늘의
// 프로미스: BAQL `eventMinigameConfig.cardGame` fields plus the shop calculation. The loader that replaces this module
// maps the real fields into the same `CardGameView`.

const TEA: CardGameResource = { resourceType: ResourceTypeEnum.Item, resourceUid: "85433", resourceName: "산해경 다원의 명차" };
const ELEPH: CardGameResource = { resourceType: ResourceTypeEnum.Item, resourceUid: "26015", resourceName: "이치카(수영복)의 엘레프" };
const PERK_CURRENCY: CardGameResource = { resourceType: ResourceTypeEnum.Item, resourceUid: "85434", resourceName: "프라이빗 비치 팸플릿" };
const PYROXENE: CardGameResource = { resourceType: ResourceTypeEnum.Currency, resourceUid: "3", resourceName: "청휘석" };
const ARMBAND: CardGameResource = { resourceType: ResourceTypeEnum.Item, resourceUid: "85430", resourceName: "정의실현부 완장" };
const CREDIT: CardGameResource = { resourceType: ResourceTypeEnum.Currency, resourceUid: "1", resourceName: "크레딧" };
const BLUEPRINT_BOX: CardGameResource = { resourceType: ResourceTypeEnum.Item, resourceUid: "110021", resourceName: "만능 설계도 추첨 상자" };
const REPORT: CardGameResource = { resourceType: ResourceTypeEnum.Item, resourceUid: "12", resourceName: "상급 활동 보고서" };
const TOTEM_1: CardGameResource = { resourceType: ResourceTypeEnum.Item, resourceUid: "200", resourceName: "토템폴 조각" };
const TOTEM_2: CardGameResource = { resourceType: ResourceTypeEnum.Item, resourceUid: "201", resourceName: "파손된 토템폴" };
const TOTEM_3: CardGameResource = { resourceType: ResourceTypeEnum.Item, resourceUid: "202", resourceName: "수리된 토템폴" };
const TOTEM_4: CardGameResource = { resourceType: ResourceTypeEnum.Item, resourceUid: "203", resourceName: "온전한 토템폴" };
const DOLL_1: CardGameResource = { resourceType: ResourceTypeEnum.Item, resourceUid: "230", resourceName: "머리가 자라는 인형 조각" };
const DOLL_2: CardGameResource = { resourceType: ResourceTypeEnum.Item, resourceUid: "231", resourceName: "파손된 머리가 자라는 인형" };
const DOLL_3: CardGameResource = { resourceType: ResourceTypeEnum.Item, resourceUid: "232", resourceName: "수리된 머리가 자라는 인형" };
const DOLL_4: CardGameResource = { resourceType: ResourceTypeEnum.Item, resourceUid: "233", resourceName: "온전한 머리가 자라는 인형" };

const TEA_ALBUM_TICKET: CardGameResource = { resourceType: ResourceTypeEnum.Item, resourceUid: "150051", resourceName: "티파티 앨범 수납장 교환 티켓" };

const item = (resource: CardGameResource, quantity: number): RewardItem => ({ ...resource, quantity });

const rewardTiers: CardGameView["config"]["rewardTiers"] = [
  { minPoint: 1, rewards: [item(PERK_CURRENCY, 10), item(ELEPH, 3), item(TEA, 10), item(CREDIT, 200000), item(REPORT, 25), item(BLUEPRINT_BOX, 100), item(TOTEM_1, 3), item(TOTEM_2, 2), item(TOTEM_3, 1), item(DOLL_1, 3), item(DOLL_2, 2), item(DOLL_3, 1)] },
  { minPoint: 2, rewards: [item(PERK_CURRENCY, 11), item(CREDIT, 300000), item(REPORT, 1)] },
  { minPoint: 3, rewards: [item(PERK_CURRENCY, 12), item(CREDIT, 300000), item(REPORT, 1), item(BLUEPRINT_BOX, 10)] },
  { minPoint: 4, rewards: [item(PERK_CURRENCY, 13), item(CREDIT, 300000), item(REPORT, 1)] },
  { minPoint: 5, rewards: [item(PERK_CURRENCY, 14), item(CREDIT, 200000), item(REPORT, 1), item(BLUEPRINT_BOX, 10)] },
  { minPoint: 6, rewards: [item(PERK_CURRENCY, 15), item(CREDIT, 200000), item(REPORT, 1), item(BLUEPRINT_BOX, 10)] },
  { minPoint: 7, rewards: [item(PERK_CURRENCY, 16), item(CREDIT, 200000), item(REPORT, 1), item(BLUEPRINT_BOX, 10)] },
  { minPoint: 8, rewards: [item(PERK_CURRENCY, 17), item(ELEPH, 1), item(CREDIT, 100000), item(REPORT, 1)] },
  { minPoint: 9, rewards: [item(PERK_CURRENCY, 18), item(CREDIT, 100000), item(REPORT, 1), item(BLUEPRINT_BOX, 10)] },
  { minPoint: 10, rewards: [item(PERK_CURRENCY, 19), item(CREDIT, 100000), item(REPORT, 1)] },
  { minPoint: 11, rewards: [item(PERK_CURRENCY, 20), item(CREDIT, 100000), item(REPORT, 1)] },
  { minPoint: 12, rewards: [item(PERK_CURRENCY, 21), item(CREDIT, 100000), item(REPORT, 1), item(BLUEPRINT_BOX, 10)] },
  { minPoint: 13, rewards: [item(PERK_CURRENCY, 22), item(CREDIT, 100000), item(REPORT, 1)] },
  { minPoint: 14, rewards: [item(PERK_CURRENCY, 23), item(CREDIT, 100000), item(REPORT, 1)] },
  { minPoint: 15, rewards: [item(PERK_CURRENCY, 24), item(ELEPH, 1), item(CREDIT, 100000), item(REPORT, 2), item(BLUEPRINT_BOX, 10), item(TOTEM_1, 1), item(TOTEM_2, 1), item(TOTEM_3, 1), item(DOLL_1, 1), item(DOLL_2, 1), item(DOLL_3, 1), item(TOTEM_4, 1), item(DOLL_4, 1)] },
  { minPoint: 16, rewards: [item(PERK_CURRENCY, 25)] },
  { minPoint: 17, rewards: [item(PERK_CURRENCY, 26), item(BLUEPRINT_BOX, 10)] },
  { minPoint: 18, rewards: [item(PERK_CURRENCY, 27)] },
  { minPoint: 19, rewards: [item(PERK_CURRENCY, 28), item(BLUEPRINT_BOX, 10)] },
  { minPoint: 20, rewards: [item(PERK_CURRENCY, 29)] },
  { minPoint: 21, rewards: [item(PERK_CURRENCY, 30), item(BLUEPRINT_BOX, 10)] },
];

const perks: CardGameView["config"]["perks"] = [
  { uid: "perk-1", name: "전술 다양성 재고", description: "보상 선택 화면에서, 다시 획득을 시도할 수 있는 횟수가 1 증가한다", cost: 1, requiredPerkUids: [], shopOrder: 1 },
  { uid: "perk-2", name: "전투간 휴식 (1단계)", description: "게임 시작 시: 아군 스트라이커가 한 명만 있을 경우, 체력을 1 회복한다. (가장 높은 단계의 효과만 적용)", cost: 15, requiredPerkUids: ["perk-1"], shopOrder: 2 },
  { uid: "perk-3", name: "피해량 증가 (1단계)", description: "게임 시작 시: 아군 스트라이커가 한 명만 있을 경우, 이치카(수영복)의 EX스킬 위력이 1 증가한다. (가장 높은 단계의 효과만 적용)", cost: 15, requiredPerkUids: ["perk-1"], shopOrder: 3 },
  { uid: "perk-4", name: "체력 향상 (1단계)", description: "게임 시작 시: 이치카(수영복)의 최대 체력이 1 증가한다. (가장 높은 단계의 효과만 적용)", cost: 15, requiredPerkUids: ["perk-1"], shopOrder: 4 },
  { uid: "perk-5", name: "단단한 장갑 (1단계)", description: "게임 시작 시: 무작위 아군에게 보호막을 1 부여한다. (가장 높은 단계의 효과만 적용)", cost: 30, requiredPerkUids: ["perk-2"], shopOrder: 5 },
  { uid: "perk-6", name: "회복량 증가 (1단계)", description: "게임 시작 시: 이치카(수영복)의 서브스킬 위력이 1 증가한다. (가장 높은 단계의 효과만 적용)", cost: 30, requiredPerkUids: ["perk-3"], shopOrder: 6 },
  { uid: "perk-7", name: "신속한 행동 (1단계)", description: "게임 시작 시: 무작위 손패의 카드 1장의 코스트가 1 감소한다. (가장 높은 단계의 효과만 적용)", cost: 30, requiredPerkUids: ["perk-4"], shopOrder: 7 },
  { uid: "perk-8", name: "전술 다양성 재고", description: "보상 선택 화면에서, 다시 획득을 시도할 수 있는 횟수가 1 증가한다", cost: 50, requiredPerkUids: ["perk-5", "perk-6", "perk-7"], shopOrder: 8 },
  { uid: "perk-9", name: "전술 최적화", description: "카드 버리기 횟수가 1 증가한다", cost: 50, requiredPerkUids: ["perk-8"], shopOrder: 9 },
  { uid: "perk-10", name: "전투간 휴식 (2단계)", description: "게임 시작 시: 무작위 아군의 체력을 1 회복한다. (가장 높은 단계의 효과만 적용)", cost: 50, requiredPerkUids: ["perk-9"], shopOrder: 10 },
  { uid: "perk-11", name: "피해량 증가 (2단계)", description: "게임 시작 시: 이치카(수영복)의 EX스킬 위력이 1 증가한다. (가장 높은 단계의 효과만 적용)", cost: 50, requiredPerkUids: ["perk-9"], shopOrder: 11 },
  { uid: "perk-12", name: "체력 향상 (2단계)", description: "게임 시작 시: 이치카(수영복)의 최대 체력이 2 증가한다. (가장 높은 단계의 효과만 적용)", cost: 50, requiredPerkUids: ["perk-9"], shopOrder: 12 },
  { uid: "perk-13", name: "단단한 장갑 (2단계)", description: "게임 시작 시: 모든 아군에게 보호막을 1 부여한다. (가장 높은 단계의 효과만 적용)", cost: 75, requiredPerkUids: ["perk-10"], shopOrder: 13 },
  { uid: "perk-14", name: "회복량 증가 (2단계)", description: "게임 시작 시: 이치카(수영복)의 서브스킬 위력이 1 증가한다. 아군 스트라이커가 한 명만 있을 경우, 이치카(수영복)의 서브스킬 위력이 추가로 1 증가한다. (가장 높은 단계의 효과만 적용)", cost: 75, requiredPerkUids: ["perk-11"], shopOrder: 14 },
  { uid: "perk-15", name: "신속한 행동 (2단계)", description: "게임 시작 시: 손패의 모든 카드의 코스트가 1 감소한다. (가장 높은 단계의 효과만 적용)", cost: 75, requiredPerkUids: ["perk-12"], shopOrder: 15 },
  { uid: "perk-16", name: "전술 다양성 재고", description: "보상 선택 화면에서, 다시 획득을 시도할 수 있는 횟수가 1 증가한다", cost: 90, requiredPerkUids: ["perk-13", "perk-14", "perk-15"], shopOrder: 16 },
  { uid: "perk-17", name: "전투간 휴식 (3단계)", description: "게임 시작 시: 모든 아군의 체력을 1 회복한다. (가장 높은 단계의 효과만 적용)", cost: 100, requiredPerkUids: ["perk-16"], shopOrder: 17 },
  { uid: "perk-18", name: "피해량 증가 (3단계)", description: "게임 시작 시: 모든 아군 스트라이커의 EX스킬 위력이 1 증가한다. (가장 높은 단계의 효과만 적용)", cost: 100, requiredPerkUids: ["perk-16"], shopOrder: 18 },
  { uid: "perk-19", name: "체력 향상 (3단계)", description: "게임 시작 시: 이치카(수영복)의 최대 체력이 3 증가한다. (가장 높은 단계의 효과만 적용)", cost: 100, requiredPerkUids: ["perk-16"], shopOrder: 19 },
  { uid: "perk-20", name: "단단한 장갑 (3단계)", description: "게임 시작 시: 모든 아군에게 보호막을 2 부여한다. (가장 높은 단계의 효과만 적용)", cost: 100, requiredPerkUids: ["perk-17"], shopOrder: 20 },
  { uid: "perk-21", name: "회복량 증가 (3단계)", description: "게임 시작 시: 이치카(수영복)의 서브스킬 위력이 2 증가한다. (가장 높은 단계의 효과만 적용)", cost: 100, requiredPerkUids: ["perk-18"], shopOrder: 21 },
  { uid: "perk-22", name: "신속한 행동 (3단계)", description: "게임 시작 시: 손패의 모든 카드의 코스트가 2 감소한다. (가장 높은 단계의 효과만 적용)", cost: 100, requiredPerkUids: ["perk-19"], shopOrder: 22 },
  { uid: "perk-23", name: "전술 다양성 재고", description: "보상 선택 화면에서, 다시 획득을 시도할 수 있는 횟수가 1 증가한다", cost: 100, requiredPerkUids: ["perk-20", "perk-21", "perk-22"], shopOrder: 23 },
  { uid: "perk-24", name: "전술 최적화", description: "카드 버리기 횟수가 1 증가한다", cost: 110, requiredPerkUids: ["perk-23"], shopOrder: 24 },
  { uid: "perk-25", name: "전술 권한 개방: 속사", description: "게임 시작 시: 이치카(수영복)의 EX스킬 코스트가 1 감소한다.", cost: 150, requiredPerkUids: ["perk-24"], shopOrder: 25 },
  { uid: "perk-26", name: "전술 권한 개방: 증강", description: "내 Phase 시작 시: 코스트를 1 추가로 회복한다.", cost: 150, requiredPerkUids: ["perk-25"], shopOrder: 26 },
];

const floors: CardGameView["config"]["floors"] = [
  { floor: 1, mapCount: 1, nodesPerPath: 7 },
  { floor: 2, mapCount: 10, nodesPerPath: 7 },
  { floor: 3, mapCount: 10, nodesPerPath: 7 },
];

const missions: NonNullable<CardGameView["config"]["missions"]> = {
  runCounts: [{ count: 1, reward: item(PYROXENE, 30) }, { count: 3, reward: item(PYROXENE, 30) }, { count: 5, reward: item(PYROXENE, 30) }, { count: 7, reward: item(PYROXENE, 30) }, { count: 10, reward: item(PYROXENE, 30) }],
  firstFullClear: [item(ELEPH, 20)],
  perkActivation: [1, 3, 5, 7].map((count) => ({ count, reward: item(CREDIT, 2000000) }))
    .concat([10, 13, 16, 19].map((count) => ({ count, reward: item(CREDIT, 4000000) })))
    .concat([{ count: 22, reward: item(CREDIT, 6000000) }, { count: 26, reward: item(TEA_ALBUM_TICKET, 1) }]),
};

const display: CardGameView["display"] = {
  rewardOrder: [TEA, ELEPH, PYROXENE, PERK_CURRENCY, CREDIT, BLUEPRINT_BOX, REPORT],
  stageColumnOrder: [TEA, ELEPH, PERK_CURRENCY, CREDIT, REPORT, BLUEPRINT_BOX],
  growthGroups: [
    [TOTEM_1, TOTEM_2, TOTEM_3, TOTEM_4],
    [DOLL_1, DOLL_2, DOLL_3, DOLL_4],
  ],
  studentGrowth: ELEPH,
};

const startingStrikers: CardGameView["config"]["startingStrikers"] = [
  { uid: "striker-ichika-swimsuit", name: "이치카(수영복)", maxHealth: 8, exCost: 2 },
];

const startingDeck: CardGameView["config"]["startingDeck"] = [
  { uid: "card-1", name: "전속 전진", cost: 1, copies: 2 },
  { uid: "card-2", name: "난공불락", cost: 1, copies: 2 },
  { uid: "card-3", name: "작열하는 더위", cost: 1, copies: 2 },
  { uid: "card-4", name: "백화요란식 제압술", cost: 1, copies: 2 },
  { uid: "card-5", name: "장전된 물총", cost: 1, copies: 2 },
];

// The shop calculator's state for the example plans: every limited product picked, no 산해경 다원의 명차 owned.
export const CARD_GAME_FIXTURE_SHOP_REQUIRED = 186;

export function cardGameFixtureView(options: { held?: number; withMissions?: boolean } = {}): CardGameView {
  const { held = 0, withMissions = true } = options;
  return {
    config: {
      entryCost: item(ARMBAND, 2000),
      perkCostResource: PERK_CURRENCY,
      perks,
      startingStrikers,
      startingDeck,
      floors,
      rewardTiers,
      missions: withMissions ? missions : null,
    },
    display,
    shop: { currency: TEA, required: CARD_GAME_FIXTURE_SHOP_REQUIRED, held },
  };
}

export const CARD_GAME_FIXTURE_PLANS = {
  "A": { games: [{ progress: 5, done: false }, { progress: 11, done: false }, { progress: 21, done: false }], sweeps: 7, sweepsDone: 0 },
  "B": { games: [{ progress: 21, done: false }], sweeps: 18, sweepsDone: 0 },
  "C": { games: [{ progress: 21, done: false }], sweeps: 4, sweepsDone: 0 },
  "D": { games: [{ progress: 10, done: false }, { progress: 16, done: false }], sweeps: 0, sweepsDone: 0 },
  "min": { games: [{ progress: 0, done: false }], sweeps: 0, sweepsDone: 0 },
  "max": { games: [{ progress: 3, done: false }, { progress: 7, done: false }, { progress: 12, done: false }, { progress: 18, done: false }, { progress: 21, done: false }], sweeps: 30, sweepsDone: 0 },
  "A-done": { games: [{ progress: 5, done: true }, { progress: 11, done: false }, { progress: 21, done: false }], sweeps: 7, sweepsDone: 0 },
  "A-nomission": { games: [{ progress: 5, done: false }, { progress: 11, done: false }, { progress: 21, done: false }], sweeps: 7, sweepsDone: 0 },
} satisfies Record<string, CardGamePlan>;

// What data.json (the prototype data) says each plan yields; the unit tests assert these.
export const CARD_GAME_FIXTURE_EXPECTED = {
  "A": {
    title: "처음 하는 경우: 세 번째 게임에 완주, 이후 소탕 7회",
    held: 0,
    withMissions: true,
    runs: 10,
    armbands: 20000,
    shopShort: 86,
    rewards: {"산해경 다원의 명차": 100, "이치카(수영복)의 엘레프": 67, "프라이빗 비치 팸플릿": 3585, "크레딧": 23400000, "만능 설계도 추첨 상자": 1870, "상급 활동 보고서": 384, "청휘석": 150},
    growth: {"토템폴 조각": 38, "파손된 토템폴": 28, "수리된 토템폴": 18, "온전한 토템폴": 8, "머리가 자라는 인형 조각": 38, "파손된 머리가 자라는 인형": 28, "수리된 머리가 자라는 인형": 18, "온전한 머리가 자라는 인형": 8},
    milestones: { missionRunCounts: [1, 3, 5, 7, 10], firstFullClearAt: 3, allPerksAt: 6, shopFilledAt: null },
  },
  "B": {
    title: "상점까지 채우는 경우: 첫 게임에 완주, 이후 소탕 18회",
    held: 0,
    withMissions: true,
    runs: 19,
    armbands: 38000,
    shopShort: 0,
    rewards: {"산해경 다원의 명차": 190, "이치카(수영복)의 엘레프": 115, "프라이빗 비치 팸플릿": 7980, "크레딧": 47500000, "만능 설계도 추첨 상자": 3800, "상급 활동 보고서": 760, "청휘석": 150},
    growth: {"토템폴 조각": 76, "파손된 토템폴": 57, "수리된 토템폴": 38, "온전한 토템폴": 19, "머리가 자라는 인형 조각": 76, "파손된 머리가 자라는 인형": 57, "수리된 머리가 자라는 인형": 38, "온전한 머리가 자라는 인형": 19},
    milestones: { missionRunCounts: [1, 3, 5, 7, 10], firstFullClearAt: 1, allPerksAt: 5, shopFilledAt: 19 },
  },
  "C": {
    title: "특성까지만 하는 경우: 첫 게임에 완주, 이후 소탕 4회",
    held: 0,
    withMissions: true,
    runs: 5,
    armbands: 10000,
    shopShort: 136,
    rewards: {"산해경 다원의 명차": 50, "이치카(수영복)의 엘레프": 45, "프라이빗 비치 팸플릿": 2100, "크레딧": 12500000, "만능 설계도 추첨 상자": 1000, "상급 활동 보고서": 200, "청휘석": 90},
    growth: {"토템폴 조각": 20, "파손된 토템폴": 15, "수리된 토템폴": 10, "온전한 토템폴": 5, "머리가 자라는 인형 조각": 20, "파손된 머리가 자라는 인형": 15, "수리된 머리가 자라는 인형": 10, "온전한 머리가 자라는 인형": 5},
    milestones: { missionRunCounts: [1, 3, 5], firstFullClearAt: 1, allPerksAt: 5, shopFilledAt: null },
  },
  "D": {
    title: "완주하지 못한 경우: 게임 2번, 소탕 없음",
    held: 0,
    withMissions: true,
    runs: 2,
    armbands: 4000,
    shopShort: 166,
    rewards: {"산해경 다원의 명차": 20, "이치카(수영복)의 엘레프": 9, "프라이빗 비치 팸플릿": 425, "크레딧": 4500000, "만능 설계도 추첨 상자": 320, "상급 활동 보고서": 74, "청휘석": 30},
    growth: {"토템폴 조각": 7, "파손된 토템폴": 5, "수리된 토템폴": 3, "온전한 토템폴": 1, "머리가 자라는 인형 조각": 7, "파손된 머리가 자라는 인형": 5, "수리된 머리가 자라는 인형": 3, "온전한 머리가 자라는 인형": 1},
    milestones: { missionRunCounts: [1], firstFullClearAt: null, allPerksAt: null, shopFilledAt: null },
  },
  "min": {
    title: "최소: 첫 전투에서 지고 정산 1번",
    held: 0,
    withMissions: true,
    runs: 1,
    armbands: 2000,
    shopShort: 186,
    rewards: {"산해경 다원의 명차": 0, "이치카(수영복)의 엘레프": 0, "프라이빗 비치 팸플릿": 0, "크레딧": 0, "만능 설계도 추첨 상자": 0, "상급 활동 보고서": 0, "청휘석": 30},
    growth: {"토템폴 조각": 0, "파손된 토템폴": 0, "수리된 토템폴": 0, "온전한 토템폴": 0, "머리가 자라는 인형 조각": 0, "파손된 머리가 자라는 인형": 0, "수리된 머리가 자라는 인형": 0, "온전한 머리가 자라는 인형": 0},
    milestones: { missionRunCounts: [1], firstFullClearAt: null, allPerksAt: null, shopFilledAt: null },
  },
  "max": {
    title: "극단: 게임 5번 뒤 완주, 이후 소탕 30회",
    held: 0,
    withMissions: true,
    runs: 35,
    armbands: 70000,
    shopShort: 0,
    rewards: {"산해경 다원의 명차": 350, "이치카(수영복)의 엘레프": 190, "프라이빗 비치 팸플릿": 13663, "크레딧": 84700000, "만능 설계도 추첨 상자": 6790, "상급 활동 보고서": 1374, "청휘석": 150},
    growth: {"토템폴 조각": 137, "파손된 토템폴": 102, "수리된 토템폴": 67, "온전한 토템폴": 32, "머리가 자라는 인형 조각": 137, "파손된 머리가 자라는 인형": 102, "수리된 머리가 자라는 인형": 67, "온전한 머리가 자라는 인형": 32},
    milestones: { missionRunCounts: [1, 3, 5, 7, 10], firstFullClearAt: 5, allPerksAt: 7, shopFilledAt: 19 },
  },
  "A-done": {
    title: "예시 A에서 게임 1을 완료로 표시하고 그 명차 10개를 보유",
    held: 10,
    withMissions: true,
    runs: 10,
    armbands: 20000,
    shopShort: 86,
    rewards: {"산해경 다원의 명차": 100, "이치카(수영복)의 엘레프": 67, "프라이빗 비치 팸플릿": 3585, "크레딧": 23400000, "만능 설계도 추첨 상자": 1870, "상급 활동 보고서": 384, "청휘석": 150},
    growth: {"토템폴 조각": 38, "파손된 토템폴": 28, "수리된 토템폴": 18, "온전한 토템폴": 8, "머리가 자라는 인형 조각": 38, "파손된 머리가 자라는 인형": 28, "수리된 머리가 자라는 인형": 18, "온전한 머리가 자라는 인형": 8},
    milestones: { missionRunCounts: [1, 3, 5, 7, 10], firstFullClearAt: 3, allPerksAt: 6, shopFilledAt: null },
  },
  "A-nomission": {
    title: "예시 A, BAQL에 미션 데이터가 없을 때",
    held: 0,
    withMissions: false,
    runs: 10,
    armbands: 20000,
    shopShort: 86,
    rewards: {"산해경 다원의 명차": 100, "이치카(수영복)의 엘레프": 47, "프라이빗 비치 팸플릿": 3585, "크레딧": 23400000, "만능 설계도 추첨 상자": 1870, "상급 활동 보고서": 384},
    growth: {"토템폴 조각": 38, "파손된 토템폴": 28, "수리된 토템폴": 18, "온전한 토템폴": 8, "머리가 자라는 인형 조각": 38, "파손된 머리가 자라는 인형": 28, "수리된 머리가 자라는 인형": 18, "온전한 머리가 자라는 인형": 8},
    milestones: { missionRunCounts: null, firstFullClearAt: null, allPerksAt: 6, shopFilledAt: null },
  },
} as const;
