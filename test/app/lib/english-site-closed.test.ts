import { describe, expect, it, jest } from "@jest/globals";

jest.mock("~/lib/english-site", () => ({ isEnglishSiteOpen: () => false }));

import { languageAlternates } from "~/lib/seo";
import { siteLanguagesOf } from "~/lib/site-language";
import { createKoreanOnlyFlowResponse } from "~/lib/site-language-routing.server";

function respond(path: string, init?: RequestInit) {
  return createKoreanOnlyFlowResponse(new Request(`https://mollulog.net${path}`, init));
}

describe("the site while its English part is closed", () => {
  it.each([
    ["/en", "/"],
    ["/en/", "/"],
    ["/en/students?sort=name", "/students?sort=name"],
    ["/en/community", "/community"],
    ["/en/nope", "/nope"],
  ])("sends %s to its Korean address for now", (path, korean) => {
    const response = respond(path);

    expect(response?.status).toBe(302);
    expect(response?.headers.get("Location")).toBe(`https://mollulog.net${korean}`);
    expect(response?.headers.get("Cache-Control")).toBe("no-store");
  });

  it("makes a router that is open on an English page load the Korean document", () => {
    const response = respond("/en/students.data");

    expect(response?.headers.get("X-Remix-Redirect")).toBe("https://mollulog.net/students");
    expect(response?.headers.get("X-Remix-Reload-Document")).toBe("true");
  });

  it.each(["/", "/students", "/students.data", "/english"])("leaves the Korean address %s alone", (path) => {
    expect(respond(path)).toBeNull();
  });

  it("names no English address to search engines", () => {
    expect(siteLanguagesOf("/students")).toEqual(["ko"]);
    expect(languageAlternates("/students")).toEqual([]);
  });
});
