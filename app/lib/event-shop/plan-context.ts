import type Decimal from "decimal.js";
import type { CardFlipStrategyResult } from "~/domain/card-flip-strategy";
import type {
  CollectableResource,
  EventRewardBonus,
  MinigameConfig,
  MinigamePayment,
  RewardItem,
  ShopResource,
  Stage,
} from "~/domain/event-shop";
import type { CalculationResult } from "~/domain/event-shop/calculations";
import type { CardGamePlan, CardGameShop } from "~/domain/event-shop/card-game";
import type { EventLocationPlan } from "~/domain/event-shop/event-location";
import type { JankenDefaultProgress, JankenEvaluation } from "~/domain/event-shop/janken";
import type { JankenPlannerEntry } from "~/domain/planner-state";
import type { ClueSearchExchange } from "~/domain/event-shop/clue-search";
import type {
  TreasureHuntCalculationStatus,
  TreasureHuntEstimate,
  TreasureHuntHistogramState,
  TreasureHuntRoundRow,
} from "~/domain/event-shop/treasure-hunt";
import type { SavedShopStateSource } from "~/domain/event-shop-state-key";
import type { BonusSummary } from "~/lib/event-shop/hooks/useBonusCalculation";
import type { RoadPuzzleStatsCalculation } from "~/lib/event-shop/hooks/useRoadPuzzleStats";
import type { ShopActions, ShopState } from "~/lib/event-shop/hooks/useShopState";

export type TreasureHuntSectionState = {
  status: TreasureHuntCalculationStatus;
  progress: number | null;
  rows: TreasureHuntRoundRow[];
  statsBySignature: Readonly<Record<string, TreasureHuntHistogramState>>;
  estimate: TreasureHuntEstimate | null;
  retry: () => void;
};

export type JankenPlannerPersistenceState = {
  hasSavedEntry: boolean;
  isSaving: boolean;
  saveError: string | null;
  isConflict: boolean;
  conflictError: string | null;
  reloadLatest: () => void;
  overwrite: () => void;
  retrySave: () => void;
};

export type CardGamePlanPersistenceState = {
  isSaving: boolean;
  saveError: string | null;
  retrySave: () => void;
};

export type EventLocationPlanPersistenceState = {
  isSaving: boolean;
  saveError: string | null;
  retrySave: () => void;
};

// The AP the event location plan adds to the shop plan, or why it is not known. `manual`: the shop calculator holds an event
// point quantity the user typed, which replaces what any plan adds.
export type EventLocationApState =
  | { status: "ready"; ap: number }
  | { status: "pending" }
  | { status: "failed" }
  | { status: "unobtainable" }
  | { status: "manual" };

export type EventShopPlanContext = {
  stages: Stage[];
  shopResources: ShopResource[];
  ownedQuantities: Record<string, number> | null;
  eventRewardBonus: EventRewardBonus[];
  appliedBonusRatio: Record<string, Decimal>;
  bonusSummary?: BonusSummary[];
  recruitedStudentUids: string[];
  eventUid: string;
  shopStateUid: string;
  savedShopStateSource: SavedShopStateSource;
  availablePurchaseDays: number;
  signedIn: boolean;
  jankenEntry: JankenPlannerEntry;
  setJankenEntry: (entry: JankenPlannerEntry) => void;
  savedJankenEntry: JankenPlannerEntry | null;
  jankenDefaultProgress: JankenDefaultProgress;
  jankenPlan: JankenEvaluation;
  jankenShopCurrency: { uid: string | null; required: number; total: number; owned: number };
  jankenPersistence: JankenPlannerPersistenceState;
  // The card game plan being edited, stored apart from the shop plan.
  cardGamePlan: CardGamePlan;
  setCardGamePlan: (plan: CardGamePlan) => void;
  // The plan the shop calculator counts; null until the card game has a plan.
  cardGameCalculationPlan: CardGamePlan | null;
  // The shop currency the card game pays and the shop calculator's numbers for it; null when the card game pays none.
  cardGameShop: CardGameShop | null;
  cardGamePersistence: CardGamePlanPersistenceState;
  // The event location plan being edited, stored apart from the shop plan.
  eventLocationPlan: EventLocationPlan;
  setEventLocationPlan: (plan: EventLocationPlan) => void;
  // The plan the shop calculator counts; null until the event location has a plan.
  eventLocationCalculationPlan: EventLocationPlan | null;
  // The AP the plan adds to the shop plan; null when the event has no usable event location.
  eventLocationAp: EventLocationApState | null;
  eventLocationPersistence: EventLocationPlanPersistenceState;
  state: ShopState;
  actions: ShopActions;
  minigameConfig: MinigameConfig | null;
  jankenStudentGrowthUid?: string | null;
  minigameConfigForCalculations: MinigameConfig | null;
  collectableResources: CollectableResource[];
  clueSearchExchange: ClueSearchExchange | null;
  treasureHuntCalculation: TreasureHuntSectionState;
  holdTreasureHuntCalculations: boolean;
  roadPuzzleCalculation: RoadPuzzleStatsCalculation;
  holdRoadPuzzleCalculations: boolean;
  roadPuzzlePlannerStatus?: "pending" | "failed" | "missing";
  resultTreasureHuntStatus:
    | Extract<TreasureHuntCalculationStatus, "pending" | "provisional" | "failed" | "round-limit">
    | undefined;
  provisionalMinigameResourceUid?: string;
  minigamePaymentCosts: MinigamePayment[] | undefined;
  minigameRewards: RewardItem[] | undefined;
  cardFlipComparison: CardFlipStrategyResult[] | null;
  stageCalculations: CalculationResult;
  isCalculating: boolean;
  // The AP calculation threw. The result panel shows the failure with a retry instead of waiting forever.
  calculationFailed: boolean;
  // False before the first calculation lands, when the stage calculation still holds its empty result. A later
  // recalculation keeps the previous result, which stays readable (dimmed) while it runs.
  hasCalculationResult: boolean;
  retryCalculation: () => void;
  isSaving?: boolean;
  saveError?: string | null;
  retrySave?: () => void;
};
