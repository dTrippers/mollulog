/** @jest-environment jsdom */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("react-router", () => {
  const actual = jest.requireActual<typeof import("react-router")>("react-router");
  return { ...actual, useLoaderData: jest.fn() };
});
jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
const mockShowSignIn = jest.fn();
jest.mock("~/contexts/SignInProvider", () => ({
  useSignIn: () => ({ isSignInVisible: false, showSignIn: mockShowSignIn, hideSignIn: jest.fn() }),
}));

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createElement } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { MemoryRouter, Route, Routes, useLoaderData } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import GuideLayout, { loader } from "~/routes/guide";
import GuidePage, { meta } from "~/routes/guide._index";
import { GUIDE_STAGES, getGuideStages } from "~/routes/guide._components/guide-content";
import { getRecruitmentGuideQuestions } from "~/routes/guide._components/recruitment-guide-content";

const mockUseLoaderData = useLoaderData as unknown as jest.Mock;
const mockGetActiveSensei = getActiveSensei as unknown as jest.Mock<(...args: unknown[]) => Promise<unknown>>;

// The six cards whose screens send a signed-out visitor to /unauthorized.
const SIGN_IN_CARDS = [
  "학생 성장 플래너",
  "재화 플래너",
  "파밍 계산기",
  "화면 인식·데이터 연동",
  "모집 기록",
  "총력전·대결전 기록",
];

function renderGuide(username: string | null) {
  mockUseLoaderData.mockReturnValue({ username });
  return render(
    createElement(
      MemoryRouter,
      { initialEntries: ["/guide"] },
      createElement(
        Routes,
        null,
        createElement(
          Route,
          { path: "/guide", element: createElement(GuideLayout) },
          createElement(Route, { index: true, element: createElement(GuidePage) }),
        ),
      ),
    ),
  );
}

function cardList(stageTitle: string): HTMLElement {
  const section = screen.getByRole("region", { name: new RegExp(stageTitle) });
  return within(section).getByRole("list");
}

beforeEach(() => {
  jest.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("guide content", () => {
  it("lists the 19 approved menus in five stages of 3, 6, 4, 3, and 3 cards, each menu once", () => {
    expect(GUIDE_STAGES.map(({ id, cards }) => [id, cards.length])).toEqual([
      ["info", 3],
      ["plan", 6],
      ["farming", 4],
      ["strategy", 3],
      ["record", 3],
    ]);
    expect(getGuideStages(null).map(({ cards }) => cards.map(({ name }) => name))).toEqual([
      ["미래시", "이벤트", "학생부"],
      ["모집 추천 (β)", "청휘석 플래너", "통합 플래너", "학생 성장 플래너", "재화 플래너", "인연 랭크 계산기"],
      ["이벤트 상점 계산기", "AP 플래너", "파밍 계산기", "쿠폰"],
      ["총력전 / 대결전", "공략/택틱 영상", "총력전 점수 계산기"],
      ["화면 인식·데이터 연동", "모집 기록", "총력전·대결전 기록"],
    ]);
    const menuIds = GUIDE_STAGES.flatMap(({ cards }) => cards.map(({ menuId }) => menuId));
    expect(new Set(menuIds).size).toBe(19);
  });

  it("asks a signed-out visitor to sign in for the six cards that need it and links every other card", () => {
    const cards = getGuideStages(null).flatMap((stage) => stage.cards);

    expect(cards.filter(({ action }) => action.kind === "sign-in").map(({ name }) => name)).toEqual(SIGN_IN_CARDS);
    expect(cards.flatMap(({ action }) => (action.kind === "link" ? [action.to] : []))).not.toContain("/unauthorized");
  });

  it("links every card for a signed-in Sensei, the record cards to the Sensei's own pages", () => {
    const cards = getGuideStages("sensei").flatMap((stage) => stage.cards);
    const targets = Object.fromEntries(
      cards.map(({ name, action }) => [name, action.kind === "link" ? action.to : action.kind]),
    );

    expect(cards.every(({ action }) => action.kind === "link")).toBe(true);
    expect(targets).toMatchObject({
      "학생 성장 플래너": "/utils/growth/students",
      "재화 플래너": "/utils/resources/inventory",
      "파밍 계산기": "/utils/resources/farming",
      "화면 인식·데이터 연동": "/scanner",
      "모집 기록": "/@sensei/pickups",
      "총력전·대결전 기록": "/@sensei/raids",
      미래시: "/futures",
      "청휘석 플래너": "/utils/pyroxene",
    });
  });
});

describe("guide loader", () => {
  const args = (request: Request) =>
    ({ request, context: { cloudflare: { env: {}, ctx: {} } }, params: {} }) as unknown as LoaderFunctionArgs;

  it("serves a signed-out visitor without a redirect", async () => {
    mockGetActiveSensei.mockResolvedValue(null);
    await expect(loader(args(new Request("https://mollulog.net/guide")))).resolves.toEqual({ username: null });
  });

  it("passes the signed-in Sensei's username", async () => {
    mockGetActiveSensei.mockResolvedValue({ username: "sensei", active: true });
    await expect(loader(args(new Request("https://mollulog.net/guide")))).resolves.toEqual({ username: "sensei" });
  });
});

describe("GuidePage", () => {
  it("names the game in the search title and description", () => {
    const tags = meta({ location: { pathname: "/guide" }, matches: [] } as unknown as Parameters<typeof meta>[0]);

    expect(tags).toContainEqual({ title: "블루 아카이브 가이드 | 몰루로그" });
    expect(tags).toContainEqual({ name: "description", content: expect.stringContaining("블루 아카이브") });
  });

  it("is titled 가이드 and starts with the recruitment topic, whose title and five questions lead into its screen", () => {
    renderGuide(null);

    expect(screen.getByRole("heading", { level: 1, name: "가이드" })).not.toBeNull();
    expect(screen.queryByText(/활용 가이드/)).toBeNull();
    const topic = screen.getByRole("region", { name: "게임 시스템 알아보기" });
    const [topicLink, ...links] = within(topic).getAllByRole("link");
    expect(within(topicLink).getByRole("heading", { level: 3, name: "모집" })).not.toBeNull();
    expect(topicLink.getAttribute("href")).toBe("/guide/recruitment");
    expect(links.map((link) => link.textContent)).toEqual(getRecruitmentGuideQuestions().map(({ title }) => title));
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/guide/recruitment#types",
      "/guide/recruitment#rate",
      "/guide/recruitment#stack-mileage",
      "/guide/recruitment#carry-over",
      "/guide/recruitment#cost",
    ]);
  });

  it("shows the five stages after the topic, each at the anchor older links point to", () => {
    renderGuide(null);
    const topic = screen.getByRole("region", { name: "게임 시스템 알아보기" });

    for (const id of ["step-info", "step-plan", "step-farming", "step-strategy", "step-record"]) {
      const stage = document.getElementById(id);
      expect(stage).not.toBeNull();
      expect(topic.compareDocumentPosition(stage as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it("shows the sign-in mark on six cards and opens the sign-in dialog instead of navigating when signed out", () => {
    renderGuide(null);

    expect(screen.getAllByText("로그인 필요")).toHaveLength(6);
    const signInButtons = SIGN_IN_CARDS.map((name) => screen.getByRole("button", { name: new RegExp(name) }));
    for (const button of signInButtons) expect(button.textContent).toContain("로그인 필요");
    expect(screen.queryByRole("link", { name: /모집 기록/ })).toBeNull();

    fireEvent.click(signInButtons[4]);
    expect(mockShowSignIn).toHaveBeenCalledTimes(1);

    expect(within(cardList("게임 정보")).getAllByRole("link")).toHaveLength(3);
    expect(within(cardList("플레이 결과")).getAllByRole("button")).toHaveLength(3);
  });

  it("links every card and drops the sign-in mark when signed in", () => {
    renderGuide("sensei");

    expect(screen.queryByText("로그인 필요")).toBeNull();
    const cards = ["게임 정보", "계획을 세우세요", "재화를 모으세요", "공략을 준비하세요", "플레이 결과"].flatMap((title) =>
      within(cardList(title)).getAllByRole("link"),
    );
    expect(cards).toHaveLength(19);
    expect(screen.getByRole("link", { name: /^모집 기록/ }).getAttribute("href")).toBe("/@sensei/pickups");
    expect(screen.getByRole("link", { name: /^총력전·대결전 기록/ }).getAttribute("href")).toBe("/@sensei/raids");
    expect(screen.queryByRole("button", { name: /모집 기록/ })).toBeNull();
  });
});
