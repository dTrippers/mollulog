/** @jest-environment jsdom */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("react-router", () => {
  const actual = jest.requireActual<typeof import("react-router")>("react-router");
  return { ...actual, useLoaderData: jest.fn() };
});
jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/views/futures", () => ({ getFutureContents: jest.fn() }));
const mockCaptureServerError = jest.fn();
const mockLoggerError = jest.fn();
jest.mock("~/lib/observability.server", () => ({
  captureServerError: (...args: unknown[]) => mockCaptureServerError(...args),
  getLogger: () => ({ error: mockLoggerError }),
}));
const mockShowSignIn = jest.fn();
jest.mock("~/contexts/SignInProvider", () => ({
  useSignIn: () => ({ isSignInVisible: false, showSignIn: mockShowSignIn, hideSignIn: jest.fn() }),
}));

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createElement } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { MemoryRouter, Route, Routes, useLoaderData } from "react-router";
import { saveContentScrollPosition, setRestoredContentScrollEntry } from "~/lib/content-scroll-restoration";
import GuideLayout from "~/routes/guide";
import RecruitmentGuidePage, { loader, meta } from "~/routes/guide.recruitment";
import { getFutureContents } from "~/views/futures";

const mockUseLoaderData = useLoaderData as unknown as jest.Mock;
const mockGetFutureContents = getFutureContents as unknown as jest.Mock<(...args: unknown[]) => Promise<unknown>>;

function renderGuide({
  username = null,
  simulatorEventUid = null,
  entry = "/guide/recruitment",
}: {
  username?: string | null;
  simulatorEventUid?: string | null;
  entry?: string;
} = {}) {
  // The layout and the screen both read useLoaderData: the layout's username, the screen's simulator event.
  mockUseLoaderData.mockReturnValue({ username, simulatorEventUid });
  return render(
    createElement(
      MemoryRouter,
      { initialEntries: [entry] },
      createElement(
        Routes,
        null,
        createElement(
          Route,
          { path: "/guide", element: createElement(GuideLayout) },
          createElement(Route, { path: "recruitment", element: createElement(RecruitmentGuidePage) }),
        ),
      ),
    ),
  );
}

const dotCount = () => screen.getByRole("img", { name: /모집 1,000회의 결과 분포/ }).children.length;
const costSlider = () => screen.getByRole("slider", { name: /모집 횟수/ }) as HTMLInputElement;
const costHeading = () => screen.getByText(/^\d+회 모집$/);

beforeEach(() => {
  jest.clearAllMocks();
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    onchange: null,
    dispatchEvent: jest.fn(),
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
});

describe("recruitment guide search result", () => {
  it("names the game in the title and the description", () => {
    const tags = meta({ location: { pathname: "/guide/recruitment" }, matches: [] } as unknown as Parameters<typeof meta>[0]);

    expect(tags).toContainEqual({ title: "블루 아카이브 모집 가이드: 확률, 스택, 마일리지 | 몰루로그" });
    expect(tags).toContainEqual({ name: "description", content: expect.stringContaining("블루 아카이브 한국 서버") });
    expect(tags).toContainEqual({ property: "og:title", content: "블루 아카이브 모집 가이드: 확률, 스택, 마일리지" });
  });
});

describe("recruitment guide structure", () => {
  it("answers the five questions in order under one 모집 heading, then points on to features", () => {
    renderGuide();

    expect(screen.getByRole("heading", { level: 1, name: "모집" })).not.toBeNull();
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([
      "모집 종류에는 무엇이 있나요?",
      "픽업 학생은 얼마나 자주 나오나요?",
      "스택과 마일리지는 어떻게 다른가요?",
      "쌓은 스택은 다음에 어떤 모집에서 쓸 수 있나요?",
      "픽업 학생을 모집하려면 청휘석이 얼마나 필요한가요?",
      "이제 내 모집을 준비해 보세요",
    ]);
    expect(screen.getByRole("link", { name: /가이드/ }).getAttribute("href")).toBe("/guide");
  });

  it("jumps to a question from its list, keeping the address in step and moving focus to the heading", () => {
    const scrollIntoView = jest.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoView as unknown as typeof window.HTMLElement.prototype.scrollIntoView;
    renderGuide();

    const list = screen.getAllByRole("navigation", { name: "질문 목록" })[0];
    fireEvent.click(within(list).getByRole("link", { name: "스택 이월" }));

    expect(scrollIntoView).toHaveBeenCalled();
    expect(window.location.hash).toBe("#carry-over");
    expect(document.activeElement?.textContent).toBe("쌓은 스택은 다음에 어떤 모집에서 쓸 수 있나요?");
  });

  it("lands on the question of the address's hash with focus on its heading", () => {
    const scrollIntoView = jest.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoView as unknown as typeof window.HTMLElement.prototype.scrollIntoView;
    renderGuide({ entry: "/guide/recruitment#cost" });

    expect(scrollIntoView).toHaveBeenCalled();
    expect(document.activeElement?.textContent).toBe("픽업 학생을 모집하려면 청휘석이 얼마나 필요한가요?");
  });
});

describe("recruitment guide return visit", () => {
  const entryKey = "default:/guide/recruitment";
  const renderAtRateQuestion = () => {
    const scrollIntoView = jest.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoView as unknown as typeof window.HTMLElement.prototype.scrollIntoView;
    renderGuide({ entry: "/guide/recruitment#rate" });
    return scrollIntoView;
  };

  afterEach(() => {
    setRestoredContentScrollEntry(null);
    sessionStorage.clear();
  });

  it("keeps the place root restored instead of going back to the hash's question", () => {
    setRestoredContentScrollEntry(entryKey);
    expect(renderAtRateQuestion()).not.toHaveBeenCalled();
  });

  it("goes to the hash's question on a new visit in a tab that left the page at the top before", () => {
    saveContentScrollPosition(sessionStorage, entryKey, 0);
    expect(renderAtRateQuestion()).toHaveBeenCalled();
    expect(document.activeElement?.textContent).toBe("픽업 학생은 얼마나 자주 나오나요?");
  });

  it("goes to the hash's question when the restored entry was another one", () => {
    setRestoredContentScrollEntry("another-entry");
    expect(renderAtRateQuestion()).toHaveBeenCalled();
  });
});

describe("recruitment guide stack and mileage question", () => {
  it("states what each one is for, when it returns to 0, and when the mileage gives its rewards", () => {
    renderGuide();
    const text = document.getElementById("stack-mileage")?.textContent ?? "";

    expect(text).toContain("스택은 픽업 학생이 나오지 않을 때마다, 마일리지는 모집할 때마다 1씩 쌓입니다.");
    expect(text).toContain("100이 되면 ★3 학생이 확정되고, 그 학생이 픽업 학생일 확률은 50%입니다.");
    expect(text).toContain("200이 되면 픽업 학생이 확정됩니다. 흔히 200 스택을 천장이라고 부릅니다.");
    expect(text).toContain("픽업 학생이 나오면 0으로 돌아갑니다. 모집 기간이 끝나도 사라지지 않고 같은 종류의 다음 모집으로 이어집니다.");
    expect(text).toContain("10이 되면 첫 보상을 받고, 그 뒤로 20이 쌓일 때마다");
    expect(text).toContain("70, 130, 150, 170, 270, 330, 350, 370이 될 때 1장씩 받습니다.");
    expect(text).toContain("픽업 학생이 나와도 계속 쌓입니다. 모집 기간이 끝나면 사라집니다.");
  });
});

describe("recruitment guide rates question", () => {
  it("shows 1,000 dots with the counts of the pickup kind, and of 페스 after the toggle", () => {
    renderGuide();
    expect(dotCount()).toBe(1000);
    expect(screen.getByText("785명")).not.toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: "페스" }));
    expect(dotCount()).toBe(1000);
    expect(screen.getByText("755명")).not.toBeNull();
    expect(screen.getByText("다른 페스 ★3")).not.toBeNull();
    expect(screen.getByRole("radio", { name: "페스" })).toHaveProperty("checked", true);
  });

  it("is independent of the cost question: the toggle leaves the slider alone and the slider leaves the toggle alone", () => {
    renderGuide();

    fireEvent.click(screen.getByRole("radio", { name: "페스" }));
    expect(costSlider().value).toBe("100");
    expect(costHeading().textContent).toBe("100회 모집");

    fireEvent.change(costSlider(), { target: { value: "200" } });
    expect(screen.getByRole("radio", { name: "페스" })).toHaveProperty("checked", true);
    expect(dotCount()).toBe(1000);
    expect(screen.getByText("755명")).not.toBeNull();
  });
});

describe("recruitment guide cost question", () => {
  it("starts at 100 recruits with 75%, 10,800 pyroxene and one ticket from stack 0", () => {
    renderGuide();

    expect(costHeading().textContent).toBe("100회 모집");
    expect(screen.getByText("75%")).not.toBeNull();
    expect(screen.getByText("10,800")).not.toBeNull();
    expect(screen.getByText("1장")).not.toBeNull();
    expect(costSlider().getAttribute("aria-valuetext")).toBe("100회 모집, 픽업 학생을 모집할 확률 75%");
  });

  it("is certain at 200 with 19,200 pyroxene and four tickets, and has nothing at 0", () => {
    renderGuide();

    fireEvent.change(costSlider(), { target: { value: "200" } });
    expect(screen.getByText("확정")).not.toBeNull();
    expect(screen.getByText("19,200")).not.toBeNull();
    expect(screen.getByText("4장")).not.toBeNull();

    fireEvent.change(costSlider(), { target: { value: "0" } });
    expect(costHeading().textContent).toBe("0회 모집");
    expect(costHeading().nextElementSibling?.textContent).toBe("0%");
    expect(screen.queryByText(/^\d+장$/)).toBeNull();
  });

  it("describes the chart in text with the current values", () => {
    renderGuide();
    expect(screen.getByRole("img", { name: /100회 모집하면 픽업 학생을 모집할 확률 75%/ })).not.toBeNull();
  });
});

describe("recruitment guide links", () => {
  it("links the simulator of the running event, and leaves the link out without one", () => {
    const { unmount } = renderGuide({ simulatorEventUid: "event-1" });
    expect(screen.getByRole("link", { name: /모집 시뮬레이션/ }).getAttribute("href")).toBe(
      "/events/event-1/recruitment-simulator",
    );
    unmount();

    renderGuide({ simulatorEventUid: null });
    expect(screen.queryByRole("link", { name: /모집 시뮬레이션/ })).toBeNull();
  });

  it("names and routes the features by the navigation catalog", () => {
    renderGuide();
    expect(screen.getByRole("link", { name: /^다음 모집이 어떤 종류인지 확인하세요/ }).getAttribute("href")).toBe(
      "/futures",
    );
    expect(screen.getByRole("link", { name: /^모집 시점까지 모을 청휘석을 계산해 보세요/ }).getAttribute("href")).toBe(
      "/utils/pyroxene",
    );
    expect(screen.getByRole("link", { name: /^모집 추천/ }).getAttribute("href")).toBe("/ai/recruit");
    expect(screen.getByRole("link", { name: /^통합 플래너/ }).getAttribute("href")).toBe("/planner");
  });

  it("asks a signed-out visitor to sign in for 모집 기록, as the guide cards do, and links it once signed in", () => {
    const { unmount } = renderGuide();
    const button = screen.getByRole("button", { name: /모집 기록/ });
    expect(button.textContent).toContain("로그인 필요");
    expect(screen.queryByRole("link", { name: /모집 기록/ })).toBeNull();
    fireEvent.click(button);
    expect(mockShowSignIn).toHaveBeenCalledTimes(1);
    unmount();

    renderGuide({ username: "sensei" });
    expect(screen.getByRole("link", { name: /^모집 기록/ }).getAttribute("href")).toBe("/@sensei/pickups");
  });
});

describe("recruitment guide loader", () => {
  const args = { request: new Request("https://mollulog.net/guide/recruitment"), context: { cloudflare: { env: {}, ctx: {} } }, params: {} };
  const run = () => loader(args as unknown as LoaderFunctionArgs);
  const content = (uid: string, startAt: string, endAt: string | null, simulatorAvailable: boolean) => ({
    uid,
    startAt,
    endAt,
    simulatorAvailable,
  });

  it("picks the event running now that the simulator accepts", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-12-23T00:00:00Z"));
    try {
      mockGetFutureContents.mockResolvedValue([
        content("upcoming", "2026-12-30T00:00:00Z", null, true),
        content("no-simulator", "2026-12-20T00:00:00Z", "2027-01-05T00:00:00Z", false),
        content("running", "2026-12-22T00:00:00Z", "2027-01-05T00:00:00Z", true),
      ]);
      await expect(run()).resolves.toEqual({ simulatorEventUid: "running" });
    } finally {
      jest.useRealTimers();
    }
  });

  it("leaves the link out when no event is running", async () => {
    mockGetFutureContents.mockResolvedValue([]);
    await expect(run()).resolves.toEqual({ simulatorEventUid: null });
    expect(mockLoggerError).not.toHaveBeenCalled();
  });

  it("still serves the guide when the read fails, and reports the failure", async () => {
    const failure = new Error("cache read failed");
    mockGetFutureContents.mockRejectedValue(failure);
    await expect(run()).resolves.toEqual({ simulatorEventUid: null });
    expect(mockLoggerError).toHaveBeenCalledWith(expect.any(String), failure, expect.objectContaining({ route: "guide.recruitment.loader" }));
    expect(mockCaptureServerError).toHaveBeenCalledWith(failure, expect.objectContaining({ route: "guide.recruitment.loader" }));
  });
});
