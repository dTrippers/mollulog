/** @jest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, render } from "@testing-library/react";
import { createElement } from "react";
import { type EventShopState, mergeEventShopStateChanges, normalizeEventShopState } from "~/domain/event-shop-state";
import type { ShopState } from "~/lib/event-shop/hooks/useShopState";

let mockFetcher: { state: string; data?: unknown; submit: jest.Mock };

jest.mock("react-router", () => ({ useFetcher: () => mockFetcher }));
jest.mock("~/lib/google-analytics-events.client", () => ({ trackEventShopPlanSaved: jest.fn() }));

import { useAutoSave } from "~/lib/event-shop/hooks/useAutoSave";

const saved: EventShopState = {
  itemQuantities: { ticket: 1 },
  itemPurchaseDays: {},
  selectedBonusStudentUids: [],
  bonusStudentSelectionMode: "shared",
  selectedBonusStudentUidsByItem: {},
  enabledStages: {},
  includeRecruitedStudents: true,
  existingPaymentItemQuantities: {},
  includeFirstClear: false,
  extraStageRuns: {},
  minigameStartRound: 1,
  minigamePlayCount: 0,
  minigamePaymentQuantityMode: "expected",
  cardFlipStrategy: "all-open",
  overriddenRequiredQuantities: {},
};
const withState = (overrides: Partial<EventShopState>): ShopState => ({ ...saved, ...overrides });

function Host({ state }: { state: ShopState }) {
  useAutoSave({
    state,
    signedIn: true,
    timelineUid: "event-1",
    shopStateUid: "event-1",
    savedShopState: saved,
    isInitialLoad: false,
    guestPlannerStatus: "none",
  });
  return null;
}

const fetchMock = jest.fn<typeof fetch>();
const originalFetch = globalThis.fetch;
let finishRunningSave: () => void;

const sentBodies = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
const hidePage = () => act(() => void window.dispatchEvent(new Event("pagehide")));
const setVisibility = (state: DocumentVisibilityState) => {
  jest.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
};

beforeEach(() => {
  jest.useFakeTimers();
  mockFetcher = {
    state: "idle",
    submit: jest.fn(
      () =>
        new Promise<void>((resolve) => {
          finishRunningSave = resolve;
        }),
    ),
  };
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({} as Response);
  globalThis.fetch = fetchMock;
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  globalThis.fetch = originalFetch;
});

describe("event shop autosave when the screen is left", () => {
  it("sends the changed state when a signed-in Sensei leaves before the interval saves it", () => {
    const view = render(createElement(Host, { state: withState({}) }));
    view.rerender(createElement(Host, { state: withState({ itemQuantities: { ticket: 5 } }) }));
    act(() => jest.advanceTimersByTime(1000));
    view.unmount();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/events/event-1/shop-state",
      expect.objectContaining({ method: "POST", keepalive: true }),
    );
    expect(sentBodies()[0]).toEqual({ save: withState({ itemQuantities: { ticket: 5 } }), base: saved });
  });

  it("sends once when the page hides and then unmounts, and nothing when nothing changed", () => {
    const untouched = render(createElement(Host, { state: withState({}) }));
    hidePage();
    untouched.unmount();
    expect(fetchMock).not.toHaveBeenCalled();

    const view = render(createElement(Host, { state: withState({}) }));
    view.rerender(createElement(Host, { state: withState({ includeFirstClear: true }) }));
    hidePage();
    view.unmount();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sends an edit when the Sensei switches to another app, and the interval still confirms it on the way back", () => {
    const edited = withState({ itemQuantities: { ticket: 5 } });
    const view = render(createElement(Host, { state: withState({}) }));
    view.rerender(createElement(Host, { state: edited }));
    setVisibility("hidden");
    expect(sentBodies()).toEqual([{ save: edited, base: saved }]);
    hidePage();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    setVisibility("visible");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(1500));
    expect(mockFetcher.submit).toHaveBeenCalledWith(
      expect.objectContaining({ save: edited, base: saved }),
      expect.anything(),
    );
  });

  // The running save takes the ticket from 1 to 5; then the Sensei puts it back to 1 and turns first clear on.
  const running = withState({ itemQuantities: { ticket: 5 } });
  const newer = withState({ itemQuantities: { ticket: 1 }, includeFirstClear: true });
  const leaveWhileSaving = () => {
    const view = render(createElement(Host, { state: withState({}) }));
    view.rerender(createElement(Host, { state: running }));
    act(() => jest.advanceTimersByTime(1500));
    expect(mockFetcher.submit).toHaveBeenCalledTimes(1);
    view.rerender(createElement(Host, { state: newer }));
    return view;
  };
  const serverResult = (stored: EventShopState) => {
    const [{ save, base }] = sentBodies();
    return mergeEventShopStateChanges(base, save, stored);
  };

  it("sends a newer edit after the running save, so the server ends with it", async () => {
    leaveWhileSaving().unmount();
    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => finishRunningSave());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(serverResult(running)).toEqual(normalizeEventShopState(newer));
  });

  it("sends at once when the page hides during a running save, whether or not that save arrived", () => {
    const view = leaveWhileSaving();
    hidePage();
    view.unmount();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(serverResult(running)).toEqual(normalizeEventShopState(newer));
    expect(serverResult(saved)).toEqual(normalizeEventShopState(newer));
  });

  it.each([
    ["closes", hidePage],
    ["is switched away from", () => setVisibility("hidden")],
  ])("does not keep waiting for the running save when the page %s after the screen", (_label, hide) => {
    leaveWhileSaving().unmount();
    hide();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
