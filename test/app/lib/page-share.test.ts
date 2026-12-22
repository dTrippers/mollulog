import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import {
  dropSearchParams,
  hideAlways,
  hideOnGrowthViewOthersCannotOpen,
  hideOnOwnerOnlyTimeline,
  hideOnPrivateProfile,
  isPageShareHidden,
  type PageShareRule,
  resolvePageShareUrl,
} from "~/lib/page-share";
import { sharePage } from "~/lib/page-share.client";

type ShareFn = (data: ShareData) => Promise<void>;
type WriteTextFn = (text: string) => Promise<void>;

function setNavigator(value: { share?: jest.MockedFunction<ShareFn>; clipboard?: { writeText: WriteTextFn } }) {
  Object.defineProperty(globalThis, "navigator", { configurable: true, value });
}

function setDocument(value: unknown) {
  Object.defineProperty(globalThis, "document", { configurable: true, value });
}

const originalNavigator = (globalThis as { navigator?: unknown }).navigator;
const originalDocument = (globalThis as { document?: unknown }).document;

function fakeDocument(execCommandResult: boolean) {
  const textarea = { value: "", setAttribute: jest.fn(), style: {}, select: jest.fn(), remove: jest.fn() };
  const execCommand = jest.fn((_command: string) => execCommandResult);
  setDocument({ createElement: jest.fn(() => textarea), body: { appendChild: jest.fn() }, execCommand });
  return { textarea, execCommand };
}

afterEach(() => {
  for (const [key, value] of [
    ["navigator", originalNavigator],
    ["document", originalDocument],
  ] as const) {
    if (value === undefined) {
      delete (globalThis as Record<string, unknown>)[key];
    } else {
      Object.defineProperty(globalThis, key, { configurable: true, value });
    }
  }
});

describe("sharePage", () => {
  const payload = { title: "학생 목록 | 몰루로그", url: "https://mollulog.test/students?q=1#top" };
  let writeText: jest.MockedFunction<WriteTextFn>;

  beforeEach(() => {
    writeText = jest.fn<WriteTextFn>().mockResolvedValue(undefined);
  });

  it("shares the title and URL through Web Share", async () => {
    const share = jest.fn<ShareFn>().mockResolvedValue(undefined);
    setNavigator({ share, clipboard: { writeText } });

    await expect(sharePage(payload)).resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith({ title: payload.title, url: payload.url });
    expect(writeText).not.toHaveBeenCalled();
  });

  it("does nothing more when the share sheet is cancelled", async () => {
    const share = jest.fn<ShareFn>().mockRejectedValue(Object.assign(new Error("cancelled"), { name: "AbortError" }));
    setNavigator({ share, clipboard: { writeText } });

    await expect(sharePage(payload)).resolves.toBe("cancelled");
    expect(writeText).not.toHaveBeenCalled();
  });

  it("copies the URL when Web Share fails with another error", async () => {
    const share = jest
      .fn<ShareFn>()
      .mockRejectedValue(Object.assign(new Error("not allowed"), { name: "NotAllowedError" }));
    setNavigator({ share, clipboard: { writeText } });

    await expect(sharePage(payload)).resolves.toBe("copied");
    expect(writeText).toHaveBeenCalledWith(payload.url);
  });

  it("copies the URL when Web Share is unavailable", async () => {
    setNavigator({ clipboard: { writeText } });

    await expect(sharePage(payload)).resolves.toBe("copied");
    expect(writeText).toHaveBeenCalledWith(payload.url);
  });

  it("falls back to a selected textarea when the Clipboard API is blocked", async () => {
    writeText.mockRejectedValue(new Error("blocked"));
    setNavigator({ clipboard: { writeText } });
    const { textarea, execCommand } = fakeDocument(true);

    await expect(sharePage(payload)).resolves.toBe("copied");
    expect(textarea.value).toBe(payload.url);
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(textarea.remove).toHaveBeenCalled();
  });

  it("reports a failed copy when neither copy path works", async () => {
    writeText.mockRejectedValue(new Error("blocked"));
    setNavigator({ clipboard: { writeText } });
    const { textarea } = fakeDocument(false);

    await expect(sharePage(payload)).resolves.toBe("copy_failed");
    expect(textarea.remove).toHaveBeenCalled();
  });
});

function params(search = "") {
  return new URLSearchParams(search);
}

function match(rule: PageShareRule, data: unknown = null) {
  return { handle: { pageShare: rule }, data };
}

describe("isPageShareHidden", () => {
  it("shows the button on routes without a rule", () => {
    expect(
      isPageShareHidden(
        [
          { handle: undefined, data: {} },
          { handle: { v2Width: "reading" }, data: {} },
        ],
        params(),
      ),
    ).toBe(false);
  });

  it("follows the profile visibility on every route under a profile", () => {
    const profile = (profileVisibility: string) => match(hideOnPrivateProfile, { profileVisibility });
    expect(isPageShareHidden([profile("public"), { handle: undefined, data: {} }], params())).toBe(false);
    expect(isPageShareHidden([profile("private"), { handle: undefined, data: {} }], params())).toBe(true);
    // A profile that failed to load (a private profile a visitor opened) has no data to hide by.
    expect(isPageShareHidden([match(hideOnPrivateProfile, undefined)], params())).toBe(false);
  });

  it("hides the growth view only where others cannot open it", () => {
    const students = (view: string, profileVisibility: string, growthVisibility: boolean) =>
      match(hideOnGrowthViewOthersCannotOpen, { view, profileVisibility, growthVisibility });
    expect(isPageShareHidden([students("growth", "public", true)], params("view=growth"))).toBe(false);
    expect(isPageShareHidden([students("growth", "public", false)], params("view=growth"))).toBe(true);
    expect(isPageShareHidden([students("growth", "private", true)], params("view=growth"))).toBe(true);
    expect(isPageShareHidden([students("summary", "public", false)], params())).toBe(false);
  });

  it("hides sign-in pages whatever the data and query", () => {
    expect(isPageShareHidden([match(hideAlways)], params())).toBe(true);
    expect(isPageShareHidden([match(hideAlways), { handle: undefined, data: {} }], params("c=uid"))).toBe(true);
  });

  it("hides a timeline only its author can open", () => {
    const timeline = (timelineVisibility: string, authorProfileVisibility: string | null) =>
      match(hideOnOwnerOnlyTimeline, { timelineVisibility, authorProfileVisibility });
    expect(isPageShareHidden([timeline("public", "public")], params())).toBe(false);
    expect(isPageShareHidden([timeline("unlisted", "public")], params())).toBe(false);
    // The demo timeline has no author.
    expect(isPageShareHidden([timeline("public", null)], params())).toBe(false);
    expect(isPageShareHidden([timeline("private", "public")], params())).toBe(true);
    expect(isPageShareHidden([timeline("public", "private")], params())).toBe(true);
    expect(isPageShareHidden([timeline("unlisted", "private")], params())).toBe(true);
  });
});

describe("resolvePageShareUrl", () => {
  it("keeps the path, query and hash of the current address", () => {
    const href = "https://mollulog.test/students?q=%ED%98%B8%EC%8B%9C%EB%85%B8#list";
    expect(resolvePageShareUrl([{ handle: undefined, data: null }], href)).toBe(href);
  });

  it("drops the security campaign's ref and from parameters", () => {
    const rule = match(dropSearchParams(["ref", "from"]));
    expect(
      resolvePageShareUrl([rule], "https://mollulog.test/security-campaign?ref=abc&from=site-banner&x=1#incident"),
    ).toBe("https://mollulog.test/security-campaign?x=1#incident");
    expect(resolvePageShareUrl([rule], "https://mollulog.test/security-campaign?ref=abc")).toBe(
      "https://mollulog.test/security-campaign",
    );
  });
});
