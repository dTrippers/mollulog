import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { HomeSection } from "./HomePrimitives";

// The loading state keeps the page's structure: each section title is real, and its blocks are placeholders of the same
// shapes as the loaded blocks. The whole state is hidden from assistive technology.

const messages = defineMessages({
  ko: {
    events: "이벤트",
    recruitment: "학생 모집",
    raids: "레이드",
    content: "그 외 컨텐츠",
    birthdays: "다가오는 생일",
    news: "몰루로그 소식",
  },
  en: {
    events: "Events",
    recruitment: "Student Recruitment",
    raids: "Raids",
    content: "Other Content",
    birthdays: "Upcoming Birthdays",
    news: "MolluLog News",
  },
});

// The label row of a tile: the label, then the chip at the right.
function LabelRowSkeleton({ labelClassName, chipClassName }: { labelClassName: string; chipClassName: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Skeleton className={`h-3 rounded-md ${labelClassName}`} />
      <Skeleton className={`h-[1.375rem] rounded-full ${chipClassName}`} />
    </div>
  );
}

// The recruitment group: its label row, then two student cards.
function RecruitmentSkeleton() {
  return (
    <div className="flex flex-col gap-2.5 rounded-lg bg-v2-surface p-v2-block-p md:gap-3">
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-3.5 w-40 rounded-md" />
        <Skeleton className="h-[1.375rem] w-16 rounded-full" />
      </div>
      <div className="flex gap-3">
        <Skeleton className="h-[12.8125rem] w-28 rounded-lg" />
        <Skeleton className="h-[12.8125rem] w-28 rounded-lg" />
      </div>
    </div>
  );
}

// A raid tile: the label row, the name, and the detail line.
function RaidTileSkeleton() {
  return (
    <div className="flex min-h-24 min-w-0 flex-col justify-center gap-1 rounded-lg bg-v2-surface px-3.5 py-3 md:p-4">
      <LabelRowSkeleton labelClassName="w-[5.625rem]" chipClassName="w-16" />
      <Skeleton className="h-[1.125rem] w-[70%] rounded-md" />
      <Skeleton className="h-3 w-1/2 rounded-md" />
    </div>
  );
}

// A tile of the other contents: the label row, the name, and the detail line.
function TileSkeleton() {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg bg-v2-surface p-v2-block-p">
      <LabelRowSkeleton labelClassName="w-20" chipClassName="w-14" />
      <Skeleton className="h-[1.125rem] w-3/4 rounded-md" />
      <Skeleton className="h-3 w-[45%] rounded-md" />
    </div>
  );
}

// Five birthday entries: a portrait, the name, and the date, in the loaded grid.
function BirthdaySkeleton() {
  return (
    <div className="@container/home-birthdays grid grid-cols-5 gap-1 rounded-lg bg-v2-surface p-v2-block-p">
      {[0, 1, 2, 3, 4].map((index) => (
        <div key={index} className="flex min-w-0 flex-col items-center py-1">
          <Skeleton className="size-14 rounded-full md:size-16 md:@max-[21rem]/home-birthdays:size-10" />
          <Skeleton className="mt-1.5 h-3 w-10 rounded" />
          <Skeleton className="mt-1 h-4 w-11 rounded" />
        </div>
      ))}
    </div>
  );
}

// Five news rows: a title on the left and the date on the right.
function NewsSkeleton() {
  return (
    <div className="rounded-lg bg-v2-surface px-2 py-1.5">
      {[0, 1, 2, 3, 4].map((index) => (
        <div key={index} className="flex min-h-9 items-center justify-between gap-3 px-2 py-1.5">
          <Skeleton className="h-3.5 w-[70%] rounded-md" />
          <Skeleton className="h-3 w-9 shrink-0 rounded-md" />
        </div>
      ))}
    </div>
  );
}

// The main column in section order, as the loaded column: events, recruitment, raids, other contents, then the bottom pair.
export function HomeMainSkeleton() {
  const t = messages[useSiteLanguage()];
  return (
    <div aria-hidden="true" className="flex min-w-0 flex-col gap-v2-section-gap">
      <HomeSection id="home-skeleton-events" title={t.events}>
        <Skeleton className="aspect-[2/1] w-full rounded-lg" />
      </HomeSection>
      <HomeSection id="home-skeleton-recruitment" title={t.recruitment}>
        <RecruitmentSkeleton />
      </HomeSection>
      <HomeSection id="home-skeleton-raids" title={t.raids}>
        <div className="grid gap-2 md:grid-cols-2">
          <RaidTileSkeleton />
          <RaidTileSkeleton />
        </div>
      </HomeSection>
      <HomeSection id="home-skeleton-content" title={t.content}>
        <div className="grid gap-2 md:grid-cols-3">
          <TileSkeleton />
          <TileSkeleton />
          <TileSkeleton />
        </div>
      </HomeSection>
      <HomeBottomSkeleton />
    </div>
  );
}

// The birthdays and news pair: side by side from md up, each at its own height, stacked on mobile, with the real section titles.
export function HomeBottomSkeleton() {
  const t = messages[useSiteLanguage()];
  return (
    <div aria-hidden="true" className="grid gap-v2-section-gap md:grid-cols-2 md:items-start md:gap-6">
      <HomeSection id="home-skeleton-birthdays" title={t.birthdays}>
        <BirthdaySkeleton />
      </HomeSection>
      <HomeSection id="home-skeleton-news" title={t.news}>
        <NewsSkeleton />
      </HomeSection>
    </div>
  );
}

// The feed card's rows: an avatar, then the header line and two text lines.
function FeedRowsSkeleton() {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg bg-v2-surface p-2">
      {[0, 1, 2].map((index) => (
        <div key={index} className="flex gap-2.5 px-2 py-2.5">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-3 w-[60%] rounded-md" />
            <Skeleton className="h-3.5 w-[90%] rounded-md" />
            <Skeleton className="h-3.5 w-[70%] rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

// The video card's rows: a thumbnail, then two text lines.
function VideoRowsSkeleton() {
  return (
    <div className="flex flex-col rounded-lg bg-v2-surface p-1.5">
      {[0, 1, 2].map((index) => (
        <div key={index} className="flex gap-3 p-2">
          <Skeleton className="aspect-video w-24 shrink-0 rounded-md" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-full rounded-md" />
            <Skeleton className="h-3 w-[60%] rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

// Match the loaded aside sections: title above the content card.
export function HomeAsideSkeleton({ title, variant }: { title: string; variant: "feed" | "video" }) {
  return (
    <div aria-hidden="true">
      <HomeSection id={`home-skeleton-${variant}`} title={title}>
        {variant === "feed" ? <FeedRowsSkeleton /> : <VideoRowsSkeleton />}
      </HomeSection>
    </div>
  );
}
