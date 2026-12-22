// How the mobile top bar's share button treats a route. A route declares it as `handle.pageShare`; the header reads every
// matched route's rule, so it never names paths itself.
//
// `hidden` decides from the loader data and the URL query only, both of which the server render already has, so the
// server render and the hydrated client agree. `url` rewrites the address that is shared or copied.
export type PageShareRule = {
  hidden?: (input: { data: unknown; searchParams: URLSearchParams }) => boolean;
  url?: (url: URL) => URL;
};

export type PageShareHandle = { pageShare?: PageShareRule };

type RouteMatchLike = { handle?: unknown; data?: unknown };

function pageShareRuleOf(match: RouteMatchLike): PageShareRule | null {
  const handle = match.handle;
  if (typeof handle !== "object" || handle === null || !("pageShare" in handle)) {
    return null;
  }
  const rule = (handle as PageShareHandle).pageShare;
  return typeof rule === "object" && rule !== null ? rule : null;
}

// Hidden when any matched route hides it: a layout's rule (a private profile) covers every screen under it.
export function isPageShareHidden(matches: readonly RouteMatchLike[], searchParams: URLSearchParams): boolean {
  return matches.some((match) => pageShareRuleOf(match)?.hidden?.({ data: match.data, searchParams }) === true);
}

// The address to share: the current address as is, rewritten by each matched route's rule from the outermost route in.
export function resolvePageShareUrl(matches: readonly RouteMatchLike[], href: string): string {
  let url = new URL(href);
  for (const match of matches) {
    const rewrite = pageShareRuleOf(match)?.url;
    if (rewrite) {
      url = rewrite(new URL(url));
    }
  }
  return url.toString();
}

function readField(data: unknown, key: string): unknown {
  return typeof data === "object" && data !== null && key in data ? (data as Record<string, unknown>)[key] : undefined;
}

// A private profile is visible to its owner only (`isSenseiProfileVisibleTo`), so its link opens nothing for others.
export const hideOnPrivateProfile: PageShareRule = {
  hidden: ({ data }) => readField(data, "profileVisibility") === "private",
};

// The growth view opens for others only on a public profile with public growth (`canViewUserStudentGrowth`); elsewhere
// a shared link would open the summary view instead.
export const hideOnGrowthViewOthersCannotOpen: PageShareRule = {
  hidden: ({ data }) =>
    readField(data, "view") === "growth" &&
    !(readField(data, "profileVisibility") === "public" && readField(data, "growthVisibility") === true),
};

// For a screen that needs sign-in and shows the signed-in person's own data: anyone else opening its link reaches the
// sign-in prompt or their own data, never what was shared.
export const hideAlways: PageShareRule = { hidden: () => true };

// A private walkthrough timeline opens for its author only, and so does any timeline of a private profile. The loader
// sends both values, which it only returns to someone who can open the page.
export const hideOnOwnerOnlyTimeline: PageShareRule = {
  hidden: ({ data }) =>
    readField(data, "timelineVisibility") === "private" || readField(data, "authorProfileVisibility") === "private",
};

// For query parameters that belong to one visit and must not travel with a shared link.
export function dropSearchParams(names: readonly string[]): PageShareRule {
  return {
    url: (url) => {
      for (const name of names) {
        url.searchParams.delete(name);
      }
      return url;
    },
  };
}
