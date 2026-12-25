/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, Outlet, redirect, RouterProvider } from "react-router";
import { STUDENT_STATE_STALE_CODE, STUDENT_STATE_STALE_MESSAGE } from "~/domain/student-state-errors";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";

// jsdom has no Response or Headers either. The router builds a Response for a redirect and tests it with `instanceof`, and
// the route's clientAction tests a thrown value with `instanceof Response`, so a minimal stand-in is needed here.
class HeadersStub {
  private readonly map = new Map<string, string>();
  constructor(init?: Record<string, string> | HeadersStub) {
    if (init instanceof HeadersStub) init.map.forEach((value, key) => this.map.set(key, value));
    else for (const [key, value] of Object.entries(init ?? {})) this.map.set(key.toLowerCase(), value);
  }
  get(name: string) {
    return this.map.get(name.toLowerCase()) ?? null;
  }
  set(name: string, value: string) {
    this.map.set(name.toLowerCase(), value);
  }
  has(name: string) {
    return this.map.has(name.toLowerCase());
  }
}
class ResponseStub {
  readonly status: number;
  readonly statusText: string;
  readonly headers: HeadersStub;
  readonly body: unknown;
  constructor(body?: unknown, init?: { status?: number; statusText?: string; headers?: HeadersStub | Record<string, string> }) {
    this.body = body ?? null;
    this.status = init?.status ?? 200;
    this.statusText = init?.statusText ?? "";
    this.headers = new HeadersStub(init?.headers as Record<string, string>);
  }
}
Object.assign(globalThis, { Headers: HeadersStub, Response: ResponseStub });

jest.mock("../../../app/tailwind.css?url", () => "tailwind.css", { virtual: true });
jest.mock("~/views/navigation", () => ({ getNavigationBarContents: jest.fn(async () => ({})) }));
jest.mock("~/views/site-banner", () => ({ getSiteBanner: jest.fn(async () => null) }));
jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/models/relationship-level", () => ({
  getStudentStateWriteMode: jest.fn(),
  getRelationshipLevels: jest.fn(),
  removeRelationshipLevel: jest.fn(),
  upsertRelationshipLevel: jest.fn(),
}));
jest.mock("~/models/resource", () => ({ COMMON_FAVORITE_ITEM_UIDS: [], getAllStudentsFavoriteItems: jest.fn() }));
jest.mock("~/models/student", () => ({ getAllStudents: jest.fn() }));
jest.mock("~/models/user-resource-inventory", () => ({ getUserResourceInventoryMap: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({
  getLogger: () => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
}));
jest.mock("~/lib/google-analytics-events.client", () => ({
  trackGoogleAnalyticsEvent: jest.fn(),
  trackGoogleAnalyticsEventOncePerPage: jest.fn(),
}));

import RelationshipUtil, {
  clientAction,
  shouldRevalidate as relationshipShouldRevalidate,
} from "~/routes/utils.relationship";
// The production rule of the root: it decides whether the root loader runs again after a save of this screen.
import { shouldRevalidate as rootShouldRevalidate } from "~/root";

type Body = Record<string, unknown>;
type Call = {
  method: string;
  pathname: string;
  body: Body | Body[];
  resolve: (value: unknown) => void;
  // A request that gets no answer at all, as a lost connection does.
  reject: (error: unknown) => void;
};

const students = ["a", "b"].map((id, order) => ({
  uid: `student-${id}`,
  name: `학생 ${id}`,
  order,
  currentLevel: 20,
  currentExp: null,
  targetLevel: 50,
  items: { [`gift-${id}`]: 1 },
  hasSavedState: true,
}));
const gifts = ["a", "b"].map((id) => ({
  itemUid: `gift-${id}`,
  itemName: `선물 ${id}`,
  itemRarity: 3,
  favoriteLevels: { 3: { exp: 60, students: [{ uid: `student-${id}`, name: `학생 ${id}` }] } },
}));

const originalFetch = global.fetch;
const OriginalRequest = globalThis.Request;

// jsdom's Request cannot read back a JSON body, so the submitted body is kept for the action to parse.
class SubmissionRequest extends OriginalRequest {
  private readonly submittedBody: BodyInit | null | undefined;
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(input, init);
    this.submittedBody = init?.body;
  }
  async json() {
    if (typeof this.submittedBody !== "string") throw new Error("Expected a JSON submission body");
    return JSON.parse(this.submittedBody);
  }
}

// Every save the screen sends waits here until the test answers it, so a test decides in which order the responses
// come back.
let calls: Call[] = [];
const answer = (call: Call | undefined, value: unknown = { success: true }) =>
  act(async () => {
    call?.resolve(value);
  });
const loseConnection = (call: Call | undefined) =>
  act(async () => {
    call?.reject(new TypeError("Failed to fetch"));
  });
const saveFailure = { success: false, code: "SAVE_FAILED", error: "저장하지 못했어요", retryable: true };

type RenderOptions = { isAuthenticated?: boolean; slowTabLoad?: boolean };
let rootLoads = 0;
let routeLoads: string[] = [];
// What the route's loader does once the connection is gone: it fails, as a real one would.
let offline = false;
let releaseTabLoad: () => void = () => undefined;

function renderRoute(searchParams = "", { isAuthenticated = true, slowTabLoad = false }: RenderOptions = {}) {
  calls = [];
  rootLoads = 0;
  routeLoads = [];
  offline = false;
  const serverAction = ({ request }: { request: Request }) =>
    new Promise<unknown>((resolve, reject) => {
      void request.json().then((parsed: unknown) => {
        const body = parsed as Body | Body[];
        calls.push({
          method: request.method,
          pathname: new URL(request.url).pathname,
          body,
          reject,
          resolve: (value) => {
            if (!Array.isArray(body) && body.studentId && request.method === "POST" && (value as Body).success) {
              resolve({ success: true, kind: "relationshipUpdate", relationship: body });
              return;
            }
            if (request.method === "DELETE" && (value as Body).success) {
              resolve({ success: true, kind: "relationshipDelete", studentId: (body as Body).studentId });
              return;
            }
            resolve(value);
          },
        });
      });
    });
  const router = createMemoryRouter(
    [
      {
        id: "root",
        path: "/",
        Component: () => <Outlet />,
        ErrorBoundary: () => <p>루트 오류 화면</p>,
        HydrateFallback: () => null,
        loader: () => {
          rootLoads += 1;
          if (offline) throw new TypeError("Failed to fetch");
          return { ok: true };
        },
        shouldRevalidate: rootShouldRevalidate,
        children: [
          {
            path: "utils/relationship",
            Component: RelationshipUtil,
            ErrorBoundary: () => <p>화면 오류</p>,
            HydrateFallback: () => null,
            loader: async ({ request }: { request: Request }) => {
              const search = new URL(request.url).search;
              routeLoads.push(search);
              if (offline) throw new TypeError("Failed to fetch");
              if (slowTabLoad && search === "?mode=item") {
                await new Promise<void>((resolve) => {
                  releaseTabLoad = resolve;
                });
              }
              return {
                students,
                allStudentsFavoriteItems: Promise.resolve({ status: "ready" as const, items: gifts }),
                writeMode: "legacy" as const,
                isAuthenticated,
                ownedQuantities: {},
              };
            },
            // The route as the application runs it: the client action answers a lost connection, and the route's own
            // rule decides whether a loader runs again.
            action: (args: { request: Request }) =>
              clientAction({ ...args, serverAction: () => serverAction(args) } as Parameters<typeof clientAction>[0]),
            shouldRevalidate: relationshipShouldRevalidate,
          },
          { path: "elsewhere", Component: () => <p>다른 화면</p> },
        ],
      },
    ],
    { initialEntries: [`/utils/relationship${searchParams}`] },
  );
  const view = render(<RouterProvider router={router} />);
  return { router, ...view };
}

const chooseStudent = (name: string) => fireEvent.click(screen.getByRole("button", { name: new RegExp(name) }));
const targetRank = (name: string) => screen.getByRole("spinbutton", { name: `${name} 목표 랭크` }) as HTMLInputElement;
const currentRank = (name: string) => screen.getByRole("spinbutton", { name: `${name} 현재 랭크` }) as HTMLInputElement;
const openGiftTab = () => fireEvent.click(screen.getAllByRole("link", { name: "선물별" })[0] as HTMLElement);
const chooseGift = (name: string) => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${name},`) }));
const giftQuantity = (student: string, gift: string) =>
  screen.getByRole("spinbutton", { name: `${student} ${gift} 수량` }) as HTMLInputElement;
const waitForCalls = (count: number, timeout = 2000) => waitFor(() => expect(calls.length).toBe(count), { timeout });
const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 50)));

beforeEach(() => {
  installLayoutTestEnv();
  globalThis.Request = SubmissionRequest;
  global.fetch = jest.fn<typeof fetch>(async (input) => {
    const uid = decodeURIComponent(String(input).split("/").at(-2) ?? "");
    return { ok: true, json: async () => ({ uid, name: uid, favoriteItems: [] }) } as Response;
  });
});

afterEach(() => {
  global.fetch = originalFetch;
  globalThis.Request = OriginalRequest;
  jest.restoreAllMocks();
});

describe("a cleared rank field", () => {
  it("stays a draft that saves nothing while it has focus, and saves the minimum after it loses focus", async () => {
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });

    fireEvent.change(currentRank("학생 a"), { target: { value: "" } });
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(calls).toHaveLength(0);
    expect(currentRank("학생 a").value).toBe("");

    fireEvent.blur(currentRank("학생 a"));
    await waitForCalls(1);
    expect(calls[0]?.body).toMatchObject({ studentId: "student-a", currentLevel: 1, targetLevel: 50 });
    router.dispose();
  });
});

describe("saves of the two tabs", () => {
  it("sends one save at a time across both tabs and builds the waiting one from the state when it is sent", async () => {
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });

    // The student tab's autosave is slow.
    fireEvent.change(targetRank("학생 a"), { target: { value: "60" } });
    await waitForCalls(1);
    expect(calls[0]?.body).toMatchObject({ studentId: "student-a", targetLevel: 60 });

    // The gift tab saves a quantity for the same student while that request is still running.
    openGiftTab();
    await screen.findByText("선물을 선택해 주세요");
    chooseGift("선물 a");
    fireEvent.click(await screen.findByRole("button", { name: "선물 개수 입력" }));
    fireEvent.change(giftQuantity("학생 a", "선물 a"), { target: { value: "8" } });
    fireEvent.click(screen.getByRole("button", { name: "변경 사항 저장" }));
    await settle();
    expect(calls).toHaveLength(1);

    await answer(calls[0]);
    await waitForCalls(2);
    // It carries the target rank the first save just stored, not the one it was entered against.
    expect(calls[1]?.body).toEqual([
      { studentId: "student-a", items: { "gift-a": 8 }, currentLevel: 20, currentExp: null, targetLevel: 60 },
    ]);
    await answer(calls[1]);
    expect(await screen.findByText("저장 완료")).toBeTruthy();
    router.dispose();
  });

  it("drops the waiting save of the other tab after a stale response and tells the gift tab why", async () => {
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });

    fireEvent.change(targetRank("학생 a"), { target: { value: "60" } });
    await waitForCalls(1);
    openGiftTab();
    await screen.findByText("선물을 선택해 주세요");
    chooseGift("선물 a");
    fireEvent.click(await screen.findByRole("button", { name: "선물 개수 입력" }));
    fireEvent.change(giftQuantity("학생 a", "선물 a"), { target: { value: "8" } });
    fireEvent.click(screen.getByRole("button", { name: "변경 사항 저장" }));

    await answer(calls[0], { success: false, code: STUDENT_STATE_STALE_CODE });
    await settle();
    expect(calls).toHaveLength(1);
    expect((await screen.findAllByText(STUDENT_STATE_STALE_MESSAGE)).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "변경 사항 저장" }).hasAttribute("disabled")).toBe(true);
    router.dispose();
  });

  it("sends the pending autosave at once when the tab changes", async () => {
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });

    fireEvent.change(targetRank("학생 a"), { target: { value: "65" } });
    fireEvent.blur(targetRank("학생 a"));
    openGiftTab();

    // Well inside the 500 ms debounce.
    await waitForCalls(1, 300);
    expect(calls[0]?.body).toMatchObject({ studentId: "student-a", targetLevel: 65 });
    router.dispose();
  });
});

describe("the reset of a student", () => {
  it("clears the editor of the selected student only when that student is the one deleted", async () => {
    jest.spyOn(window, "confirm").mockReturnValue(true);
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });

    fireEvent.click(screen.getByRole("button", { name: "초기화" }));
    await waitForCalls(1);
    expect(calls[0]?.method).toBe("DELETE");

    // The user moves on to another student and starts typing while the reset is still running.
    chooseStudent("학생 b");
    await screen.findByRole("heading", { name: "학생 b" });
    fireEvent.change(targetRank("학생 b"), { target: { value: "70" } });

    await answer(calls[0]);
    await settle();
    expect(screen.getByRole("heading", { name: "학생 b" })).toBeTruthy();
    expect(targetRank("학생 b").value).toBe("70");

    // The reset itself still applied to the first student: it is no longer in the list of saved students.
    expect(screen.queryByRole("button", { name: /학생 a/ })).toBeNull();
    // The step buttons of the rank fields carry the student's name too.
    expect(screen.getByRole("button", { name: /학생 b(?!.*(감소|증가))/ })).toBeTruthy();
    router.dispose();
  });
});

describe("the gift tab save of a gift", () => {
  it("keeps a failed save with its retry for that gift and does not show a late response as another gift's result", async () => {
    const { router } = renderRoute("?mode=item");
    await screen.findByText("선물을 선택해 주세요");

    chooseGift("선물 a");
    fireEvent.click(await screen.findByRole("button", { name: "선물 개수 입력" }));
    fireEvent.change(giftQuantity("학생 a", "선물 a"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "변경 사항 저장" }));
    await waitForCalls(1);

    // The user looks at another gift while the save runs; the save fails afterwards.
    chooseGift("선물 b");
    await screen.findByRole("heading", { name: "선물 b" });
    await answer(calls[0], saveFailure);
    await settle();
    expect(screen.queryByText("저장하지 못했어요")).toBeNull();
    expect(screen.queryByText("저장 완료")).toBeNull();

    // Back on the first gift the entered numbers are there and so is the failure with its retry.
    chooseGift("선물 a");
    await screen.findByRole("heading", { name: "선물 a" });
    expect(within(document.querySelector(".v2-main") as HTMLElement).getByText("저장하지 못했어요")).toBeTruthy();
    expect(giftQuantity("학생 a", "선물 a").value).toBe("5");
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    await waitForCalls(2);
    expect(calls[1]?.body).toMatchObject([{ studentId: "student-a", items: { "gift-a": 5 } }]);
    await answer(calls[1]);
    expect(await screen.findByText("저장 완료")).toBeTruthy();
    router.dispose();
  });
});

const leave = (router: { navigate: (to: string) => Promise<void> }) =>
  act(async () => {
    void router.navigate("/elsewhere");
  });
const pathOf = (router: { state: { location: { pathname: string } } }) => router.state.location.pathname;
const studentTab = () => fireEvent.click(screen.getAllByRole("link", { name: "학생별" })[0] as HTMLElement);
const startGiftSave = async (quantity: string) => {
  openGiftTab();
  await screen.findByText("선물을 선택해 주세요");
  chooseGift("선물 a");
  fireEvent.click(await screen.findByRole("button", { name: "선물 개수 입력" }));
  fireEvent.change(giftQuantity("학생 a", "선물 a"), { target: { value: quantity } });
};

describe("leaving the calculator while saves are on their way", () => {
  it("holds the move until a gift save that waits behind a running autosave has been sent", async () => {
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });
    fireEvent.change(targetRank("학생 a"), { target: { value: "60" } });
    await waitForCalls(1);
    await startGiftSave("8");
    fireEvent.click(screen.getByRole("button", { name: "변경 사항 저장" }));

    await leave(router);
    await settle();
    expect(pathOf(router)).toBe("/utils/relationship");
    expect(calls).toHaveLength(1);

    await answer(calls[0]);
    await waitForCalls(2);
    expect(calls[1]?.body).toMatchObject([{ studentId: "student-a", items: { "gift-a": 8 } }]);
    expect(pathOf(router)).toBe("/utils/relationship");
    await answer(calls[1]);
    await waitFor(() => expect(pathOf(router)).toBe("/elsewhere"));
    router.dispose();
  });

  it("holds the move until a reset that waits behind a running autosave has been sent", async () => {
    jest.spyOn(window, "confirm").mockReturnValue(true);
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });
    fireEvent.change(targetRank("학생 a"), { target: { value: "60" } });
    await waitForCalls(1);
    fireEvent.click(screen.getByRole("button", { name: "초기화" }));

    await leave(router);
    await settle();
    expect(pathOf(router)).toBe("/utils/relationship");
    await answer(calls[0]);
    await waitForCalls(2);
    expect(calls[1]?.method).toBe("DELETE");
    expect(calls[1]?.body).toMatchObject({ studentId: "student-a" });
    await answer(calls[1]);
    await waitFor(() => expect(pathOf(router)).toBe("/elsewhere"));
    router.dispose();
  });

  it("sends an edit typed while a save runs after that save, never beside it, and stores the last one", async () => {
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });
    fireEvent.change(targetRank("학생 a"), { target: { value: "60" } });
    await waitForCalls(1);
    fireEvent.change(targetRank("학생 a"), { target: { value: "70" } });

    await leave(router);
    await settle();
    // The 70 is queued behind the 60 and not sent on the same fetcher, which would only cancel the 60 in the browser.
    expect(calls).toHaveLength(1);
    expect(calls[0]?.body).toMatchObject({ targetLevel: 60 });
    await answer(calls[0]);
    await waitForCalls(2);
    expect(calls[1]?.body).toMatchObject({ studentId: "student-a", targetLevel: 70 });
    expect(pathOf(router)).toBe("/utils/relationship");
    await answer(calls[1]);
    await waitFor(() => expect(pathOf(router)).toBe("/elsewhere"));
    router.dispose();
  });

  it("sends the edit that is still in its debounce before the move, then moves", async () => {
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });
    fireEvent.change(targetRank("학생 a"), { target: { value: "65" } });
    fireEvent.blur(targetRank("학생 a"));

    await leave(router);
    await waitForCalls(1, 300);
    expect(calls[0]?.pathname).toBe("/utils/relationship");
    expect(calls[0]?.body).toMatchObject({ studentId: "student-a", targetLevel: 65 });
    expect(pathOf(router)).toBe("/utils/relationship");
    await answer(calls[0]);
    await waitFor(() => expect(pathOf(router)).toBe("/elsewhere"));
    router.dispose();
  });

  it("keeps the waiting saves when the running one gets no answer, and stays with the failure when the last one fails too", async () => {
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });
    fireEvent.change(targetRank("학생 a"), { target: { value: "60" } });
    await waitForCalls(1);
    fireEvent.change(targetRank("학생 a"), { target: { value: "70" } });
    await leave(router);
    await settle();

    // The connection is gone: a loader that runs again now would fail and take the page.
    offline = true;
    await loseConnection(calls[0]);
    await waitForCalls(2);
    expect(calls[1]?.body).toMatchObject({ studentId: "student-a", targetLevel: 70 });
    await loseConnection(calls[1]);

    // The user stays: no error page, the failure and its retry shown, nothing read again.
    expect(await screen.findByText("저장하지 못했어요")).toBeTruthy();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeTruthy();
    expect(screen.queryByText("루트 오류 화면")).toBeNull();
    expect(screen.queryByText("화면 오류")).toBeNull();
    expect(pathOf(router)).toBe("/utils/relationship");
    expect(rootLoads).toBe(1);
    expect(routeLoads).toHaveLength(1);
    router.dispose();
  });

  it("does not hold a move when the last save was refused as stale", async () => {
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });
    fireEvent.change(targetRank("학생 a"), { target: { value: "60" } });
    await waitForCalls(1);
    fireEvent.change(targetRank("학생 a"), { target: { value: "70" } });
    await leave(router);
    await settle();

    await answer(calls[0], { success: false, code: STUDENT_STATE_STALE_CODE });
    await waitFor(() => expect(pathOf(router)).toBe("/elsewhere"));
    // Nothing can be saved any more, so the 70 is not sent.
    expect(calls).toHaveLength(1);
    router.dispose();
  });

  it("does not hold a move for an edit that fails the validation", async () => {
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });
    fireEvent.change(targetRank("학생 a"), { target: { value: "10" } });

    await leave(router);
    await waitFor(() => expect(pathOf(router)).toBe("/elsewhere"));
    expect(calls).toHaveLength(0);
    router.dispose();
  });

  it("does not hold a move for a signed-out visitor", async () => {
    const { router } = renderRoute("?studentUid=student-a", { isAuthenticated: false });
    await screen.findByRole("region", { name: "인연 랭크" });
    fireEvent.change(targetRank("학생 a"), { target: { value: "60" } });

    await leave(router);
    await waitFor(() => expect(pathOf(router)).toBe("/elsewhere"));
    expect(calls).toHaveLength(0);
    router.dispose();
  });

  it("does not hold a change of the tab or of the search while a save runs", async () => {
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });
    fireEvent.change(targetRank("학생 a"), { target: { value: "60" } });
    await waitForCalls(1);

    openGiftTab();
    await waitFor(() => expect(router.state.location.search).toBe("?mode=item"));
    await screen.findByText("선물을 선택해 주세요");
    router.dispose();
  });

  it("follows a redirect that answers a save while a move is held", async () => {
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });
    fireEvent.change(targetRank("학생 a"), { target: { value: "60" } });
    await waitForCalls(1);
    await leave(router);
    await settle();
    expect(pathOf(router)).toBe("/utils/relationship");

    await answer(calls[0], redirect("/elsewhere"));
    await waitFor(() => expect(pathOf(router)).toBe("/elsewhere"));
    router.dispose();
  });

  it("releases a held move after 5 seconds when a save never answers", async () => {
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });
    fireEvent.change(targetRank("학생 a"), { target: { value: "60" } });
    await waitForCalls(1);

    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate", "performance"] });
    try {
      await leave(router);
      await act(async () => {
        jest.advanceTimersByTime(4900);
      });
      expect(pathOf(router)).toBe("/utils/relationship");
      await act(async () => {
        jest.advanceTimersByTime(200);
      });
      await waitFor(() => expect(pathOf(router)).toBe("/elsewhere"));
    } finally {
      jest.useRealTimers();
    }
    router.dispose();
  });
});

describe("what a save that gets no answer does to the loaders", () => {
  it("keeps the page and reads nothing again while the page stays where it is", async () => {
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });
    fireEvent.change(targetRank("학생 a"), { target: { value: "60" } });
    await waitForCalls(1);

    offline = true;
    await loseConnection(calls[0]);
    await settle();
    expect(await screen.findByText("저장하지 못했어요")).toBeTruthy();
    expect(screen.queryByText("루트 오류 화면")).toBeNull();
    expect(screen.queryByText("화면 오류")).toBeNull();
    expect(rootLoads).toBe(1);
    expect(routeLoads).toHaveLength(1);
    router.dispose();
  });

  it("does not cancel the revalidation of a navigation that runs at the same time", async () => {
    const { router } = renderRoute("?studentUid=student-a", { slowTabLoad: true });
    await screen.findByRole("region", { name: "인연 랭크" });
    fireEvent.change(targetRank("학생 a"), { target: { value: "60" } });
    await waitForCalls(1);

    // The tab changes, and the answer to the save arrives while that navigation is still loading.
    openGiftTab();
    await waitFor(() => expect(routeLoads).toContain("?mode=item"));
    await loseConnection(calls[0]);
    await waitFor(() => {
      releaseTabLoad();
      expect(router.state.location.search).toBe("?mode=item");
      expect(router.state.navigation.state).toBe("idle");
    });
    await screen.findByText("선물을 선택해 주세요");
    // The root loader ran again for the navigation, as it does for any change of the search.
    expect(rootLoads).toBeGreaterThan(1);
    router.dispose();
  });
});

describe("a gift amount typed while its save waits", () => {
  it("sends the amount entered at the click, keeps the later one as an unsaved change, and does not announce it as saved", async () => {
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });
    fireEvent.change(targetRank("학생 a"), { target: { value: "60" } });
    await waitForCalls(1);
    await startGiftSave("5");
    fireEvent.click(screen.getByRole("button", { name: "변경 사항 저장" }));
    fireEvent.change(giftQuantity("학생 a", "선물 a"), { target: { value: "9" } });

    await answer(calls[0]);
    await waitForCalls(2);
    expect(calls[1]?.body).toMatchObject([{ studentId: "student-a", items: { "gift-a": 5 } }]);
    await answer(calls[1]);

    expect(await screen.findByText("1명 변경됨")).toBeTruthy();
    expect(screen.queryByText("저장 완료")).toBeNull();
    expect(giftQuantity("학생 a", "선물 a").value).toBe("9");
    fireEvent.click(screen.getByRole("button", { name: "변경 사항 저장" }));
    await waitForCalls(3);
    expect(calls[2]?.body).toMatchObject([{ studentId: "student-a", items: { "gift-a": 9 } }]);
    router.dispose();
  });
});

describe("an unsaved draft of the student tab after a gift save", () => {
  it("takes the amount the gift tab saved instead of writing the old one back", async () => {
    const { router } = renderRoute("?studentUid=student-a");
    await screen.findByRole("region", { name: "인연 랭크" });
    // A target below the current rank cannot be saved, so the edit stays as a draft that still holds gift-a: 1.
    fireEvent.change(targetRank("학생 a"), { target: { value: "10" } });
    await settle();

    await startGiftSave("8");
    fireEvent.click(screen.getByRole("button", { name: "변경 사항 저장" }));
    await waitForCalls(1);
    await answer(calls[0]);

    studentTab();
    await screen.findByRole("region", { name: "인연 랭크" });
    expect(targetRank("학생 a").value).toBe("10");
    fireEvent.change(targetRank("학생 a"), { target: { value: "70" } });
    await waitForCalls(2);
    expect(calls[1]?.body).toMatchObject({ studentId: "student-a", targetLevel: 70, items: { "gift-a": 8 } });
    router.dispose();
  });
});
