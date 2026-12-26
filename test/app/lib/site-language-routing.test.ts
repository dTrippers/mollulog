import { describe, expect, it } from "@jest/globals";
import { createClosedEnglishSiteResponse, createTrailingSlashResponse } from "~/lib/site-language-routing.server";

it.each([
  "/",
  "/en",
  "/en/students",
  "/en/community",
  "/en/oauth/authorize?client_id=a",
  "/en/nope",
])("leaves %s to the app while the English site is open", (path) => {
  expect(createClosedEnglishSiteResponse(new Request(`https://mollulog.net${path}`))).toBeNull();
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
