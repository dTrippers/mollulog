/** @jest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, render } from "@testing-library/react";
import { createElement } from "react";
import type { CardGamePlan } from "~/domain/event-shop/card-game";
import { defaultCardGamePlan, setSweeps, setSweepsDone, sweepsDoneOf } from "~/domain/event-shop/card-game-plan";
import type { GuestPlannerEnvelope } from "~/domain/guest-planner";
import type { GuestPlannerSnapshot } from "~/lib/guest-planner.client";

let mockFetcher: { state: string; data?: unknown; submit: jest.Mock };
let mockGuestEnvelope: GuestPlannerEnvelope;
const mockWriteGuestPlan = jest.fn<(shopStateUid: string, plan: CardGamePlan) => GuestPlannerSnapshot>();
let mockFetch: jest.Mock;

jest.mock("react-router", () => ({ useFetcher: () => mockFetcher }));
jest.mock("~/lib/guest-planner.client", () => ({
  writeGuestPlannerCardGamePlan: (shopStateUid: string, plan: CardGamePlan) => mockWriteGuestPlan(shopStateUid, plan),
}));

import { useCardGamePlanPersistence } from "~/routes/events.$uid._components/useCardGamePlanPersistence";

const edited: CardGamePlan = { games: [{ progress: 21, done: false }], sweeps: 4, sweepsDone: 0 };
// The plan as the hook stamps it: the content the Sensei made, and the time of the edit.
const stamped = (plan: CardGamePlan) => ({ ...plan, editedAt: expect.any(Number) });

type HostProps = { signedIn: boolean; savedPlan: CardGamePlan | null; shopStateUid?: string };
let latest!: ReturnType<typeof useCardGamePlanPersistence>;

function Host({ signedIn, savedPlan, shopStateUid = "shop-1" }: HostProps) {
  latest = useCardGamePlanPersistence({ shopStateUid, signedIn, savedPlan });
  return createElement("div");
}

const readySnapshot = (envelope: GuestPlannerEnvelope) =>
  ({ status: "ready", envelope, legacySources: {} }) as GuestPlannerSnapshot;

async function flushSaveDelay() {
  await act(async () => {
    jest.advanceTimersByTime(800);
    await Promise.resolve();
  });
}

const sentPlan = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string).plan as CardGamePlan;
const pagehide = () => act(() => void window.dispatchEvent(new Event("pagehide")));

beforeEach(() => {
  mockFetcher = { state: "idle", data: undefined, submit: jest.fn() };
  mockGuestEnvelope = { document: { cardGameProgress: {} } } as GuestPlannerEnvelope;
  mockWriteGuestPlan.mockReset();
  mockWriteGuestPlan.mockImplementation((shopStateUid, plan) => {
    mockGuestEnvelope = {
      document: { ...mockGuestEnvelope.document, cardGameProgress: { [shopStateUid]: plan } },
    } as GuestPlannerEnvelope;
    return readySnapshot(mockGuestEnvelope);
  });
  mockFetch = jest.fn(async () => ({ ok: true }) as Response);
  global.fetch = mockFetch as unknown as typeof fetch;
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
    expect(mockWriteGuestPlan).not.toHaveBeenCalled();
    expect(mockFetcher.submit).not.toHaveBeenCalled();
  });

  it("starts from the saved plan and counts it", () => {
    render(createElement(Host, { signedIn: true, savedPlan: edited }));
    expect(latest.plan).toEqual(edited);
    expect(latest.calculationPlan).toEqual(edited);
  });

  describe("signed out: every edit is one synchronous write", () => {
    it("writes the plan to the browser the moment it is edited, without waiting", () => {
      jest.useFakeTimers();
      render(createElement(Host, { signedIn: false, savedPlan: null }));
      act(() => latest.setPlan(edited));
      expect(latest.calculationPlan).toMatchObject(edited);
      expect(mockWriteGuestPlan).toHaveBeenCalledTimes(1);
      expect(mockGuestEnvelope.document.cardGameProgress).toEqual({ "shop-1": stamped(edited) });
      expect(mockFetcher.submit).not.toHaveBeenCalled();
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("writes each edit in the order it was made, so the last edit is the stored one, also on leaving", () => {
      // The reviewer's order: an edit to 8 sweeps, then 9, then the page goes away.
      const view = render(createElement(Host, { signedIn: false, savedPlan: null }));
      act(() => latest.setPlan({ ...edited, sweeps: 8 }));
      act(() => latest.setPlan({ ...edited, sweeps: 9 }));
      expect(mockWriteGuestPlan.mock.calls.map(([, plan]) => plan.sweeps)).toEqual([8, 9]);
      pagehide();
      view.unmount();
      expect(mockWriteGuestPlan).toHaveBeenCalledTimes(2);
      expect(mockGuestEnvelope.document.cardGameProgress?.["shop-1"]).toMatchObject({ sweeps: 9 });
    });

    it("does not write an edit that leaves the plan as stored, nor the default plan that was never saved", () => {
      render(createElement(Host, { signedIn: false, savedPlan: null }));
      act(() => latest.setPlan(defaultCardGamePlan()));
      expect(mockWriteGuestPlan).not.toHaveBeenCalled();
      act(() => latest.setPlan(edited));
      act(() => latest.setPlan({ ...edited }));
      expect(mockWriteGuestPlan).toHaveBeenCalledTimes(1);
    });

    it("keeps the sweeps done as stored when the sweep count passes through a smaller number", () => {
      render(createElement(Host, { signedIn: false, savedPlan: { ...edited, sweeps: 19, sweepsDone: 10 } }));
      act(() => latest.setPlan(setSweeps(latest.plan, 1)));
      expect(mockGuestEnvelope.document.cardGameProgress?.["shop-1"]).toMatchObject({ sweeps: 1, sweepsDone: 10 });
      expect(sweepsDoneOf(latest.plan)).toBe(1);
      act(() => latest.setPlan(setSweeps(latest.plan, 17)));
      expect(mockGuestEnvelope.document.cardGameProgress?.["shop-1"]).toMatchObject({ sweeps: 17, sweepsDone: 10 });
      expect(sweepsDoneOf(latest.plan)).toBe(10);
    });

    it("reports a failed browser write and writes the plan again on retry", () => {
      mockWriteGuestPlan.mockReturnValueOnce({ status: "unavailable" } as never);
      render(createElement(Host, { signedIn: false, savedPlan: null }));
      act(() => latest.setPlan(edited));
      expect(latest.persistence.saveError).not.toBeNull();
      act(() => latest.persistence.retrySave());
      expect(mockWriteGuestPlan).toHaveBeenCalledTimes(2);
      expect(latest.persistence.saveError).toBeNull();
    });
  });

  describe("signed in: the newest edit wins on the server", () => {
    it("sends an edit a moment after the last change, stamped with the time of the edit", async () => {
      jest.useFakeTimers();
      jest.setSystemTime(1_700_000_000_000);
      render(createElement(Host, { signedIn: true, savedPlan: null }));
      act(() => latest.setPlan(edited));
      expect(mockFetcher.submit).not.toHaveBeenCalled();
      await flushSaveDelay();
      expect(mockFetcher.submit).toHaveBeenCalledTimes(1);
      expect(mockFetcher.submit.mock.calls[0]?.[0]).toEqual({
        shopStateUid: "shop-1",
        plan: { ...edited, editedAt: 1_700_000_000_000 },
      });
      expect(mockFetcher.submit.mock.calls[0]?.[1]).toMatchObject({ method: "post", action: "/api/planner/card-game" });
      expect(mockWriteGuestPlan).not.toHaveBeenCalled();
    });

    it("gives each edit a later stamp than the one before, within the same millisecond too", () => {
      jest.useFakeTimers();
      jest.setSystemTime(1_700_000_000_000);
      render(createElement(Host, { signedIn: true, savedPlan: null }));
      act(() => latest.setPlan(edited));
      const first = latest.plan.editedAt as number;
      act(() => latest.setPlan({ ...edited, sweeps: 5 }));
      expect(latest.plan.editedAt as number).toBeGreaterThan(first);
    });

    it("sends the plan in a request that outlives the page when the page unmounts within the delay", () => {
      jest.useFakeTimers();
      const view = render(createElement(Host, { signedIn: true, savedPlan: null }));
      act(() => latest.setPlan(edited));
      act(() => {
        jest.advanceTimersByTime(150);
      });
      expect(mockFetcher.submit).not.toHaveBeenCalled();
      view.unmount();
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(url).toBe("/api/planner/card-game");
      expect(init).toMatchObject({ method: "POST", keepalive: true });
      expect(sentPlan(mockFetch.mock.calls[0] as unknown[])).toEqual(stamped(edited));
      expect(mockWriteGuestPlan).not.toHaveBeenCalled();
    });

    it("sends the plan on pagehide, once, also when the unmount follows", () => {
      jest.useFakeTimers();
      const view = render(createElement(Host, { signedIn: true, savedPlan: null }));
      act(() => latest.setPlan(edited));
      pagehide();
      view.unmount();
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("sends the newer stamp on leaving while an earlier save is still in flight: 8 sent, 9 edited, page leaves", async () => {
      jest.useFakeTimers();
      const view = render(createElement(Host, { signedIn: true, savedPlan: null }));
      act(() => latest.setPlan({ ...edited, sweeps: 8 }));
      await flushSaveDelay();
      const inFlight = mockFetcher.submit.mock.calls[0]?.[0] as { plan: CardGamePlan };
      expect(inFlight.plan.sweeps).toBe(8);
      // The request for 8 has not been answered when the Sensei changes to 9 and leaves.
      mockFetcher.state = "submitting";
      view.rerender(createElement(Host, { signedIn: true, savedPlan: null }));
      act(() => latest.setPlan({ ...edited, sweeps: 9 }));
      view.unmount();
      const onLeave = sentPlan(mockFetch.mock.calls[0] as unknown[]);
      expect(onLeave.sweeps).toBe(9);
      // The server keeps the plan with the later stamp, whichever request arrives last.
      expect(onLeave.editedAt as number).toBeGreaterThan(inFlight.plan.editedAt as number);
    });

    it("sends nothing for a plan that is saved or untouched", () => {
      const view = render(createElement(Host, { signedIn: true, savedPlan: edited }));
      pagehide();
      view.unmount();
      const guest = render(createElement(Host, { signedIn: false, savedPlan: null }));
      guest.unmount();
      expect(mockFetch).not.toHaveBeenCalled();
      expect(mockWriteGuestPlan).not.toHaveBeenCalled();
    });

    it("sends the sweeps done as the Sensei left them, above the sweeps while the count passes through a smaller one", async () => {
      jest.useFakeTimers();
      render(createElement(Host, { signedIn: true, savedPlan: { ...edited, sweeps: 19, sweepsDone: 10 } }));
      act(() => latest.setPlan(setSweepsDone(setSweeps(latest.plan, 5), 2)));
      act(() => latest.setPlan(setSweeps(latest.plan, 1)));
      await flushSaveDelay();
      expect(mockFetcher.submit.mock.calls[0]?.[0]).toMatchObject({ plan: { sweeps: 1, sweepsDone: 2 } });
    });

    it("reports a failed save and waits for the retry instead of looping", async () => {
      jest.useFakeTimers();
      const view = render(createElement(Host, { signedIn: true, savedPlan: null }));
      act(() => latest.setPlan(edited));
      await flushSaveDelay();
      expect(mockFetcher.submit).toHaveBeenCalledTimes(1);
      mockFetcher.data = { success: false, error: "failed" };
      view.rerender(createElement(Host, { signedIn: true, savedPlan: null }));
      expect(latest.persistence.saveError).toBe("failed");
      await flushSaveDelay();
      expect(mockFetcher.submit).toHaveBeenCalledTimes(1);
      act(() => latest.persistence.retrySave());
      await flushSaveDelay();
      expect(mockFetcher.submit).toHaveBeenCalledTimes(2);
    });

    it("takes the plan the server kept when it is newer than the one that was sent", async () => {
      jest.useFakeTimers();
      const view = render(createElement(Host, { signedIn: true, savedPlan: null }));
      act(() => latest.setPlan(edited));
      await flushSaveDelay();
      const newer = { ...edited, sweeps: 11, editedAt: (latest.plan.editedAt as number) + 5_000 };
      mockFetcher.data = { success: true, plan: newer };
      view.rerender(createElement(Host, { signedIn: true, savedPlan: null }));
      expect(latest.plan).toEqual(newer);
      expect(latest.calculationPlan).toEqual(newer);
    });
  });

  describe("the saved plan the page is given", () => {
    it("follows the loader's plan while untouched, and keeps an edit in progress", () => {
      const view = render(createElement(Host, { signedIn: true, savedPlan: null }));
      view.rerender(createElement(Host, { signedIn: true, savedPlan: edited }));
      expect(latest.plan).toEqual(edited);

      const other: CardGamePlan = { games: [{ progress: 3, done: false }], sweeps: 0, sweepsDone: 0 };
      act(() => latest.setPlan(other));
      view.rerender(createElement(Host, { signedIn: true, savedPlan: { ...edited, sweeps: 9 } }));
      expect(latest.plan).toMatchObject(other);
    });

    it("takes a saved plan that is newer than the edit on the page, and not one that is older", () => {
      const view = render(createElement(Host, { signedIn: true, savedPlan: edited }));
      act(() => latest.setPlan({ ...edited, sweeps: 6 }));
      const own = latest.plan.editedAt as number;
      view.rerender(createElement(Host, { signedIn: true, savedPlan: { ...edited, sweeps: 2, editedAt: own - 1 } }));
      expect(latest.plan.sweeps).toBe(6);
      view.rerender(createElement(Host, { signedIn: true, savedPlan: { ...edited, sweeps: 7, editedAt: own + 1 } }));
      expect(latest.plan.sweeps).toBe(7);
    });

    it("loads the plan of another shop when the shop changes", () => {
      const view = render(createElement(Host, { signedIn: true, savedPlan: edited }));
      act(() => latest.setPlan({ games: [{ progress: 1, done: false }], sweeps: 0, sweepsDone: 0 }));
      view.rerender(createElement(Host, { signedIn: true, savedPlan: null, shopStateUid: "shop-2" }));
      expect(latest.plan).toEqual(defaultCardGamePlan());
      expect(latest.calculationPlan).toBeNull();
    });

    it("sends the last edit on leave when it returns to the stored plan while another save is on its way", async () => {
      jest.useFakeTimers();
      const view = render(createElement(Host, { signedIn: true, savedPlan: null }));
      act(() => latest.setPlan(edited));
      await act(async () => {
        jest.advanceTimersByTime(800);
        await Promise.resolve();
      });
      expect(mockFetcher.submit).toHaveBeenCalledTimes(1);
      act(() => latest.setPlan(defaultCardGamePlan()));
      view.unmount();
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(sentPlan(mockFetch.mock.calls[0] as unknown[])).toMatchObject(defaultCardGamePlan());
    });
  });
});
