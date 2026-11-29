/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { cleanup, render, screen } from "@testing-library/react";
import type { LoaderFunctionArgs } from "react-router";
import { createRoutesStub } from "react-router";
import type { MainStoryVolume } from "~/models/main-story";
import { getKoreanMainStories } from "~/models/main-story.server";
import MainStoryPage, { loader } from "~/routes/mainstory";

jest.mock("~/components/features/layout", () => ({
  Page: ({ children }: { children?: unknown }) => children ?? null,
}));
jest.mock("~/models/main-story.server", () => ({ getKoreanMainStories: jest.fn() }));

const volumes: MainStoryVolume[] = [
  {
    uid: "volume-2-2",
    name: "에덴 조약 편",
    label: "Vol.2-2",
    season: 2,
    sortOrder: 1,
    chapters: [
      {
        uid: "chapter-2-2-1",
        name: "어느 장",
        chapterNumber: 1,
        parts: [
          {
            uid: "2-2-1-1",
            name: "확정 파트",
            episodeStart: 1,
            episodeEnd: 4,
            sortOrder: 1,
            koreanRelease: { kind: "confirmed", releasedAt: "2099-12-08T02:00:00.000Z" },
          },
          {
            uid: "2-2-1-2",
            name: "예상 파트",
            episodeStart: 5,
            episodeEnd: 8,
            sortOrder: 2,
            koreanRelease: { kind: "forecast", releasedAt: "2099-12-22T02:00:00.000Z" },
          },
        ],
      },
    ],
  },
];

afterEach(() => {
  cleanup();
  jest.clearAllMocks();
});

describe("/mainstory", () => {
  it("reads the parts with their Korean-server release dates", async () => {
    jest.mocked(getKoreanMainStories).mockResolvedValue(volumes);
    const ctx = {} as ExecutionContext;
    const env = {} as Env;

    await expect(
      loader({ context: { cloudflare: { env, ctx } } } as unknown as LoaderFunctionArgs),
    ).resolves.toEqual({ mainStories: volumes });
    expect(getKoreanMainStories).toHaveBeenCalledWith(env, { ctx });
  });

  it("shows a forecast release date the way it shows a confirmed one", async () => {
    const Stub = createRoutesStub([
      {
        path: "/mainstory",
        loader: () => ({ mainStories: volumes }),
        Component: MainStoryPage,
        HydrateFallback: () => null,
      },
    ]);
    render(<Stub initialEntries={["/mainstory"]} />);

    const confirmedRow = (await screen.findByText("확정 파트")).closest("div.flex.items-center.justify-between");
    const forecastRow = (await screen.findByText("예상 파트")).closest("div.flex.items-center.justify-between");
    expect(confirmedRow?.textContent).toContain("예정");
    expect(forecastRow?.textContent).toContain("예정");
    expect(confirmedRow?.textContent?.replace("확정 파트", "").replace("1-4", "")).toMatch(/2099/);
    expect(forecastRow?.textContent?.replace("예상 파트", "").replace("5-8", "")).toMatch(/2099/);
  });
});
