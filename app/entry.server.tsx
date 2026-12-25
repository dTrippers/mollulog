import "./lib/dayjs";
import { isbot } from "isbot";
import { renderToReadableStream } from "react-dom/server";
import { prerender } from "react-dom/static";
import type { AppLoadContext, EntryContext, HandleErrorFunction } from "react-router";
import { isRouteErrorResponse, ServerRouter } from "react-router";
import { watchIo } from "./lib/io-watchdog";
import { defineMessages } from "./lib/messages";
import { captureServerError, getLogger } from "./lib/observability.server";
import { sanitizeErrorForLogging } from "./lib/privacy-scrub";
import { createRequestDiagnostics } from "./lib/request-diagnostics";
import { getRoutePageMetadata } from "./lib/route-pattern";
import { canonicalUrl } from "./lib/seo";
import {
  isGoogleSearchCrawler,
  isNoindexPage,
  materializeReactSuspenseBoundaries,
  requiresSelfCanonical,
  stripExecutableScripts,
  validateSeoDocumentInvariant,
} from "./lib/seo-crawler";
import { parseSiteAddress, type SiteLanguage } from "./lib/site-language";

const SEO_DEBUG_HEADERS = {
  renderId: "X-Mollulog-Render-Id",
  requestPath: "X-Mollulog-Request-Path",
  routerPath: "X-Mollulog-Router-Path",
  buildId: "X-Mollulog-Build-Id",
  bodySha256: "X-Mollulog-Body-Sha256",
  seoMode: "X-Mollulog-SEO-Mode",
  invariant: "X-Mollulog-SEO-Invariant",
} as const;

const STATIC_CRAWLER_CSP = "script-src 'none'; object-src 'none'; base-uri 'none'";

export default async function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  reactRouterContext: EntryContext,
  loadContext: AppLoadContext,
) {
  let statusCode = responseStatusCode;
  const routePage = getRoutePageMetadata(
    reactRouterContext.staticHandlerContext.matches.map((match) => ({
      id: match.route.id,
      params: match.params,
    })),
  );
  const logger = getLogger(loadContext.cloudflare.env, loadContext.cloudflare.ctx, {
    handler: "entry.server",
    method: request.method,
    routePattern: routePage.routePattern,
  });
  const { language, sitePath } = parseSiteAddress(new URL(request.url).pathname);
  const requestDiagnostics =
    loadContext.cloudflare.requestDiagnostics ?? createRequestDiagnostics(request, reactRouterContext.manifest.version);
  const routerPath = reactRouterContext.staticHandlerContext.location.pathname;
  const matchedRouteIds = reactRouterContext.staticHandlerContext.matches.map((match) => match.route.id);
  const userAgent = request.headers.get("user-agent");
  const botRequest = isbot(userAgent);
  const googleSearchCrawler = isGoogleSearchCrawler(userAgent);
  const onRenderError = (error: unknown) => {
    logger.error("SSR rendering failed", error);
    captureServerError(error, {
      handler: "entry.server",
      method: request.method,
      routePattern: routePage.routePattern,
    });
    statusCode = 500;
  };
  const router = <ServerRouter context={reactRouterContext} url={request.url} />;
  let body: ReadableStream<Uint8Array>;
  if (googleSearchCrawler) {
    body = (
      await watchIo("ssr.prerender", prerender(router, { signal: request.signal, onError: onRenderError }), {
        method: request.method,
        routePattern: routePage.routePattern,
      })
    ).prelude;
  } else {
    const streamingBody = await watchIo(
      "ssr.render",
      renderToReadableStream(router, { signal: request.signal, onError: onRenderError }),
      { method: request.method, routePattern: routePage.routePattern },
    );
    if (botRequest) {
      await watchIo("ssr.allReady", streamingBody.allReady, {
        method: request.method,
        routePattern: routePage.routePattern,
      });
    }
    body = streamingBody;
  }

  // Name the charset so tools that ignore `<meta charset>` (some link-preview validators) still read UTF-8.
  responseHeaders.set("Content-Type", "text/html; charset=utf-8");
  const isPrivateResponse = responseHeaders
    .get("Cache-Control")
    ?.split(",")
    .some((directive) => directive.trim().toLowerCase() === "private");
  responseHeaders.set(
    "Cache-Control",
    isPrivateResponse ? "private, no-store, no-transform" : "no-store, no-transform",
  );
  if (isNoindexPage(sitePath, language)) {
    responseHeaders.set("X-Robots-Tag", "noindex");
  }
  appendVary(responseHeaders, "User-Agent");
  // `no-transform` also stops Cloudflare from compressing the document, which made pages several times larger on the
  // wire. The Workers runtime compresses the stream itself when the response names an encoding, so visitors get gzip
  // without Cloudflare touching the response. Bot responses are left exactly as before for the SEO checks.
  if (!botRequest && acceptsGzip(request)) {
    responseHeaders.set("Content-Encoding", "gzip");
    appendVary(responseHeaders, "Accept-Encoding");
  }
  responseHeaders.set(SEO_DEBUG_HEADERS.renderId, requestDiagnostics.renderId);
  responseHeaders.set(SEO_DEBUG_HEADERS.requestPath, requestDiagnostics.requestPath);
  responseHeaders.set(SEO_DEBUG_HEADERS.routerPath, routerPath);
  responseHeaders.set(SEO_DEBUG_HEADERS.buildId, requestDiagnostics.buildId);

  let responseBody: BodyInit = body;
  let bodySha256: string | null = null;
  let invariantFailures: string[] = [];

  if (googleSearchCrawler) {
    const renderedHtml = stripExecutableScripts(materializeReactSuspenseBoundaries(await new Response(body).text()));
    const expectedCanonical = requiresSelfCanonical(sitePath, language) ? canonicalUrl(sitePath, language) : null;
    invariantFailures = validateSeoDocumentInvariant({
      html: renderedHtml,
      statusCode,
      requestPath: requestDiagnostics.requestPath,
      routerPath,
      language,
      renderId: requestDiagnostics.renderId,
      buildId: requestDiagnostics.buildId,
      expectedCanonical,
    });

    responseHeaders.set("Content-Security-Policy", STATIC_CRAWLER_CSP);
    responseHeaders.set(SEO_DEBUG_HEADERS.seoMode, "static-ssr");

    if (invariantFailures.length > 0) {
      statusCode = 503;
      responseHeaders.set("Retry-After", "60");
      responseHeaders.set(SEO_DEBUG_HEADERS.invariant, "failed");
      responseBody = createTemporaryUnavailableDocument(requestDiagnostics.renderId, language);
    } else {
      responseHeaders.set(SEO_DEBUG_HEADERS.invariant, "passed");
      responseBody = renderedHtml;
    }

    const encodedBody = new TextEncoder().encode(responseBody as string);
    bodySha256 = await sha256Hex(responseBody as string);
    responseHeaders.set("Content-Length", String(encodedBody.byteLength));
    responseHeaders.set(SEO_DEBUG_HEADERS.bodySha256, bodySha256);
  }

  if (botRequest) {
    const context = {
      renderId: requestDiagnostics.renderId,
      cloudFrontRequestId: requestDiagnostics.cloudFrontRequestId,
      cloudflareRayId: requestDiagnostics.cloudflareRayId,
      routePattern: routePage.routePattern,
      matchedRouteIds,
      buildId: requestDiagnostics.buildId,
      statusCode,
      seoMode: responseHeaders.get(SEO_DEBUG_HEADERS.seoMode),
      invariant: responseHeaders.get(SEO_DEBUG_HEADERS.invariant),
      invariantFailures: invariantFailures.map((failure) => failure.split(":", 1)[0]),
      bodySha256,
      cacheControl: responseHeaders.get("Cache-Control"),
      vary: responseHeaders.get("Vary"),
    };

    if (requestDiagnostics.requestPath !== routerPath || invariantFailures.length > 0) {
      logger.error("[seo-debug] render_invariant_failed", undefined, context);
    } else {
      logger.info("[seo-debug] document_response", context);
    }
  }

  return new Response(responseBody, {
    headers: responseHeaders,
    status: statusCode,
  });
}

function appendVary(headers: Headers, value: string) {
  const values = new Set(
    (headers.get("Vary") ?? "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );
  values.add(value);
  headers.set("Vary", [...values].join(", "));
}

function acceptsGzip(request: Request): boolean {
  // Cloudflare may rewrite Accept-Encoding before the Worker sees it; the visitor's own value is kept in the cf object.
  const clientAcceptEncoding = request.cf?.clientAcceptEncoding;
  const acceptEncoding =
    typeof clientAcceptEncoding === "string" ? clientAcceptEncoding : (request.headers.get("Accept-Encoding") ?? "");
  return acceptEncoding.split(",").some((entry) => {
    const [coding, ...params] = entry.split(";").map((part) => part.trim().toLowerCase());
    return coding === "gzip" && !params.some((param) => /^q=0(\.0*)?$/.test(param));
  });
}

async function sha256Hex(body: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const temporaryUnavailableMessages = defineMessages({
  ko: { title: "일시적으로 페이지를 불러올 수 없습니다", description: "잠시 후 다시 시도해 주세요." },
  en: { title: "This page is temporarily unavailable", description: "Please try again in a moment." },
});

function createTemporaryUnavailableDocument(renderId: string, language: SiteLanguage): string {
  const { title, description } = temporaryUnavailableMessages[language];
  return `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="mollulog:render-id" content="${renderId}"><title>${title}</title></head><body><h1>${title}</h1><p>${description}</p></body></html>`;
}

/**
 * Replaces React Router's default handler, which `console.error`s every thrown
 * router response — including the 404s that bot scans and stale asset hashes
 * generate constantly. Those are correct 404 responses, not failures, and at
 * error level they drown out real incidents and misfire error-rate alerts.
 */
export const handleError: HandleErrorFunction = (error, { request }) => {
  if (request.signal.aborted) {
    return;
  }

  if (isRouteErrorResponse(error) && error.status < 500) {
    return;
  }

  console.error(sanitizeErrorForLogging(error));
  captureServerError(error, {
    handler: "handleError",
    method: request.method,
  });
};
