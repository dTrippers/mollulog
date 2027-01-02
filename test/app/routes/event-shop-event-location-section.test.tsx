/** @jest-environment jsdom */
import "../components/v2/layout/layout-test-polyfills";
import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { MinigameConfig } from "~/domain/event-shop";
import { deriveEventLocationModel, eventLocationRewardGroups } from "~/domain/event-shop/event-location";
import { calculateMinigamePaymentCosts } from "~/domain/event-shop/utils";
import { boxGachaLocale } from "~/locales/ko";
import { messages } from "~/messages/event-minigames/event-location";
import { transformEventLocation } from "~/models/event-location-content";
import { ShopMinigameSection } from "~/routes/events.$uid._components/shop/ShopMinigameSection";
import {
  eventLocationBaqlSource,
  eventLocationMissionsSource,
  eventLocationStageTotalRewardsSource,
} from "../domain/fixtures/event-location-862";
import { createEventShopPlan } from "./event-shop-fixtures";

const t = messages.ko;

function configOf(missions: unknown = eventLocationMissionsSource): MinigameConfig {
  const eventLocation = transformEventLocation(
    eventLocationBaqlSource as never,
    missions as never,
    eventLocationStageTotalRewardsSource as never,
  );
  if (eventLocation.status !== "available") throw new Error("the fixture must be available");
  const model = deriveEventLocationModel(eventLocation.config);
  if (!model) throw new Error("the fixture must have a model");
  return {
    minigameType: "event_location",
    payment: eventLocation.config.runCost,
    payments: [],
    rewardGroups: eventLocationRewardGroups(model),
    eventLocation,
  };
}

function renderCard(runs: number, config = configOf(), setMinigamePlayCount = jest.fn()) {
  const base = createEventShopPlan();
  const plan = createEventShopPlan({
    minigameConfig: config,
    minigamePaymentCosts: calculateMinigamePaymentCosts(config, runs),
    state: { ...base.state, minigamePlayCount: runs },
    actions: { ...base.actions, setMinigamePlayCount },
  });
  return render(
    <MemoryRouter>
      <ShopMinigameSection plan={plan} />
    </MemoryRouter>,
  );
}

describe("the event location in the shop calculator", () => {
  it("shows what 28 runs cost and give", () => {
    const { container } = renderCard(28);
    expect(screen.getByText(t.menuTitle)).toBeTruthy();
    expect(container.textContent).toContain("14,000");
    expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual([
      boxGachaLocale.costLabel,
      boxGachaLocale.rewardLabel,
    ]);
    for (const caption of [t.expectedRewards, t.missionRewards, t.totalRewards]) {
      expect(screen.getByText(caption)).toBeTruthy();
    }
    expect(screen.getAllByText(t.or)).toHaveLength(1);
  });

  it("has the run count as its only input, which is the shop plan's play count, and no link to a page of its own", () => {
    const setMinigamePlayCount = jest.fn();
    renderCard(28, configOf(), setMinigamePlayCount);
    const inputs = screen.getAllByRole("spinbutton");
    expect(inputs).toHaveLength(1);
    expect(inputs[0].getAttribute("max")).toBeNull();
    fireEvent.change(inputs[0], { target: { value: "10000000" } });
    fireEvent.blur(inputs[0]);
    expect(setMinigamePlayCount).toHaveBeenCalledWith(10000000);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("shows the input alone while there is no run", () => {
    renderCard(0);
    expect(screen.getAllByRole("spinbutton")).toHaveLength(1);
    expect(screen.queryByText(t.expectedRewards)).toBeNull();
    expect(screen.queryByText(t.totalRewards)).toBeNull();
  });

  it("says that the mission information is missing", () => {
    renderCard(28, configOf([]));
    expect(screen.getByText(t.missionsMissing)).toBeTruthy();
    expect(screen.queryByText(t.missionRewards)).toBeNull();
  });

  it("shows a notice instead of the input without usable data", () => {
    renderCard(0, { ...configOf(), eventLocation: { status: "unavailable" } });
    expect(screen.getByText(t.unavailable)).toBeTruthy();
    renderCard(0, { ...configOf(), eventLocation: { status: "invalid" } });
    expect(screen.getByText(t.invalid)).toBeTruthy();
    expect(screen.queryAllByRole("spinbutton")).toHaveLength(0);
  });
});
