import { isSweepableStage } from "~/domain/event-shop";
import type { EventShopPlanContext } from "~/lib/event-shop/plan-context";
import type { SiteLanguage } from "~/lib/site-language";
import { cardGameMessages } from "~/locales/event-shop-messages";
import { messages as eventLocationMessages } from "~/messages/event-minigames/event-location";
import { messages as jankenMessages } from "~/messages/event-minigames/janken";
import { messages as roadPuzzleMessages } from "~/messages/event-minigames/road-puzzle";
import { messages as treasureHuntMessages } from "~/messages/event-minigames/treasure-hunt";
import { messages } from "~/messages/event-shop/shop-model";

export type StageRunRow = {
  stage: EventShopPlanContext["stages"][number];
  runs: number;
  extraRuns: number;
};

// Normal stages in their in-game order. The shop calculator plans normal stages only.
export function normalStages(plan: EventShopPlanContext) {
  return plan.stages
    .filter(isSweepableStage)
    .sort((a, b) => Number.parseInt(a.index, 10) - Number.parseInt(b.index, 10));
}

// Stages the plan sweeps, with the calculated and the extra runs.
export function stageRunRows(plan: EventShopPlanContext): StageRunRow[] {
  return normalStages(plan)
    .filter((stage) => plan.state.enabledStages[stage.uid])
    .map((stage) => ({
      stage,
      runs: plan.stageCalculations.stageRuns[stage.uid] ?? 0,
      extraRuns: plan.state.extraStageRuns[stage.uid] ?? 0,
    }))
    .filter(({ runs, extraRuns }) => runs + extraRuns > 0);
}

// How much of each currency the plan lacks. A currency that is enough is absent.
export function resourceShortfalls(plan: EventShopPlanContext): Record<string, number> {
  const shortfalls: Record<string, number> = {};
  for (const resource of plan.collectableResources) {
    const remaining = plan.stageCalculations.itemBreakdown.remaining[resource.uid] ?? 0;
    if (remaining < 0) shortfalls[resource.uid] = Math.abs(Math.floor(remaining));
  }
  return shortfalls;
}

export function hasShopSelection(plan: EventShopPlanContext) {
  return plan.shopResources.some(
    ({ uid }) => (plan.state.itemQuantities[uid] ?? 0) > 0 || (plan.state.itemPurchaseDays[uid] ?? 0) > 0,
  );
}

export type ResultSlotState =
  | { kind: "ready" }
  | { kind: "empty" }
  | { kind: "waiting"; text: string }
  // The input itself rules the calculation out, so nothing will arrive until the player changes it.
  | { kind: "blocked"; text: string }
  | { kind: "failed"; text: string; retryLabel: string; retry: () => void };

// What the AP slot shows. Waiting and failure replace the AP number; recalculation keeps the previous values dimmed.
export function resultSlotState(plan: EventShopPlanContext, language: SiteLanguage): ResultSlotState {
  const text = messages[language];
  const roadPuzzle = roadPuzzleMessages[language];
  const treasureHunt = treasureHuntMessages[language];
  if (plan.calculationFailed) {
    return { kind: "failed", text: text.failed, retryLabel: text.recalculate, retry: plan.retryCalculation };
  }
  if (plan.roadPuzzlePlannerStatus === "missing") {
    return {
      kind: "failed",
      text: roadPuzzle.noData,
      retryLabel: roadPuzzle.retry,
      retry: plan.roadPuzzleCalculation.retry,
    };
  }
  if (plan.roadPuzzlePlannerStatus === "failed") {
    return {
      kind: "failed",
      text: roadPuzzle.plannerFailed,
      retryLabel: roadPuzzle.retry,
      retry: plan.roadPuzzleCalculation.retry,
    };
  }
  if (plan.resultTreasureHuntStatus === "failed") {
    return {
      kind: "failed",
      text: treasureHunt.failedResult,
      retryLabel: treasureHunt.retry,
      retry: plan.treasureHuntCalculation.retry,
    };
  }
  if (plan.resultTreasureHuntStatus === "round-limit") return { kind: "blocked", text: treasureHunt.roundLimitResult };
  if (plan.roadPuzzlePlannerStatus === "pending") return { kind: "waiting", text: text.waitingRoadPuzzle };
  if (plan.holdTreasureHuntCalculations || plan.resultTreasureHuntStatus === "pending") {
    return { kind: "waiting", text: text.waitingTreasureHunt };
  }
  if (!hasShopSelection(plan) && plan.stageCalculations.totalApWithExtras <= 0 && !plan.isCalculating) {
    return { kind: "empty" };
  }
  // Before the first calculation lands, the empty result would read as 0 AP and every currency as enough.
  if (!plan.hasCalculationResult) return { kind: "waiting", text: text.calculating };
  return { kind: "ready" };
}

export function minigameTitle(type: string, language: SiteLanguage) {
  const text = messages[language];
  return (
    (
      {
        ...text.titles,
        card_game: cardGameMessages[language].menuTitle,
        event_location: eventLocationMessages[language].menuTitle,
        road_puzzle: roadPuzzleMessages[language].title,
        janken: jankenMessages[language].gameTitle,
      } as Record<string, string>
    )[type] ?? text.minigame
  );
}
