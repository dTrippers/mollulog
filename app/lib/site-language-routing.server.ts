import { isJapaneseSiteOpen } from "./japanese-site";
import { parseSiteAddress } from "./site-language";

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
 * Sends a request for a Japanese address to the Korean one while the Japanese site is closed, and returns null for every
 * other request, which then goes to the request handler of its language.
 */
export function createClosedJapaneseSiteResponse(request: Request): Response | null {
  const url = new URL(request.url);
  const { language, sitePath } = parseSiteAddress(url.pathname);
  if (language !== "ja" || isJapaneseSiteOpen()) return null;
  // No page of the closed site sends an action, and a redirect would drop its body.
  if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 404 });

  const isDataRequest = sitePath.endsWith(".data");
  const pagePath = isDataRequest ? dataRequestPagePath(sitePath) : sitePath;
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

/** `/_root.data` loads `/`, `/register.data` loads `/register`, and `/register/_.data` loads `/register/`. */
function dataRequestPagePath(sitePath: string): string {
  if (sitePath === "/_root.data") return "/";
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
