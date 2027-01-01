/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";

// The fetcher is replaced by one the test answers by hand, so every response can be held back or failed.
type FakeFetcher = { state: "idle" | "submitting"; data: unknown; submissions: Record<string, string>[] };
const fake: FakeFetcher & { listeners: Set<() => void> } = {
  state: "idle",
  data: undefined,
  submissions: [],
  listeners: new Set(),
};
let fakeSnapshot = { state: fake.state, data: fake.data };
function emit() {
  fakeSnapshot = { state: fake.state, data: fake.data };
  for (const listener of fake.listeners) listener();
}
function answer(data: unknown) {
  act(() => {
    fake.state = "idle";
    fake.data = data;
    emit();
  });
}

jest.mock("react-router", () => {
  const actual = jest.requireActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useFetcher: () => {
      const snapshot = useSyncExternalStore(
        (listener) => {
          fake.listeners.add(listener);
          return () => fake.listeners.delete(listener);
        },
        () => fakeSnapshot,
        () => fakeSnapshot,
      );
      return {
        ...snapshot,
        submit: (form: Record<string, string>) => {
          fake.submissions.push(form);
          fake.state = "submitting";
          emit();
          return Promise.resolve();
        },
      };
    },
  };
});
jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/models/discord-notifications.server", () => ({
  DiscordNotificationValidationError: class extends Error {},
  DiscordSettingsUnavailableError: class extends Error {},
  getDiscordNotificationState: jest.fn(),
  parseDiscordNotificationSettingsForm: jest.fn(),
  saveDiscordNotificationSettings: jest.fn(),
  unlinkDiscordConnection: jest.fn(),
}));
const mockTrack = jest.fn();
jest.mock("~/lib/google-analytics-events.client", () => ({
  trackGoogleAnalyticsEvent: (...args: unknown[]) => mockTrack(...args),
}));

import { createMemoryRouter, RouterProvider } from "react-router";
import Notifications from "~/routes/notifications";

const allOn = {
  eventStartEnabled: true,
  eventEndEnabled: true,
  rewardExchangeEndEnabled: true,
  recruitmentStartEnabled: true,
  shopResetEnabled: true,
  couponExpiryEnabled: true,
  feedbackReplyEnabled: true,
  eventOpinionReplyEnabled: true,
  leadHours: 24,
};
const allOff = Object.fromEntries(Object.entries(allOn).map(([key, value]) => [key, key === "leadHours" ? value : false]));

const ROW_TITLES = [
  "이벤트 시작",
  "이벤트 종료",
  "이벤트 보상 교환 종료",
  "학생 모집 시작",
  "상점 초기화 알림",
  "쿠폰 만료",
  "제안/문의 답글",
  "이벤트 의견 답글",
];

type LoaderData = { state: { connection: { status: string } | null; settings: Record<string, unknown> }; notice: { tone: string; text: string } | null };
const loaderSpy = jest.fn<() => LoaderData>();
const actionSpy = jest.fn<() => null>();

async function renderScreen(data: LoaderData) {
  loaderSpy.mockReturnValue(data);
  actionSpy.mockReturnValue(null);
  const router = createMemoryRouter(
    [{ path: "/notifications", Component: Notifications, loader: () => loaderSpy(), action: () => actionSpy() }],
    { initialEntries: ["/notifications"] },
  );
  let view: ReturnType<typeof render> | undefined;
  await act(async () => {
    view = render(<RouterProvider router={router} />);
  });
  await screen.findAllByText("알림 수단");
  return { router, ...(view as ReturnType<typeof render>) };
}

const loaded = (
  connection: LoaderData["state"]["connection"],
  settings: Record<string, unknown> = allOn,
  notice: LoaderData["notice"] = null,
): LoaderData => ({ state: { connection, settings }, notice });

// The panel exists twice (Aside and stacked summary) and CSS shows one; jsdom has no CSS, so tests read the first copy.
const panel = () => screen.getAllByRole("region", { name: "알림 수단" })[0];
const switchByName = (name: string) => screen.getByRole("switch", { name });
const leadSelect = () => screen.getByRole("combobox", { name: "알림 시점" }) as unknown as HTMLSelectElement;

beforeEach(() => {
  installLayoutTestEnv();
  fake.state = "idle";
  fake.data = undefined;
  fake.submissions = [];
  fake.listeners.clear();
  fakeSnapshot = { state: "idle", data: undefined };
  mockTrack.mockReset();
  loaderSpy.mockReset();
  actionSpy.mockReset();
});
afterEach(() => {
  cleanup();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("connection panel", () => {
  it("shows no connection with the warning status and the connect action", async () => {
    await renderScreen(loaded(null));

    expect(within(panel()).getByText("연결되지 않음")).toBeTruthy();
    expect(within(panel()).getByRole("button", { name: "연결" })).toBeTruthy();
    expect(within(panel()).queryByRole("button", { name: "연결 해제" })).toBeNull();
    const connect = within(panel()).getByRole("button", { name: "연결" }).closest("form") as HTMLFormElement;
    expect(connect.getAttribute("action")).toBe("/auth/discord/notifications/connect");
    expect((connect.elements.namedItem("intent") as HTMLInputElement).value).toBe("notification-connect");
  });

  it("shows a pending connection with the spinning icon and the cancel action", async () => {
    await renderScreen(loaded({ status: "pending" }));

    expect(within(panel()).getByText("연결 확인 중")).toBeTruthy();
    expect(panel().querySelector(".animate-spin")).toBeTruthy();
    const cancel = within(panel()).getByRole("button", { name: "연결 취소" }).closest("form") as HTMLFormElement;
    expect((cancel.elements.namedItem("intent") as HTMLInputElement).value).toBe("discord-unlink");
    expect(cancel.getAttribute("action")).toBe("/notifications");
  });

  it("cancels a pending connection without a question", async () => {
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    await renderScreen(loaded({ status: "pending" }));

    fireEvent.submit(within(panel()).getByRole("button", { name: "연결 취소" }).closest("form") as HTMLFormElement);

    expect(confirm).not.toHaveBeenCalled();
    await waitFor(() => expect(actionSpy).toHaveBeenCalledTimes(1));
  });

  it("shows an active connection and asks before unlinking", async () => {
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    await renderScreen(loaded({ status: "active" }));

    expect(within(panel()).getByText("연결됨")).toBeTruthy();
    const form = within(panel()).getByRole("button", { name: "연결 해제" }).closest("form") as HTMLFormElement;
    expect((form.elements.namedItem("intent") as HTMLInputElement).value).toBe("discord-unlink");

    // Declined: nothing is submitted.
    fireEvent.submit(form);
    expect(confirm).toHaveBeenCalledWith("연결을 끊으면 모든 알림을 받을 수 없어요. 정말 연결을 끊을까요?");
    await act(async () => {
      await Promise.resolve();
    });
    expect(actionSpy).not.toHaveBeenCalled();
    // Confirmed: it goes on.
    confirm.mockReturnValue(true);
    fireEvent.submit(form);
    await waitFor(() => expect(actionSpy).toHaveBeenCalledTimes(1));
  });

  it("shows a failed connection with the retry action that starts the connection again", async () => {
    await renderScreen(loaded({ status: "failed" }));

    expect(within(panel()).getByText("연결 실패")).toBeTruthy();
    const retry = within(panel()).getByRole("button", { name: "다시 시도" }).closest("form") as HTMLFormElement;
    expect(retry.getAttribute("action")).toBe("/auth/discord/notifications/connect");
  });

  it("shows the result of the connect flow in the panel", async () => {
    await renderScreen(loaded(null, allOn, { tone: "error", text: "Discord 알림 연결을 취소했어요. 다시 시도해주세요." }));

    expect(within(panel()).getByRole("alert").textContent).toBe("Discord 알림 연결을 취소했어요. 다시 시도해주세요.");
  });

  it("does not repeat an id in the two copies of the panel", async () => {
    await renderScreen(loaded({ status: "active" }));

    const ids = [...document.querySelectorAll("[id]")].map((element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(screen.getAllByRole("region", { name: "알림 수단" })).toHaveLength(2);
  });
});

describe("groups without an active connection", () => {
  it.each([
    ["no connection", null, "알림 수단 등록 필요"],
    ["a connection being checked", { status: "pending" }, "연결 확인 중"],
    ["a failed connection", { status: "failed" }, "연결 실패"],
  ])("draws no switches, locks both groups and says why for %s", async (_name, connection, reason) => {
    await renderScreen(loaded(connection));

    expect(screen.queryAllByRole("switch")).toHaveLength(0);
    for (const title of ["게임 컨텐츠 알림", "몰루로그 알림"]) {
      const group = screen.getByRole("group", { name: title });
      expect(within(group).getByText(reason)).toBeTruthy();
      expect((group as HTMLFieldSetElement).disabled).toBe(true);
      const reasonId = group.getAttribute("aria-describedby") as string;
      expect(document.getElementById(reasonId)?.textContent).toBe(reason);
    }
    for (const title of ROW_TITLES) expect(screen.getByText(title)).toBeTruthy();
    expect(screen.queryByText("켜진 알림이 없어요")).toBeNull();
  });

  it("keeps the lead time select from being operated", async () => {
    await renderScreen(loaded(null));

    const select = leadSelect();
    expect(select.matches(":disabled")).toBe(true);
    expect(select.value).toBe("24");
  });

  it("does not bring the warning box back", async () => {
    await renderScreen(loaded(null));

    expect(screen.queryByText(/Discord를 연결해야/)).toBeNull();
    expect(screen.queryByText("하나 이상의 알림 수단을 등록해주세요")).toBeNull();
  });
});

describe("groups with an active connection", () => {
  it("draws a switch for each of the eight notifications with the stored state and the lead time", async () => {
    await renderScreen(loaded({ status: "active" }, { ...allOn, couponExpiryEnabled: false, leadHours: 6 }));

    expect(screen.getAllByRole("switch")).toHaveLength(8);
    for (const title of ROW_TITLES) {
      expect(switchByName(title).getAttribute("aria-checked")).toBe(title === "쿠폰 만료" ? "false" : "true");
    }
    expect(leadSelect().value).toBe("6");
    expect(screen.getAllByRole("group").every((group) => !(group as HTMLFieldSetElement).disabled)).toBe(true);
    expect(screen.queryByText("알림 수단 등록 필요")).toBeNull();
    expect(screen.queryByText("켜진 알림이 없어요")).toBeNull();
  });

  it("tells that no notification is on, and stops saying so once one is switched on", async () => {
    await renderScreen(loaded({ status: "active" }, allOff));

    expect(screen.getByText("켜진 알림이 없어요")).toBeTruthy();
    expect(screen.getAllByRole("switch")).toHaveLength(8);

    fireEvent.click(switchByName("쿠폰 만료"));

    expect(screen.queryByText("켜진 알림이 없어요")).toBeNull();
  });
});

describe("saving", () => {
  it("shows a change at once, sends every field, and counts the save once when it succeeds", async () => {
    await renderScreen(loaded({ status: "active" }));

    fireEvent.click(switchByName("이벤트 종료"));

    expect(switchByName("이벤트 종료").getAttribute("aria-checked")).toBe("false");
    expect(fake.submissions).toEqual([
      {
        intent: "save",
        eventStartEnabled: "true",
        eventEndEnabled: "false",
        rewardExchangeEndEnabled: "true",
        recruitmentStartEnabled: "true",
        shopResetEnabled: "true",
        couponExpiryEnabled: "true",
        feedbackReplyEnabled: "true",
        eventOpinionReplyEnabled: "true",
        leadHours: "24",
      },
    ]);
    expect(screen.getByText("저장 중...")).toBeTruthy();
    expect(mockTrack).not.toHaveBeenCalled();

    answer({ intent: "save", success: true, savedAt: "2026-12-25T00:00:00.000Z" });

    expect(screen.queryByText("저장 중...")).toBeNull();
    expect(screen.getByText("저장됨")).toBeTruthy();
    expect(switchByName("이벤트 종료").getAttribute("aria-checked")).toBe("false");
    expect(mockTrack).toHaveBeenCalledTimes(1);
    expect(mockTrack).toHaveBeenCalledWith("notification_preference_saved");
  });

  it("saves a lead time change the same way", async () => {
    await renderScreen(loaded({ status: "active" }));

    fireEvent.change(screen.getByRole("combobox", { name: "알림 시점" }), { target: { value: "3" } });

    expect(leadSelect().value).toBe("3");
    expect(fake.submissions).toHaveLength(1);
    expect(fake.submissions[0]).toMatchObject({ intent: "save", leadHours: "3", eventStartEnabled: "true" });
  });

  it("returns the control to the saved value and tells the user when saving fails", async () => {
    await renderScreen(loaded({ status: "active" }));

    fireEvent.click(switchByName("이벤트 시작"));
    expect(switchByName("이벤트 시작").getAttribute("aria-checked")).toBe("false");
    answer({ intent: "save", error: "알림 설정을 저장하지 못했어요." });

    expect(switchByName("이벤트 시작").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("alert").textContent).toContain("저장하지 못했어요");
    expect(mockTrack).not.toHaveBeenCalled();
  });

  it("returns the lead time to the saved value when saving fails", async () => {
    await renderScreen(loaded({ status: "active" }));

    fireEvent.change(screen.getByRole("combobox", { name: "알림 시점" }), { target: { value: "9" } });
    answer({ intent: "save", error: "알림 설정을 저장하지 못했어요." });

    expect(leadSelect().value).toBe("24");
  });

  it("tries the failed change again from the notice", async () => {
    await renderScreen(loaded({ status: "active" }));
    fireEvent.click(switchByName("쿠폰 만료"));
    answer({ intent: "save", error: "알림 설정을 저장하지 못했어요." });

    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));

    expect(switchByName("쿠폰 만료").getAttribute("aria-checked")).toBe("false");
    expect(fake.submissions).toHaveLength(2);
    expect(fake.submissions[1]).toEqual(fake.submissions[0]);
    answer({ intent: "save", success: true, savedAt: "2026-12-25T00:00:01.000Z" });
    expect(screen.getByText("저장됨")).toBeTruthy();
    expect(mockTrack).toHaveBeenCalledTimes(1);
  });

  it("keeps quick changes in order: one request at a time, and the last request holds the last state chosen", async () => {
    await renderScreen(loaded({ status: "active" }));

    fireEvent.click(switchByName("이벤트 시작"));
    fireEvent.click(switchByName("이벤트 종료"));
    fireEvent.change(screen.getByRole("combobox", { name: "알림 시점" }), { target: { value: "12" } });
    fireEvent.click(switchByName("이벤트 시작"));

    // Only the first request is out; the rest wait for it.
    expect(fake.submissions).toHaveLength(1);
    expect(fake.submissions[0]).toMatchObject({ eventStartEnabled: "false", eventEndEnabled: "true", leadHours: "24" });
    expect(switchByName("이벤트 시작").getAttribute("aria-checked")).toBe("true");
    expect(switchByName("이벤트 종료").getAttribute("aria-checked")).toBe("false");

    answer({ intent: "save", success: true, savedAt: "1" });

    expect(fake.submissions).toHaveLength(2);
    expect(fake.submissions[1]).toMatchObject({ eventStartEnabled: "true", eventEndEnabled: "false", leadHours: "12" });
    // The first answer does not overwrite what the user chose after it.
    expect(switchByName("이벤트 시작").getAttribute("aria-checked")).toBe("true");
    expect(switchByName("이벤트 종료").getAttribute("aria-checked")).toBe("false");
    expect(leadSelect().value).toBe("12");

    answer({ intent: "save", success: true, savedAt: "2" });

    expect(mockTrack).toHaveBeenCalledTimes(2);
    expect(switchByName("이벤트 종료").getAttribute("aria-checked")).toBe("false");
    expect(fake.submissions).toHaveLength(2);
  });

  it("does not let a reload with an older stored state undo a change still being saved", async () => {
    const { router } = await renderScreen(loaded({ status: "active" }));

    fireEvent.click(switchByName("이벤트 시작"));
    loaderSpy.mockReturnValue(loaded({ status: "active" }));
    await act(async () => {
      await router.revalidate();
    });

    expect(switchByName("이벤트 시작").getAttribute("aria-checked")).toBe("false");
  });

  it("takes the stored settings when they change while nothing is being saved", async () => {
    const { router } = await renderScreen(loaded({ status: "pending" }, allOff));
    expect(screen.queryAllByRole("switch")).toHaveLength(0);

    loaderSpy.mockReturnValue(loaded({ status: "active" }, allOn));
    await act(async () => {
      await router.revalidate();
    });

    expect(screen.getAllByRole("switch")).toHaveLength(8);
    for (const title of ROW_TITLES) expect(switchByName(title).getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByText("켜진 알림이 없어요")).toBeNull();
  });
});

describe("polling", () => {
  it("checks a pending connection every three seconds and stops once it is no longer pending", async () => {
    jest.useFakeTimers();
    const { router } = await renderScreen(loaded({ status: "pending" }));
    loaderSpy.mockClear();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(3000);
    });
    expect(loaderSpy).toHaveBeenCalledTimes(1);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(3000);
    });
    expect(loaderSpy).toHaveBeenCalledTimes(2);

    loaderSpy.mockReturnValue(loaded({ status: "active" }));
    await act(async () => {
      await router.revalidate();
      await jest.advanceTimersByTimeAsync(0);
    });
    loaderSpy.mockClear();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(9000);
    });
    expect(loaderSpy).not.toHaveBeenCalled();
    await waitFor(() => expect(within(panel()).getByText("연결됨")).toBeTruthy());
  });

  it("does not poll without a connection, with an active one, or with a failed one", async () => {
    jest.useFakeTimers();
    for (const connection of [null, { status: "active" }, { status: "failed" }]) {
      cleanup();
      await renderScreen(loaded(connection));
      loaderSpy.mockClear();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(9000);
      });
      expect(loaderSpy).not.toHaveBeenCalled();
    }
  });
});
