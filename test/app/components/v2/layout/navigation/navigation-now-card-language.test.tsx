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

function show(language: SiteLanguage) {
  return render(
    
      <SiteLanguageProvider value={language}>
        <NavigationNowCardView card={card} timeZone="Asia/Seoul" />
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

  it("adds no mark on the Korean page", () => {
    const { container } = show("ko");
    expect(container.querySelector("[lang]")).toBeNull();
  });
});
