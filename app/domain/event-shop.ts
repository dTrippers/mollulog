import type { ResourceTypeEnum } from "~/graphql/graphql";
import type { CardGameData } from "./event-shop/card-game";
import type { EventLocationData } from "./event-shop/event-location";
import type { FurnitureInteractionStudent } from "./furniture-catalog";

export const FIRST_CLEAR_REWARD_REQUIREMENT = "FirstClear";

// Event stage difficulties: 0 is a story stage that pays once, 1 a normal quest, 2 a challenge that pays no currency.
// Only normal quests can be swept, so the shop plans its repeated runs on them alone.
export function isSweepableStage(stage: Pick<Stage, "difficulty">): boolean {
  return stage.difficulty === 1;
}

export const MINIGAME_PAYMENT_QUANTITY_MODES = ["expected", "min", "max"] as const;

export type MinigamePaymentQuantityMode = (typeof MINIGAME_PAYMENT_QUANTITY_MODES)[number];

export const BONUS_STUDENT_SELECTION_MODES = ["shared", "perItem"] as const;

export type BonusStudentSelectionMode = (typeof BONUS_STUDENT_SELECTION_MODES)[number];

export type RewardItem = {
  resourceType: ResourceTypeEnum;
  resourceUid: string;
  resourceName?: string;
  imageUrl?: string | null;
  quantity: number;
  rarity?: number;
};

export const CARD_FLIP_STRATEGIES = ["one-open", "sr-reset", "all-open"] as const;

export type CardFlipStrategy = (typeof CARD_FLIP_STRATEGIES)[number];

export const DEFAULT_CARD_FLIP_STRATEGY: CardFlipStrategy = "all-open";

export type CardFlipCard = {
  uid: string;
  name: string | null;
  rarity: number | null;
  imageUrl: string | null;
  slots: { slot: number; weight: number }[];
  rewards: RewardItem[];
};

export type CardFlipData =
  | {
      status: "available";
      slotCount: number;
      flipCosts: { flip: number; payments: MinigamePayment[] }[];
      drawRules: { initialGroup: number; maxDrawCount: number; advanceOnRarities: number[] };
      cards: CardFlipCard[];
    }
  | { status: "unavailable" }
  | { status: "invalid" };

export type DivisorRoundCondition = {
  divisor: number;
  remainders: number[];
};

export type GteRoundCondition = {
  gte: number;
};

export type RewardGroup = {
  rounds: number[] | "subsequent" | DivisorRoundCondition | GteRoundCondition;
  payments: MinigamePaymentRange[];
  rewards: RewardItem[];
};

export type DiceNodeReward = {
  resourceType: ResourceTypeEnum;
  resourceUid: string;
  resourceName?: string;
  imageUrl?: string | null;
  quantity: number;
};

export type DiceMinigameConfig = {
  tiles: number;
  diceMin: number;
  diceMax: number;
  bonusRollUntilLap: number;
  nodeRewards?: DiceNodeReward[];
};

export type TreasureHuntTreasure = {
  uid: string;
  width: number;
  height: number;
  count: number;
  rewards: RewardItem[];
};

export type TreasureHuntRoundConfig = {
  round: number;
  boardWidth: number;
  boardHeight: number;
  cellCost: MinigamePayment;
  openCellRewards: RewardItem[];
  treasures: TreasureHuntTreasure[];
};

export type TreasureHuntConfig = {
  loopRound: number;
  rounds: TreasureHuntRoundConfig[];
};

// One slot group of a box: `count` draws in the box pay `rewards` each. `isPrize` is the source flag, uninterpreted.
export type BoxGachaItem = {
  groupId: number;
  displayOrder: number;
  count: number;
  isPrize: boolean;
  rewards: RewardItem[];
};

export type BoxGachaRound = {
  round: number;
  drawCost: MinigamePayment;
  drawCount: number;
  items: BoxGachaItem[];
};

export type BoxGachaData =
  | { status: "available"; loopRound: number | null; rounds: BoxGachaRound[] }
  | { status: "unavailable" }
  | { status: "invalid" };

export type MinigameConfig = {
  // A new type also needs, where it applies: its tag (`minigameTypeLabels` in `~/locales/ko`, read by home and 미래시),
  // its event tab (`buildEventScreens`), its home entry point (`getHomeEntryPoints`), its shop section
  // (`ShopMinigameSection`), and its BAQL fields (`transformMinigameConfigs` and its query in `~/models/event-content`).
  minigameType:
    | "roguelike"
    | "prize_exchange"
    | "dice"
    | "defense"
    | "card_flip"
    | "fortune_gacha"
    | "box_gacha"
    | "clue_search"
    | "treasure_hunt"
    | "road_puzzle"
    | "janken"
    | "card_game"
    | "event_location";
  payment: {
    resourceType: ResourceTypeEnum;
    resourceUid: string;
    resourceName?: string;
    imageUrl?: string | null;
    quantity: number;
  };
  payments: MinigamePayment[];
  rewardGroups: RewardGroup[];
  dice?: DiceMinigameConfig;
  treasureHunt?: TreasureHuntConfig | null;
  cardFlip?: CardFlipData;
  roadPuzzle?: RoadPuzzleConfig | null;
  janken?: JankenConfig;
  boxGacha?: BoxGachaData;
  cardGame?: CardGameData;
  eventLocation?: EventLocationData;
};

export type RoadPuzzleCoordinate = { x: number; y: number; z: number };

export type RoadPuzzleDeck = {
  straight: number;
  longCurve: number;
  shortCurve: number;
};

export type RoadPuzzleTile = RoadPuzzleCoordinate & {
  type: number;
  rotation: number;
};

export type RoadPuzzleFixedRail = RoadPuzzleCoordinate & {
  entranceIndex: number;
  exitIndex: number;
  rotation: number;
};

export type RoadPuzzleMap = {
  uid: string;
  name: string;
  deck: RoadPuzzleDeck;
  tiles: RoadPuzzleTile[];
  fixedRails: RoadPuzzleFixedRail[];
};

export type RoadPuzzleRound = {
  round: number;
  isLoop: boolean;
  mapUids: string[];
  rewards: RewardItem[];
  additionalRewards: RewardItem[];
};

export type RoadPuzzleConfig = {
  instantClearRound: number;
  railSetReward: RewardItem[];
  rounds: RoadPuzzleRound[];
  maps: RoadPuzzleMap[];
};

export type JankenStage = {
  uid: string;
  stageType: "story" | "normal" | "challenge";
  stageNumber: number;
  previousStageUid: string | null;
  entryCost: MinigamePayment;
  rewards: (RewardItem & { probability: number; tag: "default" | "first_clear" | "three_star" })[];
};

export type JankenConfig =
  | {
      status: "available";
      challengeMultipleUnlockScore: number;
      multipleMax: number;
      stages: JankenStage[];
      scoreRewards: { tier: number; score: number; rewards: RewardItem[] }[];
      equipmentUpgrade: {
        maxTier: number;
        costResource: RewardItem | null;
        tierCosts: { tier: number; quantity: number }[];
      };
      equipments: {
        uid: string;
        unlockStageUid: string | null;
        tiers: { tier: number; attackPower: number; hitPoint: number }[];
      }[];
    }
  | { status: "unavailable" }
  | { status: "invalid" };

export type MinigamePayment = {
  resourceType: ResourceTypeEnum;
  resourceUid: string;
  resourceName?: string;
  imageUrl?: string | null;
  quantity: number;
};

export type MinigamePaymentRange = {
  resourceType: ResourceTypeEnum;
  resourceUid: string;
  resourceName?: string;
  imageUrl?: string | null;
  quantityMin: number;
  quantityExpected: number;
  quantityMax: number;
  quantityVariable: boolean;
};

export type Stage = {
  uid: string;
  entryAp: number;
  index: string;
  difficulty: number;
  rewards: {
    amount: number;
    rewardRequirement: string | null;
    chance: string | null;
    item: {
      uid: string;
      name: string;
      category: string;
      rarity: number;
      resourceType?: ResourceTypeEnum;
      imageUrl?: string | null;
    } | null;
  }[];
};

export type ShopResource = {
  uid: string;
  resource: {
    type: ResourceTypeEnum;
    uid: string;
    name: string;
    rarity: number;
    imageUrl?: string | null;
    interactionStudents?: FurnitureInteractionStudent<string>[];
  };
  resourceAmount: number;
  paymentResource: {
    type: ResourceTypeEnum;
    uid: string;
    name: string;
    imageUrl?: string | null;
  };
  purchaseTiers: {
    tierIndex: number;
    startQuantity: number;
    quantity: number | null;
    unitPrice: number;
    paymentResource: {
      type: ResourceTypeEnum;
      uid: string;
      name: string;
      imageUrl?: string | null;
    };
  }[];
  shopAmount: number | null;
};

export type EventRewardBonus = {
  uid: string;
  name: string;
  rewardBonuses: {
    student: {
      uid: string;
      name: string;
      role: string;
    };
    ratio: string;
  }[];
};

export type CollectableResource = {
  type: ResourceTypeEnum;
  uid: string;
  name: string;
  imageUrl?: string | null;
  forPayment: boolean;
};
