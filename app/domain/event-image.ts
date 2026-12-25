import type { TimelineContent } from "~/domain/timeline-content";
import { isInstantAfter, type UtcIsoString } from "~/lib/date-time";
import type { SiteLanguage } from "~/lib/site-language";

export type EventImageLocale = "kr" | "jp";

/**
 * An image BAQL publishes for one of its event contents, as `{eventUid}_{locale}.webp` under `images/events/icon/` and
 * `images/events/logo/`. `locales` lists the files to try, in order; it is never empty.
 */
export type EventImage = {
  eventUid: string;
  locales: readonly [EventImageLocale, ...EventImageLocale[]];
};

const KOREAN_THEN_JAPANESE = ["kr", "jp"] as const;
const JAPANESE_ONLY = ["jp"] as const;

/**
 * BAQL publishes an event's Korean image only after one of its runs has started on the Korean server, and only on its
 * next sync, so before that start only the Japanese image is tried. After it, the Korean image is tried first and the
 * Japanese one follows, which also covers the sync delay and an event without a Korean image.
 */
export function eventImage(eventUid: string, koreanRunStarted: boolean): EventImage {
  return { eventUid, locales: koreanRunStarted ? KOREAN_THEN_JAPANESE : JAPANESE_ONLY };
}

/**
 * The BAQL event image a non-raid timeline row shows, or null when it has none and shows its type icon.
 *
 * BAQL publishes images only for its event contents. A row's own `content_uid` names one only for an `event` row; the
 * uids of other rows (a campaign's date, a main story chapter, a drill or mini event number) name no image. A row
 * without a `content_uid` shows the image of the event whose shop it carries (`shop_content_uid`).
 *
 * The Korean image is skipped only for an event row of a first run that has not started at `now`. A shop event's runs
 * are not on the row, so its image keeps the Korean-then-Japanese order.
 *
 * The images hold the event's title. There is no English one, so the English site takes the Japanese one.
 */
export function timelineContentEventImage(
  content: Pick<TimelineContent, "contentUid" | "shopContentUid" | "runType" | "startAt"> & { contentType: string },
  now: UtcIsoString,
  language: SiteLanguage = "ko",
): EventImage | null {
  if (content.contentUid !== null) {
    if (content.contentType !== "event") return null;
    const firstRunUpcoming = content.runType === "first" && isInstantAfter(content.startAt, now);
    return eventImage(content.contentUid, language === "ko" && !firstRunUpcoming);
  }
  return content.shopContentUid !== null ? eventImage(content.shopContentUid, language === "ko") : null;
}
