import { Fragment } from "react";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { buildStoryOrder, formatEpisodeRange, type StoryOrderRow } from "~/domain/story";
import type { UtcIsoString } from "~/lib/date-time";
import { type GameText, gameTextLang, gameTextValue } from "~/lib/game-text";
import type { SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { formatMainStorySeasonTitle, type MainStoryVolume } from "~/models/main-story";
import { StoryDateCell, StoryName, StoryRowSkeleton, StoryTitleText, storyRowClassName } from "./StoryParts";

// The story order view: seasons, each volume one surface block, with a row per chapter, or a chapter heading and a row
// per part when the chapter is split.

export function MainStoryStoryOrder({
  volumes,
  now,
}: {
  volumes: MainStoryVolume<GameText | null>[];
  now: UtcIsoString;
}) {
  const language = useSiteLanguage();
  const seasons = buildStoryOrder(volumes, language);
  return (
    <div>
      {seasons.map((season, index) => (
        <section key={season.season} aria-labelledby={`story-season-${season.season}`}>
          <h2
            id={`story-season-${season.season}`}
            className={cn("mb-2.5 text-base font-bold text-v2-fg", index > 0 && "mt-6")}
          >
            {formatMainStorySeasonTitle(season.season, language)}
          </h2>
          {season.volumes.map((volume) => (
            <section key={volume.uid} className="mb-3 rounded-lg bg-v2-surface p-v2-block-p">
              <h3 className="mb-2 px-2 text-base leading-normal font-semibold text-v2-fg">
                <StoryTitleText title={volume.title} />
              </h3>
              <StoryOrderRows rows={volume.rows} now={now} />
            </section>
          ))}
        </section>
      ))}
    </div>
  );
}

function StoryOrderRows({ rows, now }: { rows: StoryOrderRow[]; now: UtcIsoString }) {
  const language = useSiteLanguage();
  // A chapter starts a group; rows of one chapter sit 2px apart, and chapters 6px.
  return (
    <div>
      {rows.map((row, index) => {
        const startsChapter = row.kind !== "part";
        const spacing = index === 0 ? undefined : startsChapter ? "mt-1.5" : "mt-0.5";
        return <Fragment key={row.key}>{renderRow(row, now, spacing, language)}</Fragment>;
      })}
    </div>
  );
}

function renderRow(row: StoryOrderRow, now: UtcIsoString, spacing: string | undefined, language: SiteLanguage) {
  switch (row.kind) {
    case "chapter":
      return (
        <div className={cn(storyRowClassName, "min-h-8", spacing)}>
          <span className="font-semibold text-v2-fg">
            <StoryTitleText title={row.chapterTitle} />
          </span>
        </div>
      );
    case "chapter-part":
      return (
        <div className={cn(storyRowClassName, spacing)}>
          <StoryName
            name={
              <span className="font-semibold text-v2-fg">
                <StoryTitleText title={row.chapterTitle} />
              </span>
            }
            episodes={formatEpisodeRange(row.part.episodeStart, row.part.episodeEnd, language)}
          />
          <StoryDateCell releasedAt={row.part.koreanRelease?.releasedAt ?? null} now={now} />
        </div>
      );
    case "part":
      return (
        <div className={cn(storyRowClassName, spacing)}>
          <StoryName
            className="pl-3.5"
            name={
              row.part.name ? (
                <span lang={gameTextLang(row.part.name)} className="text-v2-fg">
                  {gameTextValue(row.part.name)}
                </span>
              ) : null
            }
            episodes={formatEpisodeRange(row.part.episodeStart, row.part.episodeEnd, language)}
          />
          <StoryDateCell releasedAt={row.part.koreanRelease?.releasedAt ?? null} now={now} />
        </div>
      );
  }
}

const SKELETON_VOLUMES = [
  ["52%", "38%", "64%"],
  ["52%", "38%", "64%", "44%"],
  ["52%", "38%"],
];

export function MainStoryStoryOrderSkeleton() {
  return (
    <div aria-hidden="true">
      <Skeleton className="mb-2.5 h-5 w-10" />
      {SKELETON_VOLUMES.map((widths, volumeIndex) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed skeleton
        <div key={volumeIndex} className="mb-3 rounded-lg bg-v2-surface p-v2-block-p">
          <Skeleton className="mx-2 mt-0.5 mb-3 h-4.5 w-48" />
          {widths.map((width, rowIndex) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed skeleton
            <StoryRowSkeleton key={rowIndex} width={width} />
          ))}
        </div>
      ))}
    </div>
  );
}
