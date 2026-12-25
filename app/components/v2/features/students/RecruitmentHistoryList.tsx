import { Link } from "react-router";
import type { TimelineContentType } from "~/domain/timeline-content";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import type { ContentNameSegments } from "~/domain/english-content-name";
import { compareInstantDesc, formatInstantPeriod, type UtcIsoString } from "~/lib/date-time";
import { defineMessages } from "~/lib/messages";
import { gameTerms } from "~/locales";
import { uploadedImageProps } from "~/models/assets";
import { getV2LinkTransitionProps } from "../../layout/screen-transition";
import { getContentTypeIcon } from "../futures/ContentMedia";
import { ContentName } from "../futures/ContentName";

const messages = defineMessages({
  ko: { title: "모집 일정", pickup: "픽업" },
  en: { title: "Recruitments (Korean Server)", pickup: "Pick-Up" },
});

export type RecruitmentHistoryEntry = {
  uid: string;
  name: string;
  /** The title on the English site, in runs of their own languages. */
  nameSegments?: ContentNameSegments;
  imageUrl: string | null;
  since: UtcIsoString;
  until: UtcIsoString | null;
  /** An endless content's `until` is only when it leaves the timeline, not when the recruitment ends. */
  endless: boolean;
  /** Picks the icon of a row without an image. */
  contentType: TimelineContentType;
  /**
   * The student is a featured student or a select-banner candidate of the page, confirmed or forecast. False when the
   * page shows it only as "픽업 외 모집 가능" or hands it out (배포).
   */
  pickup: boolean;
};

/**
 * The recruitment's period, "2025/01/16 ~ 01/23" (the end carries its year only when it differs), or its start date
 * alone when it has no end: `until` is null, or the content is endless.
 */
export function formatRecruitmentPeriod(entry: Pick<RecruitmentHistoryEntry, "since" | "until" | "endless">, timeZone: string): string {
  return formatInstantPeriod(entry.since, entry.endless ? null : entry.until, timeZone);
}

/**
 * The 모집 일정 section. From a 28rem column the period sits flush right of the name, with the "픽업" label to its left;
 * in a narrower column (the right column's narrow end, mobile) the period sits on the line below the name with the
 * label after it, so a long name does not wrap into many lines and every period starts at the same place.
 */
export function RecruitmentHistoryList({ recruitments }: { recruitments: RecruitmentHistoryEntry[] }) {
  const timeZone = useDisplayTimeZone();
  const language = useSiteLanguage();
  const t = messages[language];
  const rows = [...recruitments].sort((a, b) => compareInstantDesc(a.since, b.since));
  if (rows.length === 0) return null;

  return (
    <section className="@container/recruitment-history" aria-labelledby="recruitment-history-title">
      <div className="mb-2 flex min-h-7 items-center"><h2 id="recruitment-history-title" className="text-base leading-[1.4] font-semibold text-v2-fg">{t.title}</h2></div>
      <div className="rounded-lg bg-v2-surface p-v2-block-p">
        <ul className="flex flex-col gap-v2-list-gap">
          {rows.map((event) => {
            const TypeIcon = getContentTypeIcon(event.contentType);
            return (
              <li key={event.uid}>
                <Link
                  to={`/events/${event.uid}`}
                  {...getV2LinkTransitionProps("crossfade")}
                  className="-mx-v2-row-x flex min-h-v2-row-min min-w-0 items-center gap-3 rounded-md px-v2-row-x py-v2-row-y hover:bg-v2-hover active:bg-v2-filled-hover v2-interaction-transition"
                >
                  {event.imageUrl ? (
                    <img {...uploadedImageProps(event.imageUrl, "64px")} alt="" loading="lazy" className="h-9 w-16 shrink-0 rounded-sm object-cover" />
                  ) : (
                    <span role="img" aria-label={gameTerms[language].timelineContentType[event.contentType]} className="flex h-9 w-16 shrink-0 items-center justify-center rounded-sm bg-v2-inset text-v2-fg-tertiary">
                      <TypeIcon className="size-5" aria-hidden="true" />
                    </span>
                  )}
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5 @min-[28rem]/recruitment-history:flex-row @min-[28rem]/recruitment-history:items-center @min-[28rem]/recruitment-history:gap-3">
                    <span className="min-w-0 text-sm leading-[1.43] font-medium whitespace-pre-line text-v2-fg @min-[28rem]/recruitment-history:flex-1"><ContentName name={event.name} segments={event.nameSegments} /></span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-[1.43] @min-[28rem]/recruitment-history:shrink-0 @min-[28rem]/recruitment-history:flex-nowrap">
                      <time className="whitespace-nowrap text-v2-fg-tertiary tabular-nums @min-[28rem]/recruitment-history:text-right" dateTime={event.since}>{formatRecruitmentPeriod(event, timeZone)}</time>
                      {event.pickup && (
                        <span className="inline-flex min-h-5 shrink-0 items-center rounded bg-v2-inset px-1.5 font-medium whitespace-nowrap text-v2-fg-secondary @min-[28rem]/recruitment-history:order-first">{t.pickup}</span>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
