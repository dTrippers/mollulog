/** @jest-environment jsdom */
import { describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import type { MinigameConfig } from "~/domain/event-shop";
import { CARD_GAME_FIXTURE_PLANS, cardGameFixtureView } from "~/domain/event-shop/card-game-fixture";
import { cardGameLocale } from "~/locales/ko";
import { ShopMinigameSection } from "~/routes/events.$uid._components/shop/ShopMinigameSection";
import { createEventShopPlan } from "./event-shop-fixtures";

jest.mock("react-router", () => ({
  Link: ({ children, to, className }: { children: ReactNode; to: string; className?: string }) =>
    createElement("a", { href: to, className }, children),
}));

const view = cardGameFixtureView();
const t = cardGameLocale.shopCell;

function configOf(cardGame: MinigameConfig["cardGame"]): MinigameConfig {
  return {
    minigameType: "card_game",
    payment: view.config.entryCost,
    payments: [view.config.entryCost],
    rewardGroups: [],
    cardGame,
  };
}

const available = configOf({ status: "available", config: view.config });

describe("shop calculator card game cell", () => {
  it("links to the card game tab", () => {
    render(createElement(ShopMinigameSection, { plan: createEventShopPlan({ minigameConfig: available }) }));
    expect(screen.getByRole("link", { name: t.detailLink }).getAttribute("href")).toBe("/events/event-1/shop/card-game");
  });

  it("says no plan was made instead of showing zero amounts", () => {
    render(createElement(ShopMinigameSection, { plan: createEventShopPlan({ minigameConfig: available }) }));
    expect(screen.getByText(t.noPlan)).toBeTruthy();
    expect(screen.queryByText(t.entryRequired)).toBeNull();
  });

  it("summarises the settlements and sweeps with the needed armbands and the shop currency it pays", () => {
    render(
      createElement(ShopMinigameSection, {
        plan: createEventShopPlan({
          minigameConfig: available,
          cardGameCalculationPlan: CARD_GAME_FIXTURE_PLANS.A,
          cardGameShop: view.shop,
        }),
      }),
    );
    expect(screen.getByText(t.summary(3, 7))).toBeTruthy();
    expect(screen.queryByText(/정산 완료/)).toBeNull();
    expect(screen.getByText(t.entryRequired)).toBeTruthy();
    expect(screen.getByText("20,000")).toBeTruthy();
    expect(screen.getByText(t.shopSupply)).toBeTruthy();
    expect(screen.getByText("100")).toBeTruthy();
  });

  it("counts only the runs not marked settled and says how many were", () => {
    render(
      createElement(ShopMinigameSection, {
        plan: createEventShopPlan({
          minigameConfig: available,
          cardGameCalculationPlan: CARD_GAME_FIXTURE_PLANS["A-done"],
          cardGameShop: view.shop,
        }),
      }),
    );
    expect(screen.getByText(t.summary(3, 7))).toBeTruthy();
    expect(screen.getByText(t.doneNote(1, 0))).toBeTruthy();
    expect(t.doneNote(1, 0)).toBe("정산 완료 1회");
    expect(screen.getByText("18,000")).toBeTruthy();
    expect(screen.getByText("90")).toBeTruthy();
  });

  it("names the settled games and the finished sweeps apart", () => {
    const mixed = { ...CARD_GAME_FIXTURE_PLANS["A-done"], sweepsDone: 3 };
    render(
      createElement(ShopMinigameSection, {
        plan: createEventShopPlan({ minigameConfig: available, cardGameCalculationPlan: mixed, cardGameShop: view.shop }),
      }),
    );
    expect(screen.getByText("정산 완료 1회 · 소탕 완료 3회")).toBeTruthy();
    expect(t.doneNote(0, 2)).toBe("소탕 완료 2회");
  });

  it("shows a neutral notice when BAQL has no card game detail and a danger notice when a value is missing", () => {
    const first = render(
      createElement(ShopMinigameSection, { plan: createEventShopPlan({ minigameConfig: configOf({ status: "unavailable" }) }) }),
    );
    expect(screen.getByText(cardGameLocale.unavailable)).toBeTruthy();
    expect(screen.queryByText(t.noPlan)).toBeNull();
    first.unmount();

    render(createElement(ShopMinigameSection, { plan: createEventShopPlan({ minigameConfig: configOf({ status: "invalid" }) }) }));
    expect(screen.getByText(cardGameLocale.invalid)).toBeTruthy();
  });
});
