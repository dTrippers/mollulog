import { isEnglishSiteOpen } from "./english-site";
import { DEFAULT_SITE_LANGUAGE, isKoreanOnlyFlow, parseSiteAddress } from "./site-language";

/** Addresses that programs call. They answer at exactly the address they were given. */
const NON_PAGE_PATH = /^\/(?:api|auth|internal|oauth|v1)\//;

/**
 * Sends a page address that ends with a slash to the same address without it, and returns null for every other request.
 * The router matches both, but the screens, their loaders and the crawler checks know a page by the address without the
 * slash. The home page of a language is the only page whose site path is a slash.
 */
export function createTrailingSlashResponse(request: Request): Response | null {
  // An action must run where it was sent.
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const { pathname, search } = new URL(request.url);
  // A path that starts with two slashes would be read as another host in a redirect.
  if (pathname === "/" || !pathname.endsWith("/") || pathname.startsWith("//")) return null;
  if (NON_PAGE_PATH.test(parseSiteAddress(pathname).sitePath)) return null;
  return new Response(null, {
    status: 301,
    headers: { "Cache-Control": "no-store", Location: `${pathname.replace(/\/+$/, "")}${search}` },
  });
}

/**
 * Answers a request for the English address of a flow that only runs under its Korean one, and returns null for every
 * other request, which then goes to the request handler of its language. A page that is only waiting for its English
 * text is not redirected: it renders with a notice. While the English site is closed, every English address leads to the
 * Korean one.
 */
export function createKoreanOnlyFlowResponse(request: Request): Response | null {
  // An action must run where it was sent.
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const url = new URL(request.url);
  const { language, sitePath } = parseSiteAddress(url.pathname);
  const isDataRequest = sitePath.endsWith(".data");
  const pagePath = isDataRequest ? dataRequestPagePath(sitePath) : sitePath;
  if (language === DEFAULT_SITE_LANGUAGE) return null;
  if (isEnglishSiteOpen() && !isKoreanOnlyFlow(pagePath, language)) return null;

  return redirectToKorean(`${url.origin}${pagePath}${pageSearch(url, isDataRequest)}`, isDataRequest);
}

function redirectToKorean(location: string, isDataRequest: boolean): Response {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (!isDataRequest) {
    headers.set("Location", location);
    return new Response(null, { status: 302, headers });
  }
  // The router reads a redirect of a data request from these headers. The other language is another router basename, so
  // the browser has to load the document again.
  headers.set("X-Remix-Redirect", location);
  headers.set("X-Remix-Status", "302");
  headers.set("X-Remix-Reload-Document", "true");
  return new Response(null, { status: 204, headers });
}

/** `/register.data` loads `/register`, and `/register/_.data` loads `/register/`. */
function dataRequestPagePath(sitePath: string): string {
  if (sitePath.endsWith("/_.data")) return sitePath.slice(0, -"_.data".length);
  return sitePath.slice(0, -".data".length);
}

/** The search string without the parameters the router adds to a data request. */
function pageSearch(url: URL, isDataRequest: boolean): string {
  if (!isDataRequest) return url.search;
  const parameters = new URLSearchParams(url.search);
  parameters.delete("_routes");
  const search = parameters.toString();
  return search ? `?${search}` : "";
}
