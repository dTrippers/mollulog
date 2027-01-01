/** @jest-environment jsdom */
import "../layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

jest.mock("~/lib/preference-submission.client", () => ({ submitPreference: jest.fn() }));

import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { type ReactNode, StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { createMemoryRouter, RouterProvider } from "react-router";
import NavigationBar from "~/components/v2/layout/navigation/NavigationBar";
import { useSiteLanguageChoice } from "~/components/v2/layout/navigation/use-site-language-choice";
import { HaloModeProvider } from "~/contexts/HaloModeContext";
import { SiteLanguageProvider } from "~/contexts/SiteLanguageContext";
import { submitPreference } from "~/lib/preference-submission.client";
import type { SiteLanguage } from "~/lib/site-language";

const mockSubmitPreference = submitPreference as unknown as jest.Mock<(preference: unknown) => Promise<unknown>>;
const HINT_TEXT = "View this site in English";
const NOTICE_TITLE = "Some features aren't translated yet";
const CHOSEN_TRANSLATION_KEY = "mollulog:chosen-translation";

function setBrowserLanguages(languages: string[]) {
  Object.defineProperty(navigator, "languages", { configurable: true, value: languages });
}

type Options = {
  username?: string | null;
  language?: SiteLanguage;
  settled?: boolean;
  address?: string;
  setDarkMode?: (fn: (previous: boolean) => boolean) => void;
  setHaloMode?: (haloMode: boolean) => void;
};

function navigation({
  username = null,
  language = "ko",
  settled = false,
  address = "/students?q=1&sort=name",
  setDarkMode = () => undefined,
  setHaloMode = () => undefined,
}: Options = {}) {
  const element = (
    <HaloModeProvider value={{ haloMode: false, setHaloMode }}>
      <NavigationBar
        currentUsername={username}
        isAdmin={false}
        canUseChat={false}
        canUseTimelineExtractor={false}
        currentProfileStudentId={null}
        favoriteNavigationIds={[]}
        mobileNavigationIds={["feed", "students"]}
        darkMode={false}
        setDarkMode={setDarkMode}
        upcomingEvent={null}
        hasRecentNews={false}
        hasOngoingRaid={false}
        hasUnconsumedCoupons={false}
        hasUnreadFeedbackReplies={false}
        unreadNotificationCount={0}
        menuBadgeOverrides={{}}
        nowCard={{
          now: "2026-12-22T03:00:00.000Z",
          event: { status: "success", data: null },
          raid: { status: "success", data: null },
        }}
        displayTimeZone="Asia/Seoul"
        siteBanner={null}
        onDismissSiteBanner={() => undefined}
        siteLanguageSettled={settled}
      />
    </HaloModeProvider>
  );
  const router = createMemoryRouter([{ path: "*", element }], { initialEntries: [address] });
  return (
    <SiteLanguageProvider value={language}>
      <RouterProvider router={router} />
    </SiteLanguageProvider>
  );
}

function openSettings(placement: "expanded" | "rail" | "mobile", label = "설정") {
  const root = document.querySelector<HTMLElement>(`[data-settings-placement="${placement}"]`);
  if (!root) throw new Error(`No settings button in ${placement}`);
  fireEvent.click(within(root).getByRole("button", { name: label }));
  return within(root).getByRole("dialog", { name: label });
}

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
  });
  setBrowserLanguages(["ko-KR", "en"]);
  mockSubmitPreference.mockReset();
  mockSubmitPreference.mockResolvedValue({ ok: true });
});

afterEach(() => {
  jest.useRealTimers();
});

describe("navigation settings popover", () => {
  it.each([null, "sensei"])("has one settings button per navigation layout for the account %s", (username) => {
    render(navigation({ username }));

    expect(screen.getAllByRole("button", { name: "설정" })).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /헤일로 모드|다크 모드로/ })).toBeNull();
  });

  it("is the last button of the mobile header", () => {
    render(navigation({ username: "sensei" }));
    const headerButtons = [...document.querySelectorAll('[data-v2-fixed-bar="top"] button')];

    expect(headerButtons.at(-1)?.getAttribute("aria-label")).toBe("설정");
  });

  it.each(["expanded", "rail", "mobile"] as const)("switches both modes and saves them in the %s layout", (placement) => {
    const setDarkMode = jest.fn();
    const setHaloMode = jest.fn();
    render(navigation({ setDarkMode, setHaloMode }));
    const dialog = openSettings(placement);

    fireEvent.click(within(dialog).getByRole("switch", { name: "다크 모드" }));
    fireEvent.click(within(dialog).getByRole("switch", { name: "헤일로 모드" }));

    expect(setDarkMode).toHaveBeenCalledTimes(1);
    expect(setHaloMode).toHaveBeenCalledWith(true);
    expect(mockSubmitPreference.mock.calls).toEqual([[{ darkMode: true }], [{ haloMode: true }]]);
  });

  it("closes the account popover when it opens, and closes on Escape with focus back on its button", () => {
    render(navigation({ username: "sensei" }));
    const account = document.querySelector<HTMLElement>('[data-account-variant="expanded"]');
    if (!account) throw new Error("No account button");
    fireEvent.click(within(account).getByRole("button", { name: "계정 sensei" }));
    expect(screen.getByRole("dialog", { name: "계정 메뉴" }).textContent).not.toContain("모드");

    openSettings("expanded");
    expect(screen.queryByRole("dialog", { name: "계정 메뉴" })).toBeNull();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "설정" })).toBeNull();
    expect(document.activeElement?.closest("[data-settings-placement]")).toBeTruthy();
  });

  it("links to the same page in each language and keeps the query string", () => {
    render(navigation());
    const links = within(openSettings("expanded")).getAllByRole("link");

    expect(
      links.map((link) => ["href", "lang", "hreflang", "aria-current"].map((name) => link.getAttribute(name))),
    ).toEqual([
      ["/students?q=1&sort=name", "ko", "ko", "page"],
      ["/en/students?q=1&sort=name", "en", "en", null],
      ["/ja/students?q=1&sort=name", "ja", "ja", null],
    ]);
    expect(links.map((link) => link.textContent)).toEqual(["한국어", "English", "日本語"]);
  });

  it("marks English as current on an English page", () => {
    render(navigation({ language: "en" }));
    const dialog = openSettings("mobile", "Settings");

    expect(within(dialog).getByRole("link", { name: "English" }).getAttribute("aria-current")).toBe("page");
    expect(within(dialog).getByRole("link", { name: "한국어" }).getAttribute("href")).toBe("/students?q=1&sort=name");
  });
});

describe("language hint", () => {
  it("is offered on a Korean page to a browser whose first language is not Korean", () => {
    setBrowserLanguages(["zh-TW", "ko"]);
    render(navigation());

    // One for the desktop layout and one for the mobile header; CSS shows one of them.
    const hints = screen.getAllByText(HINT_TEXT);
    expect(hints).toHaveLength(2);
    expect(hints[0].closest("[lang]")?.getAttribute("lang")).toBe("en");
    expect(screen.getAllByRole("link", { name: "Switch" })[0].getAttribute("href")).toBe(
      "/en/students?q=1&sort=name",
    );
  });

  it("is offered in Japanese to a Japanese browser", () => {
    setBrowserLanguages(["ja-JP", "ko"]);
    render(navigation());

    const hints = screen.getAllByText("このサイトを日本語で見る");
    expect(hints).toHaveLength(2);
    expect(hints[0].closest("[lang]")?.getAttribute("lang")).toBe("ja");
    expect(screen.queryByText(HINT_TEXT)).toBeNull();
    expect(screen.getAllByRole("link", { name: "切り替え" })[0].getAttribute("href")).toBe(
      "/ja/students?q=1&sort=name",
    );
  });

  it.each([
    ["the browser prefers Korean", ["ko-KR", "en-US"], {}],
    ["the browser prefers Korean without a region", ["ko"], {}],
    ["the visitor settled the language before", ["en-US"], { settled: true }],
    ["the page is English", ["en-US"], { language: "en" as const }],
  ])("is not offered when %s", (_name, languages, options) => {
    setBrowserLanguages(languages);
    render(navigation(options));

    expect(screen.queryByText(HINT_TEXT)).toBeNull();
  });

  it("is not part of the server's HTML", () => {
    setBrowserLanguages(["en-US"]);

    expect(renderToString(navigation())).not.toContain(HINT_TEXT);
  });

  it("ends for good when it is closed", () => {
    setBrowserLanguages(["en-US"]);
    render(navigation());

    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[0]);

    expect(screen.queryByText(HINT_TEXT)).toBeNull();
    expect(mockSubmitPreference).toHaveBeenCalledWith({ siteLanguageSettled: true, siteLanguage: "ko" });
  });

  it("gives way to the open mobile search", () => {
    setBrowserLanguages(["en-US"]);
    render(navigation());

    fireEvent.click(within(document.querySelector("header") as HTMLElement).getByRole("button", { name: "검색 열기" }));

    expect(screen.getAllByText(HINT_TEXT)).toHaveLength(1);
  });
});

describe("language switch from the hint", () => {
  const layoutOnScreen = (placement: string) =>
    jest.spyOn(Element.prototype, "getClientRects").mockImplementation(function (this: Element) {
      return (this.getAttribute("data-settings-placement") === placement ? [{}] : []) as unknown as DOMRectList;
    });

  afterEach(() => {
    jest.restoreAllMocks();
    window.localStorage.clear();
  });

  it.each(["expanded", "rail", "mobile"])("opens the settings of the %s layout and marks English there", async (placement) => {
    jest.useFakeTimers();
    layoutOnScreen(placement);
    setBrowserLanguages(["en-US"]);
    render(navigation());

    fireEvent.click(screen.getAllByRole("link", { name: "Switch" })[0]);

    const dialog = screen.getByRole("dialog", { name: "설정" });
    expect(dialog.closest("[data-settings-placement]")?.getAttribute("data-settings-placement")).toBe(placement);
    expect(screen.queryByText(HINT_TEXT)).toBeNull();
    const marked = () =>
      within(dialog)
        .getAllByRole("link")
        .filter((link) => link.className.includes("font-semibold"))
        .map((link) => link.textContent);
    expect(marked()).toEqual(["한국어"]);
    await act(async () => { jest.advanceTimersByTime(500); });
    expect(marked()).toEqual(["English"]);
  });

  it.each(["expanded", "rail", "mobile"])("shows the notice, then the settings of the %s layout, once", (placement) => {
    jest.useFakeTimers();
    layoutOnScreen(placement);
    window.localStorage.setItem(CHOSEN_TRANSLATION_KEY, "hint");
    const first = render(<StrictMode>{navigation({ language: "en", settled: true })}</StrictMode>);
    expect(screen.queryByRole("dialog", { name: "Settings" })).toBeNull();

    fireEvent.click(within(screen.getByRole("dialog", { name: NOTICE_TITLE })).getByRole("button", { name: "Got it" }));
    const dialog = document.querySelector('[role="dialog"][aria-label="Settings"]');
    expect(dialog?.closest("[data-settings-placement]")?.getAttribute("data-settings-placement")).toBe(placement);

    act(() => { jest.runOnlyPendingTimers(); });
    first.unmount();
    render(navigation({ language: "en", settled: true }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("notice after English is chosen in the settings", () => {
  afterEach(() => window.localStorage.clear());

  it("opens on the English page and leaves the settings closed", () => {
    window.localStorage.setItem(CHOSEN_TRANSLATION_KEY, "settings");
    render(navigation({ language: "en", settled: true }));

    fireEvent.click(within(screen.getByRole("dialog", { name: NOTICE_TITLE })).getByRole("button", { name: "Got it" }));
    expect(screen.queryByText(NOTICE_TITLE)).toBeNull();
    expect(document.querySelector('[role="dialog"][aria-label="Settings"]')).toBeNull();
  });

  it("does not open on a Korean page or without a choice", () => {
    const translation = render(navigation({ language: "en", settled: true }));
    expect(screen.queryByRole("dialog")).toBeNull();
    translation.unmount();

    window.localStorage.setItem(CHOSEN_TRANSLATION_KEY, "settings");
    render(navigation({ settled: true }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("useSiteLanguageChoice", () => {
  afterEach(() => window.localStorage.clear());

  const showSettings = jest.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SiteLanguageProvider value="ko">{children}</SiteLanguageProvider>
  );
  const linkClick = (over: Record<string, unknown> = {}) => ({
    preventDefault: jest.fn(),
    currentTarget: { href: "https://mollulog.net/en/students" },
    ...over,
  });

  it("opens the address only after the choice is saved, so the next page does not offer the hint again", async () => {
    let finishSave: () => void = () => undefined;
    const submit = jest.fn((_preference: unknown) => new Promise<void>((resolve) => { finishSave = resolve; }));
    const openAddress = jest.fn();
    const { result } = renderHook(() => useSiteLanguageChoice(false, showSettings, { submit, openAddress }), { wrapper });
    const event = linkClick();

    act(() => result.current.handleLanguageLinkClick(event as never));
    await act(async () => undefined);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(submit).toHaveBeenCalledWith({ siteLanguageSettled: true, siteLanguage: "en" });
    expect(openAddress).not.toHaveBeenCalled();

    await act(async () => finishSave());
    expect(openAddress).toHaveBeenCalledWith("https://mollulog.net/en/students");
    expect(window.localStorage.getItem(CHOSEN_TRANSLATION_KEY)).toBe("settings");
    window.localStorage.clear();
  });

  it("shows the settings before a switch from the hint opens the address", async () => {
    jest.useFakeTimers();
    const openAddress = jest.fn();
    const show = jest.fn();
    const { result } = renderHook(
      () => useSiteLanguageChoice(false, show, { submit: () => Promise.resolve(), openAddress }),
      { wrapper },
    );

    await act(async () => result.current.handleHintSwitch(linkClick() as never));
    expect(show).toHaveBeenCalledTimes(1);
    expect(result.current.switchingTo).toBeNull();
    await act(async () => { jest.advanceTimersByTime(500); });
    expect(result.current.switchingTo).toBe("en");
    expect(openAddress).not.toHaveBeenCalled();
    await act(async () => { jest.advanceTimersByTime(500); });
    expect(openAddress).toHaveBeenCalledWith("https://mollulog.net/en/students");
    expect(window.localStorage.getItem(CHOSEN_TRANSLATION_KEY)).toBe("hint");
    window.localStorage.clear();

    const newTab = linkClick({ metaKey: true });
    await act(async () => result.current.handleHintSwitch(newTab as never));
    expect(newTab.preventDefault).not.toHaveBeenCalled();
    expect(show).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(CHOSEN_TRANSLATION_KEY)).toBe("hint");
    window.localStorage.clear();
  });

  it("still opens the address when the save fails or hangs", async () => {
    jest.useFakeTimers();
    const openAddress = jest.fn();
    const failing = renderHook(
      () => useSiteLanguageChoice(false, showSettings, { submit: () => Promise.reject(new Error("offline")), openAddress }),
      { wrapper },
    );
    await act(async () => failing.result.current.handleLanguageLinkClick(linkClick() as never));
    expect(openAddress).toHaveBeenCalledTimes(1);

    const hanging = renderHook(
      () => useSiteLanguageChoice(false, showSettings, { submit: () => new Promise(() => undefined), openAddress }),
      { wrapper },
    );
    await act(async () => hanging.result.current.handleLanguageLinkClick(linkClick() as never));
    expect(openAddress).toHaveBeenCalledTimes(1);
    await act(async () => { jest.advanceTimersByTime(1000); });
    expect(openAddress).toHaveBeenCalledTimes(2);
  });

  it("leaves the link to the browser for a new tab and for the current language once it is settled", () => {
    const submit = jest.fn((_preference: unknown) => Promise.resolve());
    const { result } = renderHook(() => useSiteLanguageChoice(false, showSettings, { submit }), { wrapper });
    const newTab = linkClick({ metaKey: true });
    act(() => result.current.handleLanguageLinkClick(newTab as never));
    expect(newTab.preventDefault).not.toHaveBeenCalled();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(CHOSEN_TRANSLATION_KEY)).toBe("settings");
    window.localStorage.clear();

    const current = linkClick({ currentTarget: { href: "https://mollulog.net/students" } });
    act(() => result.current.handleLanguageLinkClick(current as never));
    expect(current.preventDefault).not.toHaveBeenCalled();
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it("saves a language chosen after the first choice", () => {
    const submit = jest.fn((_preference: unknown) => Promise.resolve());
    const { result } = renderHook(() => useSiteLanguageChoice(true, showSettings, { submit, openAddress: jest.fn() }), { wrapper });

    act(() => result.current.handleLanguageLinkClick(linkClick() as never));
    expect(submit).toHaveBeenCalledWith({ siteLanguageSettled: true, siteLanguage: "en" });
  });
});
