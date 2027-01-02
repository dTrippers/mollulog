import { parseSiteAddress } from "./site-language";

/** Addresses that programs call. They answer at exactly the address they were given. */
const NON_PAGE_PATH = /^\/(?:api|auth|internal|oauth|v1)\//;

/** Whether a raw path, with its language prefix, is a page of the site and not an address that programs call. */
export function isPagePath(pathname: string): boolean {
  return !NON_PAGE_PATH.test(parseSiteAddress(pathname).sitePath);
}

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
  if (!isPagePath(pathname)) return null;
  return new Response(null, {
    status: 301,
    headers: { "Cache-Control": "no-store", Location: `${pathname.replace(/\/+$/, "")}${search}` },
  });
}
