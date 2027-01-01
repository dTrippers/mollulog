/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";

// The screen runs with the real React Router fetcher and the route's real `clientAction`. Only the server is replaced:
// every request it receives is held until the test answers it, rejects it (no answer at all) or redirects it.
class RequestStub {
  readonly url: string;
  readonly method: string;
  readonly signal: AbortSignal;
  readonly headers = new Headers();
  private readonly body: URLSearchParams | undefined;

  constructor(input: string, init?: { method?: string; signal?: AbortSignal; body?: unknown }) {
    this.url = input;
    this.method = init?.method ?? "GET";
    this.signal = init?.signal as AbortSignal;
    this.body = init?.body instanceof URLSearchParams ? init.body : undefined;
  }

  clone() {
    return new RequestStub(this.url, { method: this.method, signal: this.signal, body: this.body });
  }

  async formData() {
    const formData = new FormData();
    this.body?.forEach((value, key) => formData.append(key, value));
    return formData;
  }
}

class ResponseStub {
  readonly status: number;
  readonly statusText = "";
  readonly headers: Headers;
  readonly body: unknown;

  constructor(body: unknown, init?: { status?: number; headers?: Headers }) {
    this.body = body;
    this.status = init?.status ?? 200;
    this.headers = init?.headers ?? new Headers();
  }
}

Object.assign(globalThis, { Request: RequestStub, Response: ResponseStub });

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

import { createMemoryRouter, data, Outlet, RouterProvider } from "react-router";
import Notifications, { clientAction, shouldRevalidate } from "~/routes/notifications";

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

type ServerCall = {
  url: string;
  fields: Record<string, string>;
  signal: AbortSignal;
  answer: (result: unknown) => Promise<void>;
  fail: (error: unknown) => Promise<void>;
};
let serverCalls: ServerCall[] = [];

// What the server does with a request: the route action in the framework is wrapped by `clientAction`, which gets the
// server's answer through `serverAction`.
function askServer(request: Request) {
  return new Promise<unknown>((resolve, reject) => {
    void request
      .clone()
      .formData()
      .then((formData) => {
        const settle = (finish: () => void) => act(async () => finish());
        serverCalls.push({
          url: request.url,
          fields: Object.fromEntries([...formData.entries()].map(([key, value]) => [key, String(value)])),
          signal: request.signal,
          answer: (result) => settle(() => resolve(result)),
          fail: (error) => settle(() => reject(error)),
        });
      });
  });
}

const redirectTo = (location: string) => new Response(null, { status: 302, headers: new Headers({ Location: location }) });
const saveFailed = { intent: "save", error: "알림 설정을 저장하지 못했어요." };
// A new object for every answer, as every response is one.
const saved = () => ({ intent: "save", success: true, savedAt: "2026-12-25T00:00:00.000Z" });
const offline = () => new TypeError("Failed to fetch");

type LoaderData = { state: { connection: { status: string } | null; settings: Record<string, unknown> }; notice: null };
const loaderSpy = jest.fn<() => LoaderData | Promise<LoaderData>>();
// A parent route that revalidates by React Router's own rule, as the root route does for this action.
const rootLoaderSpy = jest.fn<() => null>();
const loaded = (connection: LoaderData["state"]["connection"], settings: Record<string, unknown> = allOn): LoaderData => ({
  state: { connection, settings },
  notice: null,
});

async function renderScreen(data: LoaderData = loaded({ status: "active" })) {
  loaderSpy.mockReturnValue(data);
  const router = createMemoryRouter(
    [
      {
        path: "/",
        Component: Outlet,
        loader: () => rootLoaderSpy(),
        shouldRevalidate: (args) => args.defaultShouldRevalidate,
        children: [
          {
            path: "/notifications",
            Component: Notifications,
            loader: () => loaderSpy(),
            action: ({ request, params, context }) =>
              clientAction({ request, params, context, serverAction: () => askServer(request) } as never),
            shouldRevalidate,
          },
          { path: "/other", Component: () => <p>다른 화면</p> },
        ],
      },
    ],
    { initialEntries: ["/notifications"] },
  );
  await act(async () => {
    render(<RouterProvider router={router} />);
  });
  await screen.findAllByText("알림 수단");
  return router;
}

const switchByName = (name: string) => screen.getByRole("switch", { name });
const isOn = (name: string) => switchByName(name).getAttribute("aria-checked") === "true";
const toggle = (name: string) => act(async () => void fireEvent.click(switchByName(name)));
const panel = () => screen.getAllByRole("region", { name: "알림 수단" })[0];
const settle = () => act(async () => void (await Promise.resolve()));

beforeEach(() => {
  installLayoutTestEnv();
  serverCalls = [];
  mockTrack.mockReset();
  loaderSpy.mockReset();
  rootLoaderSpy.mockReset();
  rootLoaderSpy.mockReturnValue(null);
});
afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
});

describe("a save that gets no answer", () => {
  it("returns the switch to the saved state, shows the failure with a retry, and frees the queue", async () => {
    await renderScreen();
    await toggle("이벤트 시작");
    await waitFor(() => expect(serverCalls).toHaveLength(1));
    expect(isOn("이벤트 시작")).toBe(false);

    await serverCalls[0].fail(offline());

    // The screen stays: no error page, the control is back, and the toast offers a retry.
    expect(screen.queryByText(/Unexpected Application Error/)).toBeNull();
    expect(isOn("이벤트 시작")).toBe(true);
    expect(screen.getByRole("alert").textContent).toContain("저장하지 못했어요");
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeTruthy();
    // Offline, so no loader is asked again, the root's included.
    expect(loaderSpy).toHaveBeenCalledTimes(1);
    expect(rootLoaderSpy).toHaveBeenCalledTimes(1);

    // The queue is free: the next change goes out at once, and the retry sends the latest state.
    await toggle("쿠폰 만료");
    await waitFor(() => expect(serverCalls).toHaveLength(2));
    expect(serverCalls[1].fields).toMatchObject({ intent: "save", couponExpiryEnabled: "false", eventStartEnabled: "true" });
    await serverCalls[1].answer(saved());
    expect(isOn("쿠폰 만료")).toBe(false);
  });

  it("sends the failed state again on a retry", async () => {
    await renderScreen();
    await toggle("이벤트 시작");
    await waitFor(() => expect(serverCalls).toHaveLength(1));
    await serverCalls[0].fail(offline());

    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "다시 시도" })));

    await waitFor(() => expect(serverCalls).toHaveLength(2));
    expect(serverCalls[1].fields).toMatchObject({ eventStartEnabled: "false" });
    await serverCalls[1].answer(saved());
    expect(isOn("이벤트 시작")).toBe(false);
    expect(screen.getByRole("status").textContent).toContain("저장됨");
  });

  it("keeps an answer with an error status working as before: the same failure, no extra read of the loader", async () => {
    await renderScreen();
    await toggle("이벤트 시작");
    await waitFor(() => expect(serverCalls).toHaveLength(1));

    await serverCalls[0].answer(data(saveFailed, { status: 500 }));

    expect(isOn("이벤트 시작")).toBe(true);
    expect(screen.getByRole("alert").textContent).toContain("저장하지 못했어요");
    expect(loaderSpy).toHaveBeenCalledTimes(1);
  });

  it("keeps a redirect working as before, such as a visitor who signed out", async () => {
    await renderScreen();
    await toggle("이벤트 시작");
    await waitFor(() => expect(serverCalls).toHaveLength(1));

    await serverCalls[0].fail(redirectTo("/other"));

    await waitFor(() => expect(screen.getByText("다른 화면")).toBeTruthy());
  });

  it("shows the unlink failure of a form that gets no answer", async () => {
    jest.spyOn(window, "confirm").mockReturnValue(true);
    await renderScreen();

    const form = within(panel()).getByRole("button", { name: "연결 해제" }).closest("form") as HTMLFormElement;
    await act(async () => void fireEvent.submit(form));
    await waitFor(() => expect(serverCalls).toHaveLength(1));
    expect(serverCalls[0].fields).toEqual({ intent: "discord-unlink" });

    await serverCalls[0].fail(offline());

    expect(screen.queryByText(/Unexpected Application Error/)).toBeNull();
    expect(within(panel()).getByRole("alert").textContent).toBe("Discord 알림 연결을 해제하지 못했어요.");
    expect(within(panel()).getByRole("button", { name: "연결 해제" })).toBeTruthy();
    expect(rootLoaderSpy).toHaveBeenCalledTimes(1);
  });

  it("still shows the removed connection when an earlier save fails while the unlink redirect loads", async () => {
    jest.spyOn(window, "confirm").mockReturnValue(true);
    await renderScreen();
    await toggle("이벤트 시작");
    await waitFor(() => expect(serverCalls).toHaveLength(1));
    const form = within(panel()).getByRole("button", { name: "연결 해제" }).closest("form") as HTMLFormElement;
    await act(async () => void fireEvent.submit(form));
    await waitFor(() => expect(serverCalls).toHaveLength(2));
    // The first load of the redirect never ends, so only the load that the failed save restarts can finish.
    loaderSpy.mockReturnValueOnce(new Promise<LoaderData>(() => {})).mockReturnValue(loaded(null));

    await serverCalls[1].fail(redirectTo("/notifications?discord_notice=unlinked"));
    await waitFor(() => expect(loaderSpy).toHaveBeenCalledTimes(2));
    await serverCalls[0].answer(data(saveFailed, { status: 500 }));

    await waitFor(() => expect(within(panel()).getByText("연결되지 않음")).toBeTruthy());
  });

  it("keeps the redirect of a successful unlink working as before", async () => {
    jest.spyOn(window, "confirm").mockReturnValue(true);
    await renderScreen();
    const form = within(panel()).getByRole("button", { name: "연결 해제" }).closest("form") as HTMLFormElement;
    await act(async () => void fireEvent.submit(form));
    await waitFor(() => expect(serverCalls).toHaveLength(1));
    loaderSpy.mockReturnValue(loaded(null));

    await serverCalls[0].fail(redirectTo("/notifications?discord_notice=unlinked"));

    await waitFor(() => expect(within(panel()).getByText("연결되지 않음")).toBeTruthy());
    expect(loaderSpy).toHaveBeenCalledTimes(2);
  });
});

describe("leaving the screen while a save is on its way", () => {
  it("holds the leave until the requests have been answered in order, ending on the last state the user chose", async () => {
    const router = await renderScreen();
    await toggle("이벤트 시작");
    await waitFor(() => expect(serverCalls).toHaveLength(1));
    await toggle("쿠폰 만료");

    // The user goes away while the first request runs and the second change waits behind it.
    await act(async () => void router.navigate("/other"));
    await settle();
    expect(router.state.location.pathname).toBe("/notifications");
    expect(serverCalls[0].signal.aborted).toBe(false);

    await serverCalls[0].answer(saved());
    await waitFor(() => expect(serverCalls).toHaveLength(2));
    expect(serverCalls[1].fields).toMatchObject({ eventStartEnabled: "false", couponExpiryEnabled: "false" });
    expect(router.state.location.pathname).toBe("/notifications");

    await serverCalls[1].answer(saved());

    await waitFor(() => expect(router.state.location.pathname).toBe("/other"));
    expect(screen.getByText("다른 화면")).toBeTruthy();
    expect(serverCalls.map((call) => call.signal.aborted)).toEqual([false, false]);
    expect(serverCalls[1].fields.intent).toBe("save");
  });

  it("lets the user go after five seconds when the save never answers", async () => {
    const router = await renderScreen();
    await toggle("이벤트 시작");
    await waitFor(() => expect(serverCalls).toHaveLength(1));
    jest.useFakeTimers();
    try {
      await act(async () => void router.navigate("/other"));
      await act(async () => void jest.advanceTimersByTime(3000));
      // Another try does not start the wait again.
      await act(async () => void router.navigate("/other"));
      await act(async () => void jest.advanceTimersByTime(1900));
      expect(router.state.location.pathname).toBe("/notifications");
      await act(async () => void jest.advanceTimersByTime(200));
      expect(router.state.location.pathname).toBe("/other");
    } finally {
      jest.useRealTimers();
    }
  });

  it("goes away at once when nothing is on its way", async () => {
    const router = await renderScreen();
    await toggle("이벤트 시작");
    await waitFor(() => expect(serverCalls).toHaveLength(1));
    await serverCalls[0].answer(saved());

    await act(async () => void router.navigate("/other"));

    await waitFor(() => expect(router.state.location.pathname).toBe("/other"));
  });

  it("stays on the screen with the failure when the last request fails", async () => {
    const router = await renderScreen();
    await toggle("이벤트 시작");
    await waitFor(() => expect(serverCalls).toHaveLength(1));
    await act(async () => void router.navigate("/other"));

    await serverCalls[0].fail(offline());

    await settle();
    expect(router.state.location.pathname).toBe("/notifications");
    expect(isOn("이벤트 시작")).toBe(true);
    expect(screen.getByRole("alert").textContent).toContain("저장하지 못했어요");
    // The next try to leave is not held, because nothing is on its way.
    await act(async () => void router.navigate("/other"));
    await waitFor(() => expect(router.state.location.pathname).toBe("/other"));
  });

  it("asks the browser before the tab closes only while a save is on its way", async () => {
    await renderScreen();
    const closing = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(closing()).toBe(false);

    await toggle("이벤트 시작");
    await waitFor(() => expect(serverCalls).toHaveLength(1));
    expect(closing()).toBe(true);

    await serverCalls[0].answer(saved());
    expect(closing()).toBe(false);
  });

  it("sends every save to the route's own path", async () => {
    await renderScreen();
    await toggle("이벤트 시작");
    await waitFor(() => expect(serverCalls).toHaveLength(1));

    expect(new URL(serverCalls[0].url).pathname).toBe("/notifications");
  });
});

describe("a save refused because the connection is gone", () => {
  it("reads the connection again and shows the failure without a retry", async () => {
    await renderScreen();
    await toggle("이벤트 시작");
    await waitFor(() => expect(serverCalls).toHaveLength(1));
    loaderSpy.mockReturnValue(loaded(null));

    await serverCalls[0].answer(
      data(
        { intent: "save", error: "Discord 연결을 완료한 뒤 알림 설정을 저장해주세요.", connectionUnavailable: true },
        { status: 400 },
      ),
    );

    await waitFor(() => expect(loaderSpy).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(within(panel()).getByText("연결되지 않음")).toBeTruthy());
    expect(screen.queryAllByRole("switch")).toHaveLength(0);
    expect(screen.getByRole("alert").textContent).toContain("저장하지 못했어요");
    expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
  });
});

describe("a retry after a failure", () => {
  it("sends the changes made while the failed request was running", async () => {
    await renderScreen();
    await toggle("이벤트 시작");
    await waitFor(() => expect(serverCalls).toHaveLength(1));
    await toggle("쿠폰 만료");

    await serverCalls[0].fail(offline());
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "다시 시도" })));

    await waitFor(() => expect(serverCalls).toHaveLength(2));
    expect(serverCalls[1].fields).toMatchObject({ eventStartEnabled: "false", couponExpiryEnabled: "false" });
    await serverCalls[1].answer(saved());
    expect(isOn("이벤트 시작")).toBe(false);
    expect(isOn("쿠폰 만료")).toBe(false);
  });

  it("sends the saved state again, with no failure shown, when the user went back to it before the failure", async () => {
    await renderScreen();
    await toggle("이벤트 시작");
    await waitFor(() => expect(serverCalls).toHaveLength(1));
    await toggle("이벤트 시작");

    // The answer of the first request was lost, so the server may hold it. The state the user chose is sent again.
    await serverCalls[0].fail(offline());

    await waitFor(() => expect(serverCalls).toHaveLength(2));
    expect(serverCalls[1].fields).toMatchObject({ eventStartEnabled: "true" });
    expect(screen.queryByRole("alert")).toBeNull();
    await serverCalls[1].answer(saved());
    expect(isOn("이벤트 시작")).toBe(true);
  });

  it("holds a leave that comes while the retry is on its way", async () => {
    const router = await renderScreen();
    await toggle("이벤트 시작");
    await waitFor(() => expect(serverCalls).toHaveLength(1));
    await serverCalls[0].fail(offline());
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "다시 시도" })));
    await waitFor(() => expect(serverCalls).toHaveLength(2));

    await act(async () => void router.navigate("/other"));
    await settle();
    expect(router.state.location.pathname).toBe("/notifications");
    expect(serverCalls[1].signal.aborted).toBe(false);

    await serverCalls[1].answer(saved());
    await waitFor(() => expect(router.state.location.pathname).toBe("/other"));
  });
});
