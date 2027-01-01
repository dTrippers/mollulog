import { PlayIcon } from "@heroicons/react/24/outline";
import type { ReactNode, RefObject } from "react";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { buildExactPartiesPath, compactExactParties } from "~/domain/raid-exact-parties";
import { type PartySlotView, partySlotsFromRank, type RaidPartyStudentMap } from "~/domain/raid-party";
import { trackGoogleAnalyticsEventIfAllowed } from "~/lib/google-analytics-events.client";
import { cn } from "~/lib/utils";
import { messages } from "~/messages/raids/raid-videos-screen";
import { getRaidVideoParties, type RaidVideoItem, raidVideoScoreLabel } from "~/models/raid-videos";
import { v2FocusRing } from "../../layout/styles";
import { v2ButtonClassName } from "../../primitives/Button";
import { Skeleton } from "../../primitives/Skeleton";
import { CreateTimelineLink } from "../timeline-extraction/CreateTimelineLink";
import { RaidPartySlots } from "./RaidPartyCard";
import { writtenTextLang } from "./raid-text";

export type RaidVideosScreenProps = {
  videos: RaidVideoItem[];
  hasMore: boolean;
  isLoading: boolean;
  loadingRef: RefObject<HTMLDivElement | null>;
  allStudents: RaidPartyStudentMap;
  // Null hides which students the Sensei has not recruited.
  recruitedStudentTiers: Record<string, number> | null;
  ranksPath: string;
  raidType: string;
  // The badge a video's formation earns, such as the one of a formation the Sensei can clear.
  tierBadgeFor?: (parties: PartySlotView[][]) => ReactNode;
  emptyText?: string;
  // Adds "타임라인 만들기" to each video, which goes to the path this gives.
  createTimelinePath?: (youtubeId: string) => string;
};

export function RaidVideosScreen({
  videos,
  hasMore,
  isLoading,
  loadingRef,
  allStudents,
  recruitedStudentTiers,
  ranksPath,
  raidType,
  tierBadgeFor,
  emptyText,
  createTimelinePath,
}: RaidVideosScreenProps) {
  const text = messages[useSiteLanguage()];
  return (
    <div className="flex flex-col gap-v2-block-gap">
      {videos.length > 0 ? (
        <ul className="grid gap-v2-block-gap xl:grid-cols-2">
          {videos.map((video) => (
            <li key={video.youtubeId} className="min-w-0">
              <VideoCard
                video={video}
                allStudents={allStudents}
                recruitedStudentTiers={recruitedStudentTiers}
                ranksPath={ranksPath}
                raidType={raidType}
                tierBadgeFor={tierBadgeFor}
                createTimelinePath={createTimelinePath?.(video.youtubeId)}
              />
            </li>
          ))}
        </ul>
      ) : isLoading || hasMore ? (
        <VideosSkeleton />
      ) : (
        <p className="rounded-lg bg-v2-surface p-v2-block-p text-center text-sm text-v2-fg-secondary">
          {emptyText ?? text.preparing}
        </p>
      )}
      {hasMore ? (
        <div ref={loadingRef} className="flex justify-center py-6">
          {isLoading && videos.length > 0 ? <VideosSkeleton /> : null}
        </div>
      ) : null}
    </div>
  );
}

function VideosSkeleton() {
  return (
    <div className="grid w-full gap-v2-block-gap xl:grid-cols-2" aria-busy="true">
      <Skeleton className="aspect-video w-full rounded-lg" />
      <Skeleton className="aspect-video w-full rounded-lg" />
    </div>
  );
}

function VideoCard({
  video,
  allStudents,
  recruitedStudentTiers,
  ranksPath,
  raidType,
  tierBadgeFor,
  createTimelinePath,
}: {
  video: RaidVideoItem;
  allStudents: RaidPartyStudentMap;
  recruitedStudentTiers: Record<string, number> | null;
  ranksPath: string;
  raidType: string;
  tierBadgeFor?: (parties: PartySlotView[][]) => ReactNode;
  createTimelinePath?: string;
}) {
  const language = useSiteLanguage();
  const text = messages[language];
  const { title, channelTitle, youtubeId, thumbnailUrl, publishedAt, rankMatch, rankHint } = video;
  const parties = getRaidVideoParties(video);
  const slots = parties.map((party) => partySlotsFromRank(party.slots, allStudents, recruitedStudentTiers));
  const exactParties = compactExactParties(parties.map((party) => party.slots.map((slot) => slot.studentUid)));
  const recordLabel = rankMatch
    ? rankMatch.finalRank > 0
      ? text.finalRank({ rank: rankMatch.finalRank })
      : text.noRank
    : rankHint && rankHint.rank > 0
      ? text.bestRank({ rank: rankHint.rank })
      : null;
  const scoreLabel = raidVideoScoreLabel(video, language);
  const publishedDateLabel = publishedAt ? publishedAt.slice(0, 10).replaceAll("-", "/") : null;

  return (
    // The thumbnail sits beside the title and the record once the card is 22rem wide, and the parties take the card's
    // full width under them, so two cards fit a row on a desktop list.
    <article className="@container flex h-full min-w-0 flex-col gap-3 rounded-lg bg-v2-surface p-v2-block-p">
      <a
        href={`https://www.youtube.com/watch?v=${youtubeId}`}
        onClick={() => trackGoogleAnalyticsEventIfAllowed("raid_video_opened", { raid_type: raidType })}
        target="_blank"
        rel="noopener noreferrer"
        className={cn("group grid gap-3 rounded-md @min-[22rem]:grid-cols-[10rem_minmax(0,1fr)]", v2FocusRing)}
        aria-label={text.watch({ title })}
      >
        <div className="relative aspect-video self-start overflow-hidden rounded-md bg-v2-inset">
          <img src={thumbnailUrl} alt="" className="size-full object-cover" loading="lazy" decoding="async" />
          <span className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-v2-base ease-v2-standard group-hover:opacity-100">
            <span className="flex size-10 items-center justify-center rounded-full bg-v2-scrim text-v2-on-media">
              <PlayIcon className="size-5" aria-hidden="true" />
            </span>
          </span>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <h3
            lang={writtenTextLang(title, language)}
            className="line-clamp-2 text-sm font-semibold break-words text-v2-fg group-hover:underline"
          >
            {title}
          </h3>
          <p lang={writtenTextLang(channelTitle, language)} className="line-clamp-1 text-xs text-v2-fg-secondary">
            {channelTitle}
          </p>
          {recordLabel || scoreLabel || publishedDateLabel ? (
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-v2-fg-secondary tabular-nums">
              {recordLabel ? <span className="font-semibold text-v2-fg">{recordLabel}</span> : null}
              {scoreLabel ? <span>{scoreLabel}</span> : null}
              {publishedDateLabel ? <span>{publishedDateLabel}</span> : null}
            </p>
          ) : null}
        </div>
      </a>
      {slots.length > 0 ? (
        <div className="flex grow flex-col gap-2">
          {tierBadgeFor ? <div className="flex min-h-5 items-center">{tierBadgeFor(slots)}</div> : null}
          {slots.map((party, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: Parties keep their recorded order.
            <RaidPartySlots key={index} slots={party} label={text.party({ number: parties[index].partyIndex + 1 })} />
          ))}
          {exactParties.length > 0 || createTimelinePath ? (
            <div className="mt-auto flex flex-wrap justify-end gap-2 pt-1">
              {createTimelinePath ? <CreateTimelineLink to={createTimelinePath} /> : null}
              {exactParties.length > 0 ? (
                <Link
                  to={buildExactPartiesPath(ranksPath, exactParties)}
                  className={v2ButtonClassName({ variant: "secondary", size: "sm" })}
                >
                  {text.viewRanks}
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <>
          <p className="text-sm text-v2-fg-tertiary">{text.noTeams}</p>
          {createTimelinePath ? (
            <div className="mt-auto flex justify-end pt-1">
              <CreateTimelineLink to={createTimelinePath} />
            </div>
          ) : null}
        </>
      )}
    </article>
  );
}
