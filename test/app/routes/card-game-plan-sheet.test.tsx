/** @jest-environment jsdom */
import { describe, expect, it } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import { TextDecoder, TextEncoder } from "node:util";
import { createElement, useState } from "react";
import { type CardGamePlan, evaluateCardGamePlan } from "~/domain/event-shop/card-game";
import { cardGameFixtureView } from "~/domain/event-shop/card-game-fixture";
import { clampSweepsDone } from "~/domain/event-shop/card-game-plan";
import { cardGameLocale } from "~/locales/ko";

// react-router needs these in jsdom, so the sheet (which imports it) is loaded after them.
Object.defineProperty(globalThis, "TextEncoder", { configurable: true, value: TextEncoder });
Object.defineProperty(globalThis, "TextDecoder", { configurable: true, value: TextDecoder });
const { CardGamePlanSheet } = require("~/components/v2/features/card-game/CardGamePlanSheet") as typeof import("~/components/v2/features/card-game/CardGamePlanSheet");

const view = cardGameFixtureView();
let latestPlan: CardGamePlan;

function Host({ initial }: { initial: CardGamePlan }) {
  const [plan, setPlan] = useState(initial);
  latestPlan = plan;
  return createElement(CardGamePlanSheet, {
    open: true,
    onClose: () => undefined,
    floors: view.config.floors,
    plan,
    onPlanChange: setPlan,
    evaluation: evaluateCardGamePlan(view, plan),
    entryResource: (({ quantity: _quantity, ...resource }) => resource)(view.config.entryCost),
    shopCurrency: null,
  });
}

describe("CardGamePlanSheet sweep count", () => {
  const t = cardGameLocale.sheet;

  it("keeps the 10 sweeps done while the count is retyped from 19 through 1 to 17", () => {
    render(createElement(Host, { initial: { games: [{ progress: 21, done: false }], sweeps: 19, sweepsDone: 10 } }));
    const input = (label: string) => screen.getAllByLabelText(label).find((el) => el.tagName === "INPUT") as HTMLInputElement;
    const sweeps = input(t.sweepCount);
    const done = () => input(t.sweepsDone).value;
    expect(done()).toBe("10");

    fireEvent.change(sweeps, { target: { value: "1" } });
    expect(latestPlan.sweeps).toBe(1);
    expect(done()).toBe("1");

    fireEvent.change(sweeps, { target: { value: "17" } });
    expect(latestPlan).toMatchObject({ sweeps: 17, sweepsDone: 10 });
    expect(done()).toBe("10");
    expect(clampSweepsDone(latestPlan)).toBe(latestPlan);
  });
});
