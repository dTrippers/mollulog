import { describe, expect, it, jest } from "@jest/globals";

jest.mock("~/lib/english-site", () => ({ isEnglishSiteOpen: () => false }));

import { languageAlternates } from "~/lib/seo";
import { siteLanguagesOf } from "~/lib/site-language";
import { createClosedEnglishSiteResponse } from "~/lib/site-language-routing.server";

function respond(path: string, init?: RequestInit) {
  return createClosedEnglishSiteResponse(new Request(`https://mollulog.net${path}`, init));
}

describe("the site while its English part is closed", () => {
  it.each([
    ["/en", "/"],
    ["/en/", "/"],
    ["/en/students?sort=name", "/students?sort=name"],
    ["/en/community", "/community"],
    ["/en/nope", "/nope"],
    ["/en/oauth/authorize?client_id=a&state=b", "/oauth/authorize?client_id=a&state=b"],
  ])("sends %s to its Korean address for now", (path, korean) => {
    const response = respond(path);

    expect(response?.status).toBe(302);
    expect(response?.headers.get("Location")).toBe(`https://mollulog.net${korean}`);
    expect(response?.headers.get("Cache-Control")).toBe("no-store");
  });

  it.each([
    ["/en/_.data", "/"],
    ["/en/students.data", "/students"],
    ["/en/students.data?sort=name&_routes=root%2Croutes%2Fstudents", "/students?sort=name"],
  ])("makes a router that is open on an English page load the Korean document for %s", (path, korean) => {
    const response = respond(path);

    expect(response?.status).toBe(204);
    // An absolute address, because the router would put its basename before a path.
    expect(response?.headers.get("X-Remix-Redirect")).toBe(`https://mollulog.net${korean}`);
    expect(response?.headers.get("X-Remix-Status")).toBe("302");
    expect(response?.headers.get("X-Remix-Reload-Document")).toBe("true");
  });

  it("runs a submission where it was sent", () => {
    expect(respond("/en/contact", { method: "POST" })).toBeNull();
  });

  it.each(["/", "/students", "/students.data", "/english"])("leaves the Korean address %s alone", (path) => {
    expect(respond(path)).toBeNull();
  });

  it("names no English address to search engines", () => {
    expect(siteLanguagesOf("/students")).toEqual(["ko"]);
    expect(languageAlternates("/students")).toEqual([]);
  });
});
