/**
 * @jest-environment jsdom
 */
import "./layout-test-polyfills";
import { beforeEach, describe, expect, it } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { Page } from "~/components/features/layout";
import { Title } from "~/components/primitives";
import { PageAsideHeader, PageHeader, V2Page } from "~/components/v2/layout";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { MarkdownContent } from "~/components/v2/primitives/MarkdownContent";
import { SiteLanguageProvider, UntranslatedPageProvider, useAddressLanguage } from "~/contexts/SiteLanguageContext";
import { installLayoutTestEnv } from "./layout-test-env";

const NOTICE = "This page isn't available in English yet.";

beforeEach(() => installLayoutTestEnv());

// The root gives a page without English this pair: Korean text under an English address.
function renderAt(sitePath: string | null, children: ReactNode) {
  return render(
    <MemoryRouter>
      <SiteLanguageProvider value="ko">
        <UntranslatedPageProvider value={sitePath === null ? null : { addressLanguage: "en", sitePath }}>
          {children}
        </UntranslatedPageProvider>
      </SiteLanguageProvider>
    </MemoryRouter>,
  );
}

const headings: [string, ReactNode][] = [
  ["PageHeader", <V2Page key="a" width="wide"><PageHeader title="피드" description="설명" /></V2Page>],
  ["PageAsideHeader", <PageAsideHeader key="b" title="피드" />],
  ["Page", <Page key="c" title="피드">본문</Page>],
  ["Title", <Title key="d" text="피드" />],
];

describe("a page without English", () => {
  it.each(headings)("shows the English title and the notice in %s", (_name, heading) => {
    renderAt("/community", heading);

    const title = screen.getByRole("heading", { level: 1 });
    expect(title.textContent).toBe("Feed");
    expect(title.querySelector("[lang=en]")).not.toBeNull();
    const notice = screen.getByText(NOTICE);
    expect(notice.closest("[lang=en]")?.getAttribute("data-untranslated-notice")).toBe("title");
  });

  it.each(headings)("leaves %s alone on every other page", (_name, heading) => {
    renderAt(null, heading);

    expect(screen.getByRole("heading", { level: 1 }).innerHTML).toBe("피드");
    expect(screen.queryByText(NOTICE)).toBeNull();
  });

  it("keeps the Korean title of content", () => {
    const { unmount } = renderAt("/events/some-event", <PageAsideHeader title="이벤트" />);
    expect(screen.getByRole("heading").textContent).toBe("이벤트");
    unmount();

    // A theme opens on the path of its menu.
    renderAt("/furniture", <PageAsideHeader title="해변 테마" />);
    expect(screen.getByRole("heading").textContent).toBe("해변 테마");
  });

  it("links stored content to the English address of the site", () => {
    const { container } = renderAt("/news", <MarkdownContent html={'<p><a href="/raids">레이드</a></p>'} headingLevel={2} />);
    expect(container.querySelector("a")?.getAttribute("href")).toBe("/en/raids");
  });

  it("tells the language of the address apart from the language of the text", () => {
    const Probe = () => <span>{useAddressLanguage()}</span>;
    const { unmount } = renderAt("/raids", <Probe />);
    expect(screen.getByText("en")).toBeTruthy();
    unmount();
    renderAt(null, <Probe />);
    expect(screen.getByText("ko")).toBeTruthy();
  });
});

describe("the browser tab title of a page", () => {
  const titleAt = (pathname: string, language: "ko" | "en", subject?: string) =>
    pageDocumentTitle(
      "한국어 제목 | 몰루로그",
      { location: { pathname }, matches: [{ id: "root", loaderData: { language } }] } as never,
      subject,
    );

  it.each([
    ["/community", "피드"],
    ["/data-history", "데이터 변경 이력"],
    ["/connect/import/some-draft", "가져온 데이터 검토"],
    ["/edit/passkey/some-key", "Passkey 관리"],
    ["/@sensei/raids/new", "기록 추가"],
  ])("is the English heading of %s", (pathname, heading) => {
    renderAt(pathname, <PageAsideHeader title={heading} />);
    const shown = screen.getByRole("heading").textContent;

    expect(shown).not.toBe(heading);
    expect(titleAt(pathname, "en")).toBe(`${shown} | MolluLog`);
  });

  it("names the screens of a user after the username", () => {
    expect(titleAt("/@sensei/pickups", "en", "@sensei")).toBe("@sensei - Recruitment History | MolluLog");
    expect(titleAt("/%40sensei/raids", "en", "@sensei")).toBe("@sensei - Total / Grand Assault Records | MolluLog");
  });

  it("does not repeat the site name", () => {
    expect(titleAt("/developers/docs", "en")).toBe("MolluLog Developer Center");
  });

  it.each([
    ["/futures", "ko"],
    ["/terms", "en"],
    ["/events/some-event", "en"],
  ] as const)("stays as it is on %s in %s", (pathname, language) => {
    expect(titleAt(pathname, language)).toBe("한국어 제목 | 몰루로그");
  });
});
