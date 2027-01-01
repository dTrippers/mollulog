/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { LoaderFunctionArgs } from "react-router";
import { createRoutesStub } from "react-router";
import { SignInProvider } from "~/contexts/SignInProvider";
import type { MainStoryVolume } from "~/models/main-story";
import { getKoreanMainStories } from "~/models/main-story.server";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({
  getLogger: () => ({ error: jest.fn() }),
  captureServerError: jest.fn(),
}));
jest.mock("~/models/main-story.server", () => ({ getKoreanMainStories: jest.fn() }));
jest.mock("~/views/stories.server", () => ({ getMiniStoryList: jest.fn(), getGroupStoryList: jest.fn() }));

import StoryLayout from "~/routes/story";
import GroupStoryScreen, { type GroupStoryLoaderData } from "~/routes/story.group";
import MainStoryScreen, {
  loader as mainStoryLoader,
  type MainStoryLoaderData,
  shouldRevalidate as mainStoryShouldRevalidate,
} from "~/routes/story.main";
import MiniStoryScreen, { type MiniStoryLoaderData } from "~/routes/story.mini";

const NOW = "2026-12-04T00:00:00.000Z";

const volumes: MainStoryVolume[] = [
  {
    uid: "s2-v2",
    label: "Vol.2",
    name: "오디세이아 편",
    season: 2,
    sortOrder: 1,
    chapters: [
      {
        uid: "s2-v2-c1",
        name: "눈동자에 비친 수평선",
        chapterNumber: 1,
        parts: [
          {
            uid: "s2-v2-1-1",
            name: "전편",
            episodeStart: 1,
            episodeEnd: 8,
            sortOrder: 1,
            koreanRelease: { kind: "confirmed", releasedAt: "2026-12-08T02:00:00.000Z" },
          },
          {
            uid: "s2-v2-1-2",
            name: "후편",
            episodeStart: null,
            episodeEnd: null,
            sortOrder: 2,
            koreanRelease: { kind: "forecast", releasedAt: "2026-12-22T02:00:00.000Z" },
          },
        ],
      },
    ],
  },
  {
    uid: "s1-v1",
    label: "Vol.1",
    name: "대책위원회 편",
    season: 1,
    sortOrder: 1,
    chapters: [
      {
        uid: "s1-v1-c1",
        name: "대책위원회의 기묘한 하루",
        chapterNumber: 1,
        parts: [
          {
            uid: "s1-v1-1",
            name: null,
            episodeStart: 1,
            episodeEnd: 20,
            sortOrder: 1,
            koreanRelease: { kind: "confirmed", releasedAt: "2021-11-09T02:00:00.000Z" },
          },
        ],
      },
    ],
  },
];

function renderStory(
  path: string,
  data: { main?: MainStoryLoaderData; mini?: MiniStoryLoaderData; group?: GroupStoryLoaderData },
) {
  const Stub = createRoutesStub([
    {
      path: "/story",
      Component: StoryLayout,
      HydrateFallback: () => null,
      children: [
        { path: "main", loader: () => data.main ?? null, Component: MainStoryScreen },
        { path: "mini", loader: () => data.mini ?? null, Component: MiniStoryScreen },
        { path: "group", loader: () => data.group ?? null, Component: GroupStoryScreen },
      ],
    },
  ]);
  return render(
    <SignInProvider>
      <Stub initialEntries={[path]} />
    </SignInProvider>,
  );
}

beforeEach(() => {
  installLayoutTestEnv();
});

afterEach(() => {
  cleanup();
  jest.clearAllMocks();
});

describe("story layout", () => {
  it("titles the page by the chosen screen and links the three screens", async () => {
    renderStory("/story/mini", { mini: { status: "loaded", stories: [], now: NOW } });

    expect(await screen.findByRole("heading", { level: 1, name: "미니 스토리" })).toBeTruthy();
    expect(screen.getByText("블루 아카이브 미니 스토리 목록과 글로벌 서버 공개 일정")).toBeTruthy();
    const navigation = screen.getAllByRole("navigation", { name: "화면 탐색" })[0];
    if (!navigation) throw new Error("no screen navigation");
    const links = within(navigation).getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["메인 스토리", "/story/main"],
      ["미니 스토리", "/story/mini"],
      ["그룹 스토리", "/story/group"],
    ]);
    expect(within(navigation).getByRole("link", { name: "미니 스토리" }).getAttribute("aria-current")).toBe("page");
  });
});

describe("main story screen", () => {
  it("reads the parts with their Korean-server release dates, and fails without throwing", async () => {
    const env = {} as Env;
    const ctx = {} as ExecutionContext;
    const args = {
      context: { cloudflare: { env, ctx } },
      request: new Request("https://mollulog.net/story/main"),
    } as unknown as LoaderFunctionArgs;

    jest.mocked(getKoreanMainStories).mockResolvedValue(volumes);
    await expect(mainStoryLoader(args)).resolves.toMatchObject({ status: "loaded", mainStories: volumes });
    expect(getKoreanMainStories).toHaveBeenCalledWith(env, { ctx });

    jest.mocked(getKoreanMainStories).mockRejectedValue(new Error("baql down"));
    await expect(mainStoryLoader(args)).resolves.toMatchObject({ status: "failed" });
  });

  it("shows the story order: a one-part chapter as one row, 예정 left of a future date, no 전체 row", async () => {
    renderStory("/story/main", { main: { status: "loaded", mainStories: volumes, now: NOW } });

    expect(await screen.findByRole("heading", { level: 2, name: "1부" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "메인 스토리 정렬 기준" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "스토리순" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("전체")).toBeNull();

    const chapterRow = screen.getByText("제1장 대책위원회의 기묘한 하루").closest("div.grid");
    expect(chapterRow?.textContent).toBe("제1장 대책위원회의 기묘한 하루 1~20화2021/11/09");

    const confirmedRow = screen.getByText("전편").closest("div.grid");
    const forecastRow = screen.getByText("후편").closest("div.grid");
    expect(confirmedRow?.textContent).toBe("전편 1~8화예정2026/12/08");
    // A part without episodes yet leaves the episodes out, and a forecast date reads as a confirmed one.
    expect(forecastRow?.textContent).toBe("후편예정2026/12/22");
  });

  it("switches to the release order and keeps it in the URL", async () => {
    renderStory("/story/main", { main: { status: "loaded", mainStories: volumes, now: NOW } });

    fireEvent.click(await screen.findByRole("button", { name: "공개순" }));

    expect(await screen.findByRole("heading", { level: 2, name: "2021년" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "2026년" })).toBeTruthy();
    const row = screen.getByText("(전편)").closest("div.grid");
    expect(row?.textContent).toBe("12/082부 Vol.2 오디세이아 편제1장 눈동자에 비친 수평선 (전편)예정");
  });

  it("opens the release order from the URL", async () => {
    renderStory("/story/main?view=release", { main: { status: "loaded", mainStories: volumes, now: NOW } });
    expect(await screen.findByRole("heading", { level: 2, name: "2021년" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "공개순" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("loads the list again on 다시 시도 after a failure", async () => {
    const results: MainStoryLoaderData[] = [
      { status: "failed", now: NOW },
      { status: "loaded", mainStories: volumes, now: NOW },
    ];
    let calls = 0;
    const Stub = createRoutesStub([
      {
        path: "/story",
        Component: StoryLayout,
        HydrateFallback: () => null,
        children: [
          {
            path: "main",
            loader: () => results[Math.min(calls++, results.length - 1)],
            shouldRevalidate: mainStoryShouldRevalidate,
            Component: MainStoryScreen,
          },
        ],
      },
    ]);
    render(
      <SignInProvider>
        <Stub initialEntries={["/story/main"]} />
      </SignInProvider>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "다시 시도" }));

    expect(await screen.findByRole("heading", { level: 2, name: "2부" })).toBeTruthy();
    expect(calls).toBe(2);
  });

  it("keeps the loaded list when only the view changes", () => {
    const args = (current: string, next: string) =>
      ({
        currentUrl: new URL(current, "https://mollulog.net"),
        nextUrl: new URL(next, "https://mollulog.net"),
        defaultShouldRevalidate: true,
      }) as Parameters<typeof mainStoryShouldRevalidate>[0];
    expect(mainStoryShouldRevalidate(args("/story/main", "/story/main?view=release"))).toBe(false);
    expect(mainStoryShouldRevalidate(args("/story/main?view=release", "/story/main"))).toBe(false);
    expect(mainStoryShouldRevalidate(args("/story/main", "/story/main"))).toBe(true);
    expect(mainStoryShouldRevalidate(args("/story/main?view=release", "/story/main?view=release"))).toBe(true);
  });

  it("shows the failure in place of the list, with the views kept", async () => {
    renderStory("/story/main", { main: { status: "failed", now: NOW } });
    expect(await screen.findByText("메인 스토리를 불러오지 못했어요")).toBeTruthy();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "스토리순" })).toBeTruthy();
  });
});

describe("mini story screen", () => {
  it("shows each story with its episodes, and 예정 alone without a date", async () => {
    renderStory("/story/mini", {
      mini: {
        status: "loaded",
        now: NOW,
        stories: [
          { uid: "1", title: "만마전의 붉은겨울 순회록", episodeCount: 2, releasedAt: "2023-06-13T02:00:00.000Z" },
          { uid: "2", title: "용궁으로 가는 길", episodeCount: 2, releasedAt: "2026-12-29T02:00:00.000Z" },
          { uid: "3", title: "183 vs 227", episodeCount: 1, releasedAt: null },
        ],
      },
    });

    const rows = (await screen.findAllByText(/만마전|용궁|183/)).map((name) => name.closest("div.grid")?.textContent);
    expect(rows).toEqual([
      "만마전의 붉은겨울 순회록 1~2화2023/06/13",
      "용궁으로 가는 길 1~2화예정2026/12/29",
      "183 vs 227 1화예정",
    ]);
  });

  it("leaves the episodes out, with no placeholder, while BAQL does not know a story's count", async () => {
    renderStory("/story/mini", {
      mini: {
        status: "loaded",
        now: NOW,
        stories: [{ uid: "4", title: "공지로 만든 미니 스토리", episodeCount: null, releasedAt: "2026-12-29T02:00:00.000Z" }],
      },
    });

    const name = await screen.findByText("공지로 만든 미니 스토리");
    expect(name.closest("div.grid")?.textContent).toBe("공지로 만든 미니 스토리예정2026/12/29");
  });

  it("tells an empty list from a failed one", async () => {
    renderStory("/story/mini", { mini: { status: "loaded", stories: [], now: NOW } });
    expect(await screen.findByText("등록된 미니 스토리가 없어요")).toBeTruthy();
    cleanup();
    renderStory("/story/mini", { mini: { status: "failed", now: NOW } });
    expect(await screen.findByText("미니 스토리를 불러오지 못했어요")).toBeTruthy();
    expect(screen.queryByText("등록된 미니 스토리가 없어요")).toBeNull();
  });
});

const groupStories = (recruited: [boolean | null, boolean | null, boolean | null]) => [
  {
    uid: "countermeasure",
    title: "대책위원회",
    episodeCount: 2,
    unlockStudentCount: 4,
    releasedAt: "2021-11-09T02:00:00.000Z",
    students: [
      { uid: "serika", name: "세리카", recruited: recruited[0] },
      { uid: "hoshino", name: "호시노", recruited: recruited[1] },
      { uid: "hoshino_swimsuit", name: "호시노(수영복)", recruited: recruited[2] },
    ],
  },
  {
    uid: "occult",
    title: "오컬트 연구회",
    episodeCount: 3,
    unlockStudentCount: 1,
    releasedAt: null,
    students: [{ uid: "kanoe", name: "카노에", recruited: recruited[0] === null ? null : true }],
  },
];

describe("group story screen", () => {
  it("shows the condition met or short by the recruited students, and greys out the others", async () => {
    renderStory("/story/group", {
      group: { status: "loaded", personalStatus: "loaded", stories: groupStories([false, true, true]), now: NOW },
    });

    expect(await screen.findByText("2명 부족")).toBeTruthy();
    expect(screen.getByText("조건 충족")).toBeTruthy();
    expect(screen.getByText("4명 이상 모집")).toBeTruthy();
    expect(screen.getByText("1명 이상 모집")).toBeTruthy();
    const unrecruited = screen.getByRole("img", { name: "세리카 (미모집)" });
    expect(unrecruited.getAttribute("class")).toContain("grayscale");
    expect(screen.getByRole("img", { name: "호시노(수영복)" }).getAttribute("class")).not.toContain("grayscale");
    expect(screen.queryByText("로그인하면 학생 모집 여부를 볼 수 있어요")).toBeNull();
    // An undated story shows 예정 alone.
    const occultRow = screen.getByText("오컬트 연구회").closest("div.grid");
    expect(occultRow?.textContent).toContain("1~3화예정해금 조건");
  });

  it("asks a signed-out Sensei to sign in, with no chip and the portraits in colour", async () => {
    renderStory("/story/group", {
      group: { status: "loaded", personalStatus: "signed-out", stories: groupStories([null, null, null]), now: NOW },
    });

    expect(await screen.findByText("로그인하면 학생 모집 여부를 볼 수 있어요")).toBeTruthy();
    expect(screen.getByRole("button", { name: "로그인" })).toBeTruthy();
    expect(screen.queryByText(/조건 충족|명 부족/)).toBeNull();
    expect(screen.getByRole("img", { name: "세리카" }).getAttribute("class")).not.toContain("grayscale");
  });

  it("names a failed read of the records, with no chip", async () => {
    renderStory("/story/group", {
      group: { status: "loaded", personalStatus: "failed", stories: groupStories([null, null, null]), now: NOW },
    });

    expect(await screen.findByText("내 기록을 불러오지 못했어요")).toBeTruthy();
    expect(screen.queryByText(/조건 충족|명 부족/)).toBeNull();
    expect(screen.queryByText("로그인하면 학생 모집 여부를 볼 수 있어요")).toBeNull();
  });

  it("shows the empty and failed lists", async () => {
    renderStory("/story/group", { group: { status: "loaded", personalStatus: "signed-out", stories: [], now: NOW } });
    expect(await screen.findByText("등록된 그룹 스토리가 없어요")).toBeTruthy();
    cleanup();
    renderStory("/story/group", { group: { status: "failed", now: NOW } });
    expect(await screen.findByText("그룹 스토리를 불러오지 못했어요")).toBeTruthy();
  });
});
