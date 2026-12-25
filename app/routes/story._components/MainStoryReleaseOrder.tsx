import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { buildReleaseOrder, isUpcomingRelease } from "~/domain/story";
import { formatInstant, type UtcIsoString } from "~/lib/date-time";
import { type GameText, gameTextLang, gameTextValue } from "~/lib/game-text";
import { cn } from "~/lib/utils";
import { messages as storyMessages } from "~/messages/story/story";
import type { MainStoryVolume } from "~/models/main-story";
import { StoryListBlock, StoryTitleText, UpcomingLabel } from "./StoryParts";

// The release order view: every part by its date under its year, the date in the left column and 예정 at the row end.
// The parts without a date come last under 예정, with an empty date cell.

const yearHeadingClassName =
  "sticky top-[var(--v2-toolbar-sticky-height,0px)] z-10 flex items-center gap-2 bg-v2-canvas py-1.5 text-sm font-semibold text-v2-fg";

const releaseRowClassName = "grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-start gap-x-3 rounded-md p-2 text-sm";

export function MainStoryReleaseOrder({
  volumes,
  now,
}: {
  volumes: MainStoryVolume<GameText | null>[];
  now: UtcIsoString;
}) {
  const language = useSiteLanguage();
  const t = storyMessages[language];
  const timeZone = useDisplayTimeZone();
  const years = buildReleaseOrder(volumes, timeZone, language);
  return (
    <div>
      {years.map((group, index) => {
        const label = group.year === null ? t.upcoming : t.year({ year: group.year });
        return (
          <section key={group.year ?? "upcoming"} aria-label={label}>
            <h2 className={cn(yearHeadingClassName, "mb-2", index > 0 && "mt-5")}>{label}</h2>
            <StoryListBlock>
              {group.rows.map((row) => (
                <div key={row.key} className={releaseRowClassName}>
                  <div className="pt-px text-v2-fg-secondary tabular-nums">
                    {row.releasedAt === null ? null : (
                      <time dateTime={row.releasedAt}>
                        {formatInstant(row.releasedAt, { timeZone, format: "MM/DD" })}
                      </time>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs leading-normal text-v2-fg-tertiary">
                      <StoryTitleText title={row.volumeTitle} />
                    </div>
                    <div className="font-medium text-v2-fg">
                      <StoryTitleText title={row.chapterTitle} />
                      {row.partName ? (
                        <span lang={gameTextLang(row.partName)} className="font-normal text-v2-fg-secondary">
                          {" "}
                          ({gameTextValue(row.partName)})
                        </span>
                      ) : null}
                    </div>
                  </div>
                  {isUpcomingRelease(row.releasedAt, now) ? (
                    <div className="flex justify-end pt-px">
                      <UpcomingLabel />
                    </div>
                  ) : (
                    <div />
                  )}
                </div>
              ))}
            </StoryListBlock>
          </section>
        );
      })}
    </div>
  );
}

const SKELETON_YEARS = [
  [
    ["30%", "70%"],
    ["40%", "55%"],
    ["28%", "80%"],
    ["36%", "62%"],
  ],
  [
    ["30%", "70%"],
    ["40%", "55%"],
    ["28%", "80%"],
  ],
];

export function MainStoryReleaseOrderSkeleton() {
  return (
    <div aria-hidden="true">
      {SKELETON_YEARS.map((rows, yearIndex) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed skeleton
        <div key={yearIndex}>
          <div className={cn("mb-2 py-1.5", yearIndex > 0 && "mt-5")}>
            <Skeleton className="h-4.5 w-14" />
          </div>
          <StoryListBlock>
            {rows.map(([typeWidth, titleWidth], rowIndex) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a fixed skeleton
              <div key={rowIndex} className={releaseRowClassName}>
                <Skeleton className="mt-0.75 h-3.5 w-[2.6rem]" />
                <div>
                  <div style={{ width: typeWidth }}>
                    <Skeleton className="mt-0.75 h-3" />
                  </div>
                  <div style={{ width: titleWidth }}>
                    <Skeleton className="mt-1.5 h-3.5" />
                  </div>
                </div>
                <div />
              </div>
            ))}
          </StoryListBlock>
        </div>
      ))}
    </div>
  );
}
