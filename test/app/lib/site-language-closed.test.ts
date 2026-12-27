import { describe, expect, it, jest } from "@jest/globals";

jest.mock("~/lib/japanese-site", () => ({ isJapaneseSiteOpen: () => false }));

import { languageAlternates } from "~/lib/seo";
import { openSiteLanguages, siteLanguageOfTag, siteLanguagesOf } from "~/lib/site-language";
import { createClosedJapaneseSiteResponse } from "~/lib/site-language-routing.server";

const respond = (path: string, method = "GET") =>
  createClosedJapaneseSiteResponse(new Request(`https://mollulog.net${path}`, { method }));

describe("the site while its Japanese part is closed", () => {
  it("names no Japanese address", () => {
    expect(openSiteLanguages()).toEqual(["ko", "en"]);
    expect(siteLanguagesOf("/students")).toEqual(["ko", "en"]);
    expect(languageAlternates("/students").map(({ hrefLang }) => hrefLang)).toEqual(["ko", "en", "x-default"]);
    expect(siteLanguageOfTag("ja-JP")).toBe("en");
  });

  it.each([
    ["/ja", "https://mollulog.net/"],
    ["/ja/students?q=a", "https://mollulog.net/students?q=a"],
    ["/ja/events/e1/shop", "https://mollulog.net/events/e1/shop"],
  ])("sends %s to %s", (path, address) => {
    const response = respond(path);
    expect(response?.status).toBe(302);
    expect(response?.headers.get("Location")).toBe(address);
  });

  it("sends a data request to the Korean page as a new document", () => {
    const response = respond("/ja/students.data?q=a&_routes=routes%2Fstudents");
    expect(response?.status).toBe(204);
    expect(response?.headers.get("X-Remix-Redirect")).toMatch(/^https:\/\/mollulog\.net\/students\?q=a/);
    expect(response?.headers.get("X-Remix-Reload-Document")).toBe("true");
  });

  it("leaves every other request to the site", () => {
    for (const path of ["/", "/students", "/en", "/en/students", "/japan"]) expect(respond(path)).toBeNull();
    expect(respond("/ja/students", "POST")).toBeNull();
  });
});
