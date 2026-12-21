/** @jest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, render } from "@testing-library/react";
import { createElement } from "react";
import type { CardGamePlan } from "~/domain/event-shop/card-game";
import { clampSweepsDone, defaultCardGamePlan, setSweeps, setSweepsDone } from "~/domain/event-shop/card-game-plan";
import type { GuestPlannerEnvelope } from "~/domain/guest-planner";
import type { GuestPlannerSnapshot } from "~/lib/guest-planner.client";

let mockFetcher: { state: string; data?: unknown; submit: jest.Mock };
let mockGuestEnvelope: GuestPlannerEnvelope;
const mockFlushGuestPlan = jest.fn<(shopStateUid: string, plan: CardGamePlan) => GuestPlannerSnapshot>();
const mockUpdateGuestPlanner = jest.fn<
  (update: (current: GuestPlannerEnvelope) => GuestPlannerEnvelope) => Promise<GuestPlannerSnapshot>
>();

jest.mock("react-router", () => ({ useFetcher: () => mockFetcher }));
jest.mock("~/lib/guest-planner.client", () => ({
  updateGuestPlanner: (update: (current: GuestPlannerEnvelope) => GuestPlannerEnvelope) => mockUpdateGuestPlanner(update),
  flushGuestPlannerCardGamePlan: (shopStateUid: string, plan: CardGamePlan) => mockFlushGuestPlan(shopStateUid, plan),
}));

import { useCardGamePlanPersistence } from "~/routes/events.$uid._components/useCardGamePlanPersistence";

const edited: CardGamePlan = { games: [{ progress: 21, done: false }], sweeps: 4, sweepsDone: 0 };

type HostProps = { signedIn: boolean; savedPlan: CardGamePlan | null; shopStateUid?: string };
let mockFetch: jest.Mock;
let latest!: ReturnType<typeof useCardGamePlanPersistence>;

function Host({ signedIn, savedPlan, shopStateUid = "shop-1" }: HostProps) {
  latest = useCardGamePlanPersistence({ shopStateUid, signedIn, savedPlan });
  return createElement("div");
}

const readySnapshot = (envelope: GuestPlannerEnvelope) => ({ status: "ready", envelope, legacySources: {} }) as GuestPlannerSnapshot;

async function flushSaveDelay() {
  await act(async () => {
    jest.advanceTimersByTime(800);
    await Promise.resolve();
  });
}

beforeEach(() => {
  mockFetcher = { state: "idle", data: undefined, submit: jest.fn() };
  mockGuestEnvelope = { document: { cardGameProgress: {} } } as GuestPlannerEnvelope;
  mockUpdateGuestPlanner.mockReset();
  mockFlushGuestPlan.mockReset();
  mockFlushGuestPlan.mockImplementation((shopStateUid, plan) => {
    mockGuestEnvelope = {
      document: { ...mockGuestEnvelope.document, cardGameProgress: { [shopStateUid]: plan } },
    } as GuestPlannerEnvelope;
    return readySnapshot(mockGuestEnvelope);
  });
  mockFetch = jest.fn(async () => ({ ok: true }) as Response);
  global.fetch = mockFetch as unknown as typeof fetch;
  mockUpdateGuestPlanner.mockImplementation(async (update) => {
    mockGuestEnvelope = update(mockGuestEnvelope);
    return readySnapshot(mockGuestEnvelope);
  });
});

afterEach(() => {
  jest.useRealTimers();
});

describe("card game plan persistence", () => {
  it("starts from the default plan that the shop calculator does not count, and saves nothing for it", async () => {
    jest.useFakeTimers();
    render(createElement(Host, { signedIn: false, savedPlan: null }));
    expect(latest.plan).toEqual(defaultCardGamePlan());
    expect(latest.calculationPlan).toBeNull();
    await flushSaveDelay();
    expect(mockUpdateGuestPlanner).not.toHaveBeenCalled();
    expect(mockFetcher.submit).not.toHaveBeenCalled();
  });

  it("starts from the saved plan and counts it", () => {
    render(createElement(Host, { signedIn: true, savedPlan: edited }));
    expect(latest.plan).toEqual(edited);
    expect(latest.calculationPlan).toEqual(edited);
  });

  it("saves an edit to the browser when signed out", async () => {
    jest.useFakeTimers();
    render(createElement(Host, { signedIn: false, savedPlan: null }));
    act(() => latest.setPlan(edited));
    expect(latest.calculationPlan).toEqual(edited);
    await flushSaveDelay();
    expect(mockUpdateGuestPlanner).toHaveBeenCalledTimes(1);
    expect(mockGuestEnvelope.document.cardGameProgress).toEqual({ "shop-1": edited });
    expect(mockFetcher.submit).not.toHaveBeenCalled();
  });

  it("saves an edit to the account when signed in", async () => {
    jest.useFakeTimers();
    render(createElement(Host, { signedIn: true, savedPlan: null }));
    act(() => latest.setPlan(edited));
    await flushSaveDelay();
    expect(mockFetcher.submit).toHaveBeenCalledTimes(1);
    expect(mockFetcher.submit.mock.calls[0]?.[0]).toEqual({ shopStateUid: "shop-1", plan: edited });
    expect(mockFetcher.submit.mock.calls[0]?.[1]).toMatchObject({ method: "post", action: "/api/planner/card-game" });
    expect(mockUpdateGuestPlanner).not.toHaveBeenCalled();
  });

  it("reports a failed browser save and waits for the retry instead of looping", async () => {
    jest.useFakeTimers();
    mockUpdateGuestPlanner.mockResolvedValue({ status: "unavailable" } as never);
    render(createElement(Host, { signedIn: false, savedPlan: null }));
    act(() => latest.setPlan(edited));
    await flushSaveDelay();
    expect(latest.persistence.saveError).not.toBeNull();
    await flushSaveDelay();
    expect(mockUpdateGuestPlanner).toHaveBeenCalledTimes(1);

    mockUpdateGuestPlanner.mockImplementation(async (update) => {
      mockGuestEnvelope = update(mockGuestEnvelope);
      return readySnapshot(mockGuestEnvelope);
    });
    act(() => latest.persistence.retrySave());
    await flushSaveDelay();
    expect(mockUpdateGuestPlanner).toHaveBeenCalledTimes(2);
    expect(latest.persistence.saveError).toBeNull();
  });

  it("follows the loader's plan while untouched, and keeps an edit in progress", () => {
    const view = render(createElement(Host, { signedIn: true, savedPlan: null }));
    view.rerender(createElement(Host, { signedIn: true, savedPlan: edited }));
    expect(latest.plan).toEqual(edited);

    const other: CardGamePlan = { games: [{ progress: 3, done: false }], sweeps: 0, sweepsDone: 0 };
    act(() => latest.setPlan(other));
    view.rerender(createElement(Host, { signedIn: true, savedPlan: { ...edited, sweeps: 9 } }));
    expect(latest.plan).toEqual(other);
  });

  it("loads the plan of another shop when the shop changes", () => {
    const view = render(createElement(Host, { signedIn: true, savedPlan: edited }));
    act(() => latest.setPlan({ games: [{ progress: 1, done: false }], sweeps: 0, sweepsDone: 0 }));
    view.rerender(createElement(Host, { signedIn: true, savedPlan: null, shopStateUid: "shop-2" }));
    expect(latest.plan).toEqual(defaultCardGamePlan());
    expect(latest.calculationPlan).toBeNull();
  });

  describe("leaving the page within the save delay", () => {
    const flushedFor = (leave: (view: ReturnType<typeof render>) => void, signedIn: boolean) => {
      jest.useFakeTimers();
      const view = render(createElement(Host, { signedIn, savedPlan: null }));
      act(() => latest.setPlan(edited));
      act(() => {
        jest.advanceTimersByTime(150);
      });
      expect(mockUpdateGuestPlanner).not.toHaveBeenCalled();
      expect(mockFetcher.submit).not.toHaveBeenCalled();
      leave(view);
    };
    const unmount = (view: ReturnType<typeof render>) => view.unmount();
    const pagehide = () => act(() => void window.dispatchEvent(new Event("pagehide")));

    it("writes the browser plan at once when the page unmounts, signed out", () => {
      flushedFor(unmount, false);
      expect(mockFlushGuestPlan).toHaveBeenCalledTimes(1);
      expect(mockFlushGuestPlan).toHaveBeenCalledWith("shop-1", edited);
      expect(mockGuestEnvelope.document.cardGameProgress).toEqual({ "shop-1": edited });
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("writes the browser plan at once on pagehide, signed out, and not twice for the unmount after it", () => {
      flushedFor(() => pagehide(), false);
      expect(mockFlushGuestPlan).toHaveBeenCalledWith("shop-1", edited);
      expect(mockFlushGuestPlan).toHaveBeenCalledTimes(1);
    });

    it("sends the account plan in a request that outlives the page when the page unmounts, signed in", () => {
      flushedFor(unmount, true);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(url).toBe("/api/planner/card-game");
      expect(init).toMatchObject({ method: "POST", keepalive: true });
      expect(JSON.parse(init.body as string)).toEqual({ shopStateUid: "shop-1", plan: edited });
      expect(mockFlushGuestPlan).not.toHaveBeenCalled();
    });

    it("sends the account plan on pagehide, signed in, once", () => {
      flushedFor(() => pagehide(), true);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(JSON.parse((mockFetch.mock.calls[0] as [string, RequestInit])[1].body as string)).toEqual({
        shopStateUid: "shop-1",
        plan: edited,
      });
    });

    it("sends nothing for a plan that is saved or untouched", () => {
      const view = render(createElement(Host, { signedIn: true, savedPlan: edited }));
      pagehide();
      view.unmount();
      const guest = render(createElement(Host, { signedIn: false, savedPlan: null }));
      guest.unmount();
      expect(mockFetch).not.toHaveBeenCalled();
      expect(mockFlushGuestPlan).not.toHaveBeenCalled();
    });
  });

  describe("the sweeps done", () => {
    const withDone = (): CardGamePlan => ({ games: [{ progress: 21, done: false }], sweeps: 19, sweepsDone: 10 });

    it("keeps the done sweeps in the plan while the sweep count is retyped, and saves them within the sweeps", async () => {
      jest.useFakeTimers();
      render(createElement(Host, { signedIn: false, savedPlan: withDone() }));
      act(() => latest.setPlan(setSweeps(latest.plan, 1)));
      expect(latest.plan.sweepsDone).toBe(10);
      act(() => latest.setPlan(setSweeps(latest.plan, 17)));
      expect(latest.plan).toMatchObject({ sweeps: 17, sweepsDone: 10 });
      expect(latest.calculationPlan).toMatchObject({ sweeps: 17, sweepsDone: 10 });
      await flushSaveDelay();
      expect(mockGuestEnvelope.document.cardGameProgress?.["shop-1"]).toMatchObject({ sweeps: 17, sweepsDone: 10 });

      act(() => latest.setPlan(setSweeps(latest.plan, 2)));
      await flushSaveDelay();
      expect(mockGuestEnvelope.document.cardGameProgress?.["shop-1"]).toEqual(clampSweepsDone(latest.plan));
      expect(mockGuestEnvelope.document.cardGameProgress?.["shop-1"]).toMatchObject({ sweeps: 2, sweepsDone: 2 });
    });

    it("sends the account plan with the done sweeps within the sweeps", async () => {
      jest.useFakeTimers();
      render(createElement(Host, { signedIn: true, savedPlan: withDone() }));
      act(() => latest.setPlan(setSweepsDone(setSweeps(latest.plan, 5), 2)));
      act(() => latest.setPlan(setSweeps(latest.plan, 1)));
      await flushSaveDelay();
      expect(mockFetcher.submit.mock.calls[0]?.[0]).toMatchObject({ plan: { sweeps: 1, sweepsDone: 1 } });
    });
  });
});
