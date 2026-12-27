import { useId, useState } from "react";
import type {
  RaidFormationCard,
  RaidFormationCardVideo,
  RaidFormationSort,
  RaidFormationVideosData,
} from "~/domain/raid-formation";
import { isExtractableRaidType } from "~/domain/timeline-extraction";
import { cn } from "~/lib/utils";
import {
  FormationBossBand,
  FormationGuideItem,
  FormationGuidesHeader,
  FormationParties,
  FormationVideoRow,
  FormationVideosHeader,
  MoreVideosButton,
  ShowAllButton,
} from "./FormationParts";

// The parties a closed card shows. Most formations fit: 85% have at most two parties.
const CLOSED_PARTIES = 2;

// The grid's columns. A card is at most as wide as a party of six at the thumbnails' full 64px: six thumbnails and their
// five 4px gaps, the party number's 10px and its 6px gap, and the card's padding (`v2-block-p`) on both sides, so a
// party of six fills its row. As many columns fit as cards of 21rem and their 16px gaps do; the columns then share the
// width up to that most, and what is left stays at the row's end. Below 21rem one column takes the whole width.
const GRID_COLUMNS = cn(
  "[--formation-card:calc(6*4rem+5*0.25rem+0.625rem+0.375rem+2*var(--spacing-v2-block-p))]",
  "grid-cols-[minmax(0,var(--formation-card))]",
  "@min-[688px]/formations:grid-cols-[repeat(2,minmax(0,var(--formation-card)))]",
  "@min-[1040px]/formations:grid-cols-[repeat(3,minmax(0,var(--formation-card)))]",
  "@min-[1392px]/formations:grid-cols-[repeat(4,minmax(0,var(--formation-card)))]",
  "@min-[1744px]/formations:grid-cols-[repeat(5,minmax(0,var(--formation-card)))]",
  "@min-[2096px]/formations:grid-cols-[repeat(6,minmax(0,var(--formation-card)))]",
  "@min-[2448px]/formations:grid-cols-[repeat(7,minmax(0,var(--formation-card)))]",
  "@min-[2800px]/formations:grid-cols-[repeat(8,minmax(0,var(--formation-card)))]",
);

type CardProps = {
  card: RaidFormationCard;
  sort: RaidFormationSort;
  signedIn: boolean;
  studentName: (uid: string) => string;
  isUnrecruited: (uid: string) => boolean;
  /** Whether the students' names show over their portraits. */
  showNames: boolean;
  /** The page's filters and sort, which the card's next videos follow. */
  videoQuery: URLSearchParams;
  /** Adds "타임라인 만들기" to each video, which goes to the path this gives. */
  createTimelinePath?: (youtubeId: string) => string;
};

// A formation's card. It opens in place: the parties past the second, the guides' list, and the next videos each open
// at the Sensei's request, and the card grows to hold them.
function FormationCard({
  card,
  sort,
  signedIn,
  studentName,
  isUnrecruited,
  showNames,
  videoQuery,
  createTimelinePath,
}: CardProps) {
  const guidesId = useId();
  const [partiesOpen, setPartiesOpen] = useState(false);
  const [guidesOpen, setGuidesOpen] = useState(false);
  const [moreVideos, setMoreVideos] = useState<RaidFormationCardVideo[]>([]);
  const [nextCursor, setNextCursor] = useState(card.nextCursor);
  const [loadState, setLoadState] = useState<"idle" | "pending" | "failed">("idle");
  const videos = [...card.videos, ...moreVideos];
  // A plain request rather than a fetcher: a failed fetcher load replaces the whole page with the route's error screen,
  // while a failure here only concerns this card's next videos.
  const loadMore = async () => {
    if (!nextCursor) return;
    const params = new URLSearchParams(videoQuery);
    params.set("boss", card.boss);
    params.set("defenseType", card.defenseType);
    // Empty for the card of videos whose terrain is unknown, so its next videos stay those.
    params.set("formationTerrain", card.terrain ?? "");
    params.set("key", card.key);
    params.set("after", nextCursor);
    setLoadState("pending");
    try {
      const response = await fetch(`/api/raid-formation-videos?${params}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { videos: loaded, nextCursor: following } = (await response.json()) as RaidFormationVideosData;
      setNextCursor(following);
      setMoreVideos((current) => {
        const seen = new Set(current.map((video) => video.youtubeId));
        return [...current, ...loaded.filter((video) => !seen.has(video.youtubeId))];
      });
      setLoadState("idle");
    } catch {
      setLoadState("failed");
    }
  };
  const hasHiddenParties = card.parties.length > CLOSED_PARTIES;
  const videoCount = Math.max(card.videoCount, videos.length);
  // The cursor tells whether more videos follow; the count is only a hint, as it can be older than the videos.
  const remaining = videoCount - videos.length;
  // The card's parts sit well apart, so the boss, the parties, the guides, and the videos read as separate blocks.
  return (
    <article className="flex h-full min-w-0 flex-col gap-6 rounded-lg bg-v2-surface p-v2-block-p">
      <FormationBossBand
        boss={card.boss}
        bossName={card.bossName}
        terrain={card.terrain}
        defenseType={card.defenseType}
        scoreRange={card.scoreRange}
      />
      <div className="flex flex-col gap-3">
        <FormationParties
          parties={hasHiddenParties && !partiesOpen ? card.parties.slice(0, CLOSED_PARTIES) : card.parties}
          studentName={studentName}
          isUnrecruited={isUnrecruited}
          showNames={showNames}
        />
        {hasHiddenParties ? (
          <ShowAllButton expanded={partiesOpen} onClick={() => setPartiesOpen((open) => !open)} className="self-center">
            {partiesOpen ? "파티 접기" : `${card.parties.length.toLocaleString("ko-KR")}개 파티 모두 보기`}
          </ShowAllButton>
        ) : null}
      </div>
      {card.guides.length > 0 ? (
        <section className="flex flex-col gap-3">
          <FormationGuidesHeader count={card.guides.length}>
            <ShowAllButton
              expanded={guidesOpen}
              controls={guidesId}
              onClick={() => setGuidesOpen((open) => !open)}
              className="ml-auto"
            >
              {guidesOpen ? "공략 접기" : "공략 목록 보기"}
            </ShowAllButton>
          </FormationGuidesHeader>
          <div id={guidesId} hidden={!guidesOpen} className="flex flex-col gap-3">
            {guidesOpen
              ? card.guides.map((guide) => <FormationGuideItem key={guide.uid} guide={guide} signedIn={signedIn} />)
              : null}
          </div>
        </section>
      ) : null}
      {videos.length > 0 ? (
        <section className="flex flex-col gap-3">
          <FormationVideosHeader videoCount={videoCount} newestAt={card.videos[0]?.publishedAt ?? null} sort={sort} />
          <div className="flex flex-col gap-4">
            {videos.map((video) => (
              <FormationVideoRow
                key={video.youtubeId}
                video={video}
                createTimelinePath={
                  isExtractableRaidType(video.raidType) ? createTimelinePath?.(video.youtubeId) : undefined
                }
              />
            ))}
          </div>
          {nextCursor ? (
            <div className="flex flex-col items-center gap-1">
              <MoreVideosButton
                count={remaining > 0 ? remaining : null}
                pending={loadState === "pending"}
                onClick={loadMore}
              />
              {loadState === "failed" ? (
                <p role="alert" className="text-center text-xs text-v2-danger">
                  영상을 불러오지 못했어요. 다시 시도해 주세요.
                </p>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}
    </article>
  );
}

// Rows of cards in the sorted order from left to right. The cards of a row share their top and, while closed, their
// height; a card the Sensei opens grows, and its row with it.
export function FormationCardGrid({ cards, ...cardProps }: Omit<CardProps, "card"> & { cards: RaidFormationCard[] }) {
  // A card's loaded videos belong to the filters and sort they were loaded under, and follow the first videos the page
  // gave the card: when a revalidation brings other first videos (a new video came in), the card starts over from them.
  const queryKey = cardProps.videoQuery.toString();
  return (
    <div className="@container/formations">
      {/* Rows of cards stand further apart than the cards of a row, so the page reads row by row rather than as one mass. */}
      <div className={cn("grid items-stretch justify-start gap-x-4 gap-y-6", GRID_COLUMNS)}>
        {cards.map((card) => (
          <div key={`${card.id}?${queryKey}#${card.nextCursor ?? ""}`} className="min-w-0">
            <FormationCard card={card} {...cardProps} />
          </div>
        ))}
      </div>
    </div>
  );
}
