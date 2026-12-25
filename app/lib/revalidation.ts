import type { ShouldRevalidateFunctionArgs } from "react-router";
import { isKoreanOnlyFlow, parseSiteAddress } from "./site-language";

// React Router reruns every loader on the page after any action, including background fetcher submissions such as the
// event shop autosave that posts every 1.5 seconds. These helpers name the submissions whose results some loaders never
// read, so those loaders can skip the extra request.

function getSubmissionPathname(formAction: string | undefined): string | null {
  if (!formAction) {
    return null;
  }
  // A form on an English page submits under the English basename.
  return parseSiteAddress(new URL(formAction, "http://localhost").pathname).sitePath;
}

type SubmissionArgs = Pick<ShouldRevalidateFunctionArgs, "formAction" | "currentUrl" | "nextUrl">;

// A submission that finishes while a navigation is pending revalidates for the navigation's destination, and that
// revalidation replaces the navigation's own loads. Skipping it there would leave the new page with the old page's data,
// so a submission is only skipped when the page stays where it is.
function staysOnPage({ currentUrl, nextUrl }: Pick<ShouldRevalidateFunctionArgs, "currentUrl" | "nextUrl">): boolean {
  return currentUrl.pathname === nextUrl.pathname && currentUrl.search === nextUrl.search;
}

const EVENT_SHOP_STATE_PATH = /^\/api\/events\/[^/]+\/shop-state$/;

export function isEventShopStateSubmission(args: SubmissionArgs): boolean {
  const pathname = getSubmissionPathname(args.formAction);
  return pathname !== null && EVENT_SHOP_STATE_PATH.test(pathname) && staysOnPage(args);
}

// A plan save only stores the state the page already shows. An owned quantity update goes to the same endpoint but
// changes loader data, so it is not a plan save.
export function isEventShopPlanSaveSubmission(
  args: SubmissionArgs & Pick<ShouldRevalidateFunctionArgs, "json">,
): boolean {
  const { json } = args;
  return (
    isEventShopStateSubmission(args) &&
    typeof json === "object" &&
    json !== null &&
    !Array.isArray(json) &&
    "save" in json
  );
}

const CARD_GAME_PLAN_PATH = "/api/planner/card-game";

// A card game plan save only stores the plan the page already shows, so no loader has anything new to read.
export function isCardGamePlanSaveSubmission(args: SubmissionArgs): boolean {
  return getSubmissionPathname(args.formAction) === CARD_GAME_PLAN_PATH && staysOnPage(args);
}

// Endpoints whose actions never change what the root loader reads: the session, preferences, and the personal
// navigation badges (unconsumed coupons, unread feedback replies and notifications). Anything not listed here,
// including /api/preference and /api/notifications, still revalidates the root.
const ROOT_INDEPENDENT_ACTION_PATHS = [
  EVENT_SHOP_STATE_PATH,
  /^\/api\/planner\/card-game$/,
  /^\/api\/community\/posts\/[^/]+\/(likes|comments)$/,
  /^\/api\/timelines\/[^/]+\/likes$/,
  /^\/api\/contents\/[^/]+\/comments$/,
  /^\/api\/contents$/,
  /^\/api\/followerships$/,
  /^\/api\/chat$/,
  /^\/api\/recruitment-results$/,
  /^\/api\/account\/recruitment-opinions$/,
  /^\/api\/ocr\/jobs(\/.*)?$/,
];

export function isRootIndependentSubmission(args: SubmissionArgs): boolean {
  const pathname = getSubmissionPathname(args.formAction);
  return (
    pathname !== null && ROOT_INDEPENDENT_ACTION_PATHS.some((pattern) => pattern.test(pathname)) && staysOnPage(args)
  );
}

// A load of the feed that is not a submission: switching its post types (only the address's search changes) or the retry
// of a first page that failed (the same address again). The root loader reads nothing from either, and if the root
// loader fails too (for example offline), its failure would replace the whole page. Skipping it lets the feed show its own
// failure in place, with its retry. A submission's revalidation is not a feed load; it follows the submission rules above.
export function isCommunityFeedLoad({
  currentUrl,
  nextUrl,
  formMethod,
}: Pick<ShouldRevalidateFunctionArgs, "currentUrl" | "nextUrl" | "formMethod">): boolean {
  return (
    parseSiteAddress(currentUrl.pathname).sitePath === "/community" &&
    parseSiteAddress(nextUrl.pathname).sitePath === "/community" &&
    formMethod === undefined
  );
}

// The server redirects the English address of a Korean-only flow. The router skips the request when no loader of the next
// page needs to run, so a navigation there always runs the root loader.
export function isKoreanOnlyFlowNavigation({ nextUrl }: Pick<ShouldRevalidateFunctionArgs, "nextUrl">): boolean {
  const { language, sitePath } = parseSiteAddress(nextUrl.pathname);
  return isKoreanOnlyFlow(sitePath, language);
}
