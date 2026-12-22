/** @jest-environment jsdom */
import { describe, expect, it, jest } from "@jest/globals";
import { act, render } from "@testing-library/react";
import { createElement, useEffect, useState } from "react";
import type { CardGamePlan } from "~/domain/event-shop/card-game";
import { setSweeps, sweepsDoneOf } from "~/domain/event-shop/card-game-plan";
import { GUEST_PLANNER_STORAGE_KEY } from "~/domain/guest-planner";
import { type GuestPlannerSnapshot, readGuestPlanner, subscribeGuestPlanner } from "~/lib/guest-planner.client";

// The hook runs here against the real browser store of the signed-out Sensei, and reads the saved plan back through the
// store's subscription as the event shop controller does, so a write that echoes back is the real echo.
jest.mock("react-router", () => ({ useFetcher: () => ({ state: "idle", data: undefined, submit: jest.fn() }) }));

import { useCardGamePlanPersistence } from "~/routes/events.$uid._components/useCardGamePlanPersistence";

let latest!: ReturnType<typeof useCardGamePlanPersistence>;

function Host({ shopStateUid }: { shopStateUid: string }) {
  const [snapshot, setSnapshot] = useState<GuestPlannerSnapshot | null>(null);
  useEffect(() => {
    const refresh = () => setSnapshot(readGuestPlanner());
    refresh();
    return subscribeGuestPlanner(refresh);
  }, []);
  const savedPlan =
    snapshot && "envelope" in snapshot ? (snapshot.envelope.document.cardGameProgress?.[shopStateUid] ?? null) : null;
  latest = useCardGamePlanPersistence({ shopStateUid, signedIn: false, savedPlan });
  return createElement("div");
}

const storedPlan = (shopStateUid: string): CardGamePlan | undefined => {
  const envelope = JSON.parse(window.localStorage.getItem(GUEST_PLANNER_STORAGE_KEY) ?? "null");
  return envelope?.document?.cardGameProgress?.[shopStateUid];
};

const wait = (ms: number) => act(async () => void (await new Promise((resolve) => setTimeout(resolve, ms))));

describe("card game plan persistence against the real browser store", () => {
  it("keeps 10 sweeps done when the sweep count is retyped 19 → 1, paused for 850 ms, then 17", async () => {
    const uid = "pause-shop";
    render(createElement(Host, { shopStateUid: uid }));
    await wait(50);
    act(() => latest.setPlan({ games: [{ progress: 21, done: false }], sweeps: 19, sweepsDone: 10 }));
    expect(storedPlan(uid)).toMatchObject({ sweeps: 19, sweepsDone: 10 });

    act(() => latest.setPlan(setSweeps(latest.plan, 1)));
    // The pause, long enough for any autosave and for the store's echo to reach the page.
    await wait(850);
    expect(storedPlan(uid)).toMatchObject({ sweeps: 1, sweepsDone: 10 });
    expect(latest.plan).toMatchObject({ sweeps: 1, sweepsDone: 10 });

    act(() => latest.setPlan(setSweeps(latest.plan, 17)));
    await wait(100);
    expect(latest.plan).toMatchObject({ sweeps: 17, sweepsDone: 10 });
    expect(sweepsDoneOf(latest.plan)).toBe(10);
    expect(storedPlan(uid)).toMatchObject({ sweeps: 17, sweepsDone: 10 });
  });

  it("stores the last edit when two edits follow each other and the page leaves at once", async () => {
    const uid = "leave-shop";
    const view = render(createElement(Host, { shopStateUid: uid }));
    await wait(50);
    act(() => latest.setPlan({ games: [{ progress: 21, done: false }], sweeps: 8, sweepsDone: 0 }));
    act(() => latest.setPlan({ games: [{ progress: 21, done: false }], sweeps: 9, sweepsDone: 0 }));
    act(() => void window.dispatchEvent(new Event("pagehide")));
    view.unmount();
    // Nothing is left waiting that could write the 8 afterwards.
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(storedPlan(uid)).toMatchObject({ sweeps: 9 });
  });
});
