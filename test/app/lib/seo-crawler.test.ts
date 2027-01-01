import { describe, expect, it } from "@jest/globals";
import {
  isGoogleSearchCrawler,
  isNoindexPage,
  isSenseiProfilePath,
  materializeReactSuspenseBoundaries,
  requiresSelfCanonical,
  stripExecutableScripts,
  validateSeoDocumentInvariant,
} from "~/lib/seo-crawler";

describe("Google search crawler SEO containment", () => {
  it("recognizes Googlebot and Search Console inspection user agents only", () => {
    expect(isGoogleSearchCrawler("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(
      true,
    );
    expect(isGoogleSearchCrawler("Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)")).toBe(true);
    expect(isGoogleSearchCrawler("Mozilla/5.0 Chrome/140.0.0.0 Safari/537.36")).toBe(false);
    expect(isGoogleSearchCrawler(null)).toBe(false);
  });

  it("recognizes every sensei profile path for noindex", () => {
    expect(isSenseiProfilePath("/@someone")).toBe(true);
    expect(isSenseiProfilePath("/@someone/")).toBe(true);
    expect(isSenseiProfilePath("/@someone/timelines/example")).toBe(true);
    expect(isSenseiProfilePath("/%40someone/students")).toBe(true);
    expect(isSenseiProfilePath("/@someone/%E0%A4%A")).toBe(true);
    expect(isSenseiProfilePath("/%40someone/%E0%A4%A")).toBe(true);
    expect(isSenseiProfilePath("/%40some%ZZ/students")).toBe(true);
    expect(isSenseiProfilePath("/students/@someone")).toBe(false);
    expect(isSenseiProfilePath("/api/followerships")).toBe(false);
    expect(isSenseiProfilePath("/%E0%A4%A")).toBe(false);
  });

  it("removes executable scripts while preserving JSON-LD", () => {
    const html = [
      "<html><head>",
      '<script type="application/ld+json">{"name":"MolluLog"}</script>',
      '<script type="module" src="/assets/root.js"></script>',
      "</head><body><script>window.__router = true</script></body></html>",
    ].join("");

    const stripped = stripExecutableScripts(html);

    expect(stripped).toContain('type="application/ld+json"');
    expect(stripped).not.toContain("root.js");
    expect(stripped).not.toContain("window.__router");
  });

  it("materializes completed React Suspense boundaries without executing their scripts", () => {
    const html = [
      '<main><!--$?--><template id="B:0"></template><p>Loading</p><!--/$--></main>',
      '<div hidden id="S:0"><section><div>Resolved content</div></section></div>',
      '<script>$RC("B:0","S:0")</script>',
    ].join("");

    const materialized = stripExecutableScripts(materializeReactSuspenseBoundaries(html));

    expect(materialized).toBe("<main><!--$--><section><div>Resolved content</div></section><!--/$--></main>");
  });

  it("accepts a self-consistent static SSR document", () => {
    const html = validDocument();

    expect(
      validateSeoDocumentInvariant({
        html,
        statusCode: 200,
        requestPath: "/futures",
        routerPath: "/futures",
        renderId: "render-1",
        buildId: "build-1",
        expectedCanonical: "https://mollulog.net/futures",
        language: "ko",
      }),
    ).toEqual([]);
  });

  it("rejects route pollution, missing diagnostics, and application errors", () => {
    const html = validDocument()
      .replace('content="/futures"', 'content="/@ASDFASDF"')
      .replace('<meta name="mollulog:build-id" content="build-1">', "")
      .replace("</body>", "<p>Application Error!</p></body>");

    expect(
      validateSeoDocumentInvariant({
        html,
        statusCode: 200,
        requestPath: "/futures",
        routerPath: "/futures",
        renderId: "render-1",
        buildId: "build-1",
        expectedCanonical: "https://mollulog.net/futures",
        language: "ko",
      }),
    ).toEqual(["mollulog:request-path:/@ASDFASDF", "mollulog:build-id:missing", "application-error"]);
  });

  it("accepts an English document and rejects one in the wrong language", () => {
    const translation = {
      statusCode: 200,
      requestPath: "/en/students",
      routerPath: "/en/students",
      renderId: "render-1",
      buildId: "build-1",
      expectedCanonical: "https://mollulog.net/en/students",
      language: "en",
    } as const;
    const html = validDocument()
      .replace('lang="ko"', 'lang="en"')
      .replace('name="mollulog:request-path" content="/futures"', 'name="mollulog:request-path" content="/en/students"')
      .replace('name="mollulog:render-path" content="/futures"', 'name="mollulog:render-path" content="/students"')
      .replace('href="https://mollulog.net/futures"', 'href="https://mollulog.net/en/students"');

    expect(validateSeoDocumentInvariant({ ...translation, html })).toEqual([]);
    expect(validateSeoDocumentInvariant({ ...translation, html: html.replace('lang="en"', 'lang="ko"') })).toEqual([
      "language:ko",
    ]);
    expect(validateSeoDocumentInvariant({ ...translation, html: html.replace(' lang="en"', "") })).toEqual([
      "language:missing",
    ]);
  });

  it("rejects unresolved React Suspense completion containers", () => {
    expect(
      validateSeoDocumentInvariant({
        html: `${validDocument()}<div hidden id="S:0">unresolved</div>`,
        statusCode: 200,
        requestPath: "/futures",
        routerPath: "/futures",
        renderId: "render-1",
        buildId: "build-1",
        expectedCanonical: "https://mollulog.net/futures",
        language: "ko",
      }),
    ).toContain("unresolved-suspense-boundary");
  });

  it("requires canonical validation only for public canonicalized routes", () => {
    expect(requiresSelfCanonical("/", "ko")).toBe(true);
    expect(requiresSelfCanonical("/events", "ko")).toBe(true);
    expect(requiresSelfCanonical("/raids/grand-assault/31", "ko")).toBe(true);
    expect(requiresSelfCanonical("/students/10000", "ko")).toBe(true);
    expect(requiresSelfCanonical("/timelines", "ko")).toBe(true);
    expect(requiresSelfCanonical("/utils/pyroxene", "ko")).toBe(true);
    expect(requiresSelfCanonical("/utils/raidscore", "ko")).toBe(true);
    expect(requiresSelfCanonical("/story/main", "ko")).toBe(true);
    expect(requiresSelfCanonical("/story/mini", "ko")).toBe(true);
    expect(requiresSelfCanonical("/story/group", "ko")).toBe(true);
    // The old path only redirects.
    expect(requiresSelfCanonical("/mainstory", "ko")).toBe(false);
    expect(requiresSelfCanonical("/api/preference", "ko")).toBe(false);
    expect(requiresSelfCanonical("/@someone", "ko")).toBe(false);
  });

  it("asks an English address for its own canonical only when the page exists in English", () => {
    expect(requiresSelfCanonical("/students", "en")).toBe(true);
    expect(requiresSelfCanonical("/raids", "en")).toBe(true);
    expect(requiresSelfCanonical("/raids/grand-assault/31", "en")).toBe(true);
    expect(requiresSelfCanonical("/timelines", "en")).toBe(false);
    expect(requiresSelfCanonical("/students/10000", "en")).toBe(true);
    expect(requiresSelfCanonical("/students/10000/gradings", "en")).toBe(false);
  });

  it("keeps profiles and pages without English out of the index", () => {
    expect(isNoindexPage("/@someone", "ko")).toBe(true);
    expect(isNoindexPage("/raids", "ko")).toBe(false);
    expect(isNoindexPage("/students", "en")).toBe(false);
    expect(isNoindexPage("/raids", "en")).toBe(false);
    expect(isNoindexPage("/raids/total-assault/80/students", "en")).toBe(false);
    expect(isNoindexPage("/timelines", "en")).toBe(true);
    expect(isNoindexPage("/unauthorized", "ko")).toBe(true);
    expect(isNoindexPage("/unauthorized", "en")).toBe(true);
    expect(isNoindexPage("/", "en")).toBe(false);
  });

  it("accepts an English page whose content and canonical are Korean", () => {
    expect(
      validateSeoDocumentInvariant({
        html: validDocument()
          .replace('lang="ko"', 'lang="en"')
          .replace('request-path" content="/futures"', 'request-path" content="/en/futures"'),
        statusCode: 200,
        requestPath: "/en/futures",
        routerPath: "/en/futures",
        renderId: "render-1",
        buildId: "build-1",
        expectedCanonical: null,
        language: "en",
      }),
    ).toEqual([]);
  });
});

function validDocument() {
  return [
    '<html lang="ko"><head>',
    '<meta name="mollulog:render-id" content="render-1">',
    '<meta name="mollulog:request-path" content="/futures">',
    '<meta name="mollulog:render-path" content="/futures">',
    '<meta name="mollulog:build-id" content="build-1">',
    '<link href="https://mollulog.net/futures" rel="canonical">',
    "<title>미래시 | 몰루로그</title>",
    "</head><body></body></html>",
  ].join("");
}
