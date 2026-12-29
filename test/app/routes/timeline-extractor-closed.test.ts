import { describe, expect, it, jest } from "@jest/globals";
import {
  getDesktopNavigation,
  getMoreNavigationItems,
  getSearchableMenuItems,
} from "~/components/v2/layout/navigation/navigation-menu";
import { getSenseiTimelineExtractorAccess } from "~/models/sensei";
import { offersTimelineExtraction } from "~/routes/timeline-extractor._components/entry-access.server";

jest.mock("~/models/sensei", () => ({ getSenseiTimelineExtractorAccess: jest.fn(async () => true) }));
jest.mock("~/lib/observability.server", () => ({ getLogger: () => ({ error: jest.fn() }) }));

// Delete this file when TIMELINE_EXTRACTOR_ENTRIES_OPEN turns true.
describe("the entries of the timeline extractor while they are closed", () => {
  const options = {
    pathname: "/",
    upcomingEvent: null,
    hasOngoingRaid: false,
    hasUnconsumedCoupons: false,
    currentUsername: "sensei",
    isSignedIn: true,
    isAdmin: true,
    canUseTimelineExtractor: true,
  };

  it("leaves its menu out for everyone, also for an account with access", () => {
    const paths = [
      ...getDesktopNavigation(options).groups.flatMap(({ items }) => items),
      ...getMoreNavigationItems(options),
      ...getSearchableMenuItems(options),
    ].map(({ to }) => to);

    expect(paths).toContain("/chat");
    expect(paths).not.toContain("/timeline-extractor");
  });

  it("offers no button on the videos to an account with access", async () => {
    const request = new Request("https://mollulog.test/timelines");
    await expect(offersTimelineExtraction({} as Env, {} as ExecutionContext, request, { id: 7 })).resolves.toBe(false);
    expect(getSenseiTimelineExtractorAccess).not.toHaveBeenCalled();
  });
});
