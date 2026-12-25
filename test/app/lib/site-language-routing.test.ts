import { describe, expect, it } from "@jest/globals";
import { createKoreanOnlyFlowResponse, createTrailingSlashResponse } from "~/lib/site-language-routing.server";

function respond(path: string, init?: RequestInit) {
  return createKoreanOnlyFlowResponse(new Request(`https://mollulog.net${path}`, init));
}

describe("the English address of a flow that only runs in Korean", () => {
  it.each([
    ["/en/oauth/authorize", "/oauth/authorize"],
    ["/en/oauth/authorize/", "/oauth/authorize/"],
    ["/en/oauth/authorize?client_id=a&state=b", "/oauth/authorize?client_id=a&state=b"],
  ])("sends the document %s to its Korean address", (path, korean) => {
    const response = respond(path);

    expect(response?.status).toBe(302);
    expect(response?.headers.get("Location")).toBe(`https://mollulog.net${korean}`);
    expect(response?.headers.get("Cache-Control")).toBe("no-store");
  });

  it.each([
    ["/en/oauth/authorize.data", "/oauth/authorize"],
    ["/en/oauth/authorize/_.data", "/oauth/authorize/"],
    ["/en/oauth/authorize.data?client_id=a&_routes=root%2Croutes%2Foauth.authorize", "/oauth/authorize?client_id=a"],
  ])("makes the router load the Korean document for %s", (path, korean) => {
    const response = respond(path);

    expect(response?.status).toBe(204);
    // An absolute address, because the router would put its basename before a path.
    expect(response?.headers.get("X-Remix-Redirect")).toBe(`https://mollulog.net${korean}`);
    expect(response?.headers.get("X-Remix-Status")).toBe("302");
    expect(response?.headers.get("X-Remix-Reload-Document")).toBe("true");
  });
});

describe("requests that go to the app", () => {
  it.each([
    ["the Korean flow", "/oauth/authorize"],
    ["the English home page", "/en"],
    ["a page without English", "/en/raids"],
    ["the data of a page without English", "/en/raids.data"],
    ["a ready page", "/en/students"],
    ["the English registration", "/en/register"],
    ["the route manifest", "/en/__manifest?paths=%2Fen%2Fstudents"],
    ["an unknown path", "/en/nope"],
    ["a longer path", "/en/oauth/authorize/other"],
  ])("leaves %s alone", (_name, path) => {
    expect(respond(path)).toBeNull();
  });

  it("runs a submission where it was sent", () => {
    expect(respond("/en/oauth/authorize", { method: "POST" })).toBeNull();
  });
});

describe("a page address that ends with a slash", () => {
  const redirect = (path: string, init?: RequestInit) =>
    createTrailingSlashResponse(new Request(`https://mollulog.net${path}`, init));

  it.each([
    ["/students/", "/students"],
    ["/en/students/?sort=name&q=a%2Fb", "/en/students?sort=name&q=a%2Fb"],
    ["/events/some-event/", "/events/some-event"],
    ["/raids/grand-assault/35//", "/raids/grand-assault/35"],
    ["/@sensei/students/", "/@sensei/students"],
    ["/en/", "/en"],
  ])("moves %s to %s for good", (path, location) => {
    for (const method of ["GET", "HEAD"]) {
      const response = redirect(path, { method });
      expect(response?.status).toBe(301);
      expect(response?.headers.get("Location")).toBe(location);
    }
  });

  it.each([
    "/",
    "/en",
    "/students",
    "/students.data",
    "/students/_.data",
    "/en/_.data",
    "/assets/entry-abc.js",
    "/sitemap.xml",
    "/api/search/",
    "/en/api/search/",
    "/auth/discord/callback/?code=a",
    "/oauth/authorize/?client_id=a",
    "/internal/ocr/v1/tasks/1/claim/",
    "/v1/students/",
    "//example.com/",
  ])("leaves %s alone", (path) => {
    expect(redirect(path)).toBeNull();
  });

  it("runs a submission where it was sent", () => {
    expect(redirect("/contact/", { method: "POST" })).toBeNull();
  });
});
