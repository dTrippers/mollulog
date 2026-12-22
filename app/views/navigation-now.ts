import type { NavigationNowRaidCandidate } from "~/domain/navigation-now-card";
import type { TimelineContent } from "~/domain/timeline-content";
import { cacheKey, fetchRouteCached } from "~/lib/cache";
import { isInstantAfter, nowUtcIso } from "~/lib/date-time";
import { getTimelineContentsByContentTypes } from "~/models/timeline-dates.server";
import { getUpcomingRaidContents } from "./raid-content";

// The "what is on now" card of the desktop navigation reads the sources the home reads, as cached candidates of its own, so the
// navigation of every page never waits on BAQL or PostgreSQL once the cache is warm. The two sources are cached apart: a
// failed one is not cached, and the card shows that failure for its part only.

// All ongoing events, and this many of the next ones. The home picks its hero by priority among the ongoing, and the next one
// only when nothing is ongoing.
const UPCOMING_EVENT_CANDIDATE_LIMIT = 8;

export function getNavigationNowEventCandidates(
  env: Env,
  forceRefresh = false,
  ctx?: ExecutionContext,
): Promise<TimelineContent[]> {
  return fetchRouteCached(
    env,
    ctx,
    cacheKey("route", "navigation-now-events", 2, "all"),
    async () => {
      const now = nowUtcIso();
      const timeline = await getTimelineContentsByContentTypes(
        env,
        ["event", "mini_event"],
        { endAtOrAfter: now },
        { forceRefresh, ctx },
      );
      // A row without an end is not an event tile on the home either.
      const open = timeline.filter((content) => content.endAt !== null && isInstantAfter(content.endAt, now));
      const ongoing = open.filter((content) => !isInstantAfter(content.startAt, now));
      const upcoming = open
        .filter((content) => isInstantAfter(content.startAt, now))
        .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))
        .slice(0, UPCOMING_EVENT_CANDIDATE_LIMIT);
      return [...ongoing, ...upcoming];
    },
    forceRefresh,
  );
}

export function getNavigationNowRaidCandidates(
  env: Env,
  forceRefresh = false,
  ctx?: ExecutionContext,
): Promise<NavigationNowRaidCandidate[]> {
  return fetchRouteCached(
    env,
    ctx,
    cacheKey("route", "navigation-now-raids", 1, "all"),
    async () => {
      // The total and grand assault seasons that have a season number, as the home's raid slot reads them. 제약해제결전 is left out.
      const contents = await getUpcomingRaidContents(env, {
        forceRefresh,
        raidTypes: ["total_assault", "elimination"],
        ctx,
      });
      return contents.flatMap((content) => {
        const schedule = content.raidSchedule;
        if (!schedule || schedule.seasonIndex === null) return [];
        return [
          {
            uid: content.uid,
            raidType: schedule.raidType,
            seasonIndex: schedule.seasonIndex,
            bossUid: schedule.raidBoss.uid,
            bossName: schedule.raidBoss.name,
            startAt: content.startAt,
            endAt: content.endAt,
          },
        ];
      });
    },
    forceRefresh,
  );
}
