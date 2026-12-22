/** @jest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, render } from "@testing-library/react";
import { createElement } from "react";
import { defaultEventLocationPlan, type EventLocationPlan, setTargetRuns } from "~/domain/event-shop/event-location";
import type { GuestPlannerEnvelope } from "~/domain/guest-planner";
import type { GuestPlannerSnapshot } from "~/lib/guest-planner.client";

let mockFetcher: { state: string; data?: unknown; submit: jest.Mock };
let mockGuestEnvelope: GuestPlannerEnvelope;
const mockWriteGuestPlan = jest.fn<(shopStateUid: string, plan: EventLocationPlan) => GuestPlannerSnapshot>();
let mockFetch: jest.Mock;

jest.mock("react-router", () => ({ useFetcher: () => mockFetcher }));
jest.mock("~/lib/guest-planner.client", () => ({
  writeGuestPlannerEventLocationPlan: (shopStateUid: string, plan: EventLocationPlan) =>
    mockWriteGuestPlan(shopStateUid, plan),
}));

import { useEventLocationPlanPersistence } from "~/routes/events.$uid._components/useEventLocationPlanPersistence";

const edited: EventLocationPlan = { targetRuns: 28, doneRuns: 3, opartsUid: "110" };
// The plan as the hook stamps it: the content the Sensei made, and the time of the edit.
const stamped = (plan: EventLocationPlan) => ({ ...plan, editedAt: expect.any(Number) });

type HostProps = { signedIn: boolean; savedPlan: EventLocationPlan | null; shopStateUid?: string };
let latest!: ReturnType<typeof useEventLocationPlanPersistence>;

function Host({ signedIn, savedPlan, shopStateUid = "shop-1" }: HostProps) {
  latest = useEventLocationPlanPersistence({ shopStateUid, signedIn, savedPlan });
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

beforeEach(() => {
  mockFetcher = { state: "idle", data: undefined, submit: jest.fn() };
  mockGuestEnvelope = { document: { eventLocationProgress: {} } } as GuestPlannerEnvelope;
  mockWriteGuestPlan.mockReset();
  mockWriteGuestPlan.mockImplementation((shopStateUid, plan) => {
    mockGuestEnvelope = {
      document: { ...mockGuestEnvelope.document, eventLocationProgress: { [shopStateUid]: plan } },
    } as GuestPlannerEnvelope;
    return readySnapshot(mockGuestEnvelope);
  });
  mockFetch = jest.fn(async () => ({ ok: true }) as Response);
  global.fetch = mockFetch as unknown as typeof fetch;
});

afterEach(() => {
  jest.useRealTimers();
});

describe("event location plan persistence", () => {
  it("starts from the default plan that the shop calculator does not count, and saves nothing for it", async () => {
    jest.useFakeTimers();
    render(createElement(Host, { signedIn: false, savedPlan: null }));
    expect(latest.plan).toEqual(defaultEventLocationPlan());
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
    it("writes the plan to the browser the moment it is edited, apart from the account", () => {
      render(createElement(Host, { signedIn: false, savedPlan: null }));
      act(() => latest.setPlan(edited));
      expect(latest.calculationPlan).toMatchObject(edited);
      expect(mockWriteGuestPlan).toHaveBeenCalledTimes(1);
      expect(mockGuestEnvelope.document.eventLocationProgress).toEqual({ "shop-1": stamped(edited) });
      expect(mockFetcher.submit).not.toHaveBeenCalled();
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("writes each edit in order, so the last edit is the stored one", () => {
      render(createElement(Host, { signedIn: false, savedPlan: null }));
      act(() => latest.setPlan(setTargetRuns(edited, 30)));
      act(() => latest.setPlan(setTargetRuns(edited, 31)));
      expect(mockWriteGuestPlan.mock.calls.map(([, plan]) => plan.targetRuns)).toEqual([30, 31]);
      expect(mockGuestEnvelope.document.eventLocationProgress?.["shop-1"]).toMatchObject({ targetRuns: 31 });
    });

    it("does not write an edit that leaves the plan as stored, nor the default plan that was never saved", () => {
      render(createElement(Host, { signedIn: false, savedPlan: null }));
      act(() => latest.setPlan(defaultEventLocationPlan()));
      expect(mockWriteGuestPlan).not.toHaveBeenCalled();
      act(() => latest.setPlan(edited));
      act(() => latest.setPlan({ ...edited }));
      expect(mockWriteGuestPlan).toHaveBeenCalledTimes(1);
    });

    it("keeps a target with no upper limit", () => {
      render(createElement(Host, { signedIn: false, savedPlan: null }));
      act(() => latest.setPlan(setTargetRuns(edited, 10_000_000)));
      expect(mockGuestEnvelope.document.eventLocationProgress?.["shop-1"]).toMatchObject({ targetRuns: 10_000_000 });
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
      expect(mockFetcher.submit.mock.calls[0]?.[1]).toMatchObject({
        method: "post",
        action: "/api/planner/event-location",
      });
      expect(mockWriteGuestPlan).not.toHaveBeenCalled();
    });

    it("sends only the last of several quick edits", async () => {
      jest.useFakeTimers();
      render(createElement(Host, { signedIn: true, savedPlan: null }));
      act(() => latest.setPlan(setTargetRuns(edited, 29)));
      act(() => latest.setPlan(setTargetRuns(edited, 30)));
      await flushSaveDelay();
      expect(mockFetcher.submit).toHaveBeenCalledTimes(1);
      expect((mockFetcher.submit.mock.calls[0]?.[0] as { plan: EventLocationPlan }).plan.targetRuns).toBe(30);
    });

    it("sends the pending edit at once when the page goes away", () => {
      jest.useFakeTimers();
      const view = render(createElement(Host, { signedIn: true, savedPlan: null }));
      act(() => latest.setPlan(edited));
      act(() => void window.dispatchEvent(new Event("pagehide")));
      view.unmount();
      expect(mockFetch).toHaveBeenCalled();
      const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(url).toBe("/api/planner/event-location");
      expect(JSON.parse(init.body as string).plan).toMatchObject(edited);
    });

    it("sends the last edit on leave when it returns to the stored plan while another save is on its way", async () => {
      jest.useFakeTimers();
      const view = render(createElement(Host, { signedIn: true, savedPlan: null }));
      act(() => latest.setPlan(edited));
      await flushSaveDelay();
      expect(mockFetcher.submit).toHaveBeenCalledTimes(1);
      act(() => latest.setPlan(defaultEventLocationPlan()));
      view.unmount();
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [, init] = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(JSON.parse(init.body as string).plan).toMatchObject(defaultEventLocationPlan());
    });
  });
});
