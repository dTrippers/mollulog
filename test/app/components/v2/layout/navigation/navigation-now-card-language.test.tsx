/** @jest-environment jsdom */
import { describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { NavigationNowCardView } from "~/components/v2/layout/navigation/NavigationNowCard";
import { SiteLanguageProvider } from "~/contexts/SiteLanguageContext";
import type { NavigationNowCard } from "~/domain/navigation-now-card";
import type { SiteLanguage } from "~/lib/site-language";

jest.mock("react-router", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  return {
    Link: ({ to, prefetch: _prefetch, children, ...props }: { to: string; prefetch?: string; children: ReactNode }) =>
      React.createElement("a", { ...props, href: to }, children),
  };
});

const card: NavigationNowCard = {
  now: "2026-12-22T03:00:00.000Z",
  event: {
    status: "success",
    data: {
      uid: "event-a",
      name: "여름 하늘의 프로미스\n부제목",
      imageUrl: null,
      imageBlurhash: null,
      contentType: "event",
      runType: "first",
      startAt: "2026-12-20T02:00:00.000Z",
      endAt: "2026-12-30T02:00:00.000Z",
      ongoing: true,
    },
  },
  raid: { status: "success", data: null },
};

function show(language: SiteLanguage, shown: NavigationNowCard = card) {
  return render(
    
      <SiteLanguageProvider value={language}>
        <NavigationNowCardView card={shown} timeZone="Asia/Seoul" />
      </SiteLanguageProvider>
    ,
  );
}

describe("language of the names on the navigation's now card", () => {
  it("marks a Korean event name on an English page", () => {
    show("en");
    expect(screen.getByText("여름 하늘의 프로미스").getAttribute("lang")).toBe("ko");
    expect(screen.getByText("부제목").getAttribute("lang")).toBe("ko");
  });

  it("shows the raid boss in English on an English page, marked when only a Japanese name exists", () => {
    const withRaid = (translatedBossName: string | { value: string; language: "ja" }): NavigationNowCard => ({
      ...card,
      raid: {
        status: "success",
        data: {
          raidType: "total_assault",
          seasonIndex: 89,
          bossUid: "boss",
          bossName: "비나",
          translatedBossName,
          startAt: "2026-12-20T02:00:00.000Z",
          endAt: "2026-12-27T02:00:00.000Z",
          ongoing: true,
        },
      },
    });

    const translation = show("en", withRaid("Binah"));
    expect(screen.getByText("Binah").getAttribute("lang")).toBeNull();
    translation.unmount();

    const japanese = show("en", withRaid({ value: "悪夢急行", language: "ja" }));
    expect(screen.getByText("悪夢急行").getAttribute("lang")).toBe("ja");
    japanese.unmount();

    show("ko", withRaid("Binah"));
    expect(screen.getByText("비나").getAttribute("lang")).toBeNull();
  });

  it("adds no mark on the Korean page", () => {
    const { container } = show("ko");
    expect(container.querySelector("[lang]")).toBeNull();
  });
});
