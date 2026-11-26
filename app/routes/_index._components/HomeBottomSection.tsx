import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { Link } from "react-router";
import StudentPortrait from "~/components/v2/features/students/StudentPortrait";
import { getV2LinkTransitionProps } from "~/components/v2/layout/screen-transition";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { HOME_BIRTHDAY_LIMIT, type HomeBirthday } from "~/domain/home-portal";
import { formatInstant, type UtcIsoString } from "~/lib/date-time";
import { cn } from "~/lib/utils";
import type { Post } from "~/models/post";
import type { HomeSourceResult } from "~/views/home";
import { HomeEmpty, HomeFailureBlock, HomeSection } from "./HomePrimitives";

function birthdayDateLabel(monthDay: string) {
  return monthDay.replace("-", "/");
}

// Birthdays and news share a row from md up, so each block fills its section's height.
export function HomeBirthdaysBlock({
  birthdays,
  onRetry,
}: {
  birthdays: HomeSourceResult<HomeBirthday[]>;
  onRetry: () => void;
}) {
  if (birthdays.status === "error") {
    return <HomeFailureBlock className="flex-1" message="생일을 불러오지 못했어요" onRetry={onRetry} />;
  }
  if (birthdays.data.length === 0) {
    return <HomeEmpty className="flex-1">30일 안에 생일인 학생이 없어요</HomeEmpty>;
  }
  // A full list of HOME_BIRTHDAY_LIMIT entries spreads across the block width, one column each. A shorter list stays
  // left-aligned at its fixed item width. From md up the portraits are 64px, and 40px when the block is too narrow for
  // five 64px columns and their gaps (336px inside the padding); mobile keeps 56px.
  const spread = birthdays.data.length === HOME_BIRTHDAY_LIMIT;
  return (
    <ul
      className={cn(
        "@container/home-birthdays flex-1 content-center gap-1 rounded-lg bg-v2-surface p-v2-block-p",
        spread ? "grid grid-cols-5" : "flex flex-wrap",
      )}
    >
      {birthdays.data.map((birthday) => (
        <li key={birthday.uid} className={cn(spread && "min-w-0")}>
          <Link
            to={`/students/${birthday.uid}`}
            className={cn(
              "flex flex-col items-center rounded-md py-1 text-center hover:bg-v2-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition",
              spread ? "w-full min-w-0" : "w-[4.5rem]",
            )}
          >
            <StudentPortrait
              uid={birthday.uid}
              className="size-14 rounded-full object-cover md:size-16 md:@max-[21rem]/home-birthdays:size-10"
            />
            <span className="mt-1.5 w-full truncate text-xs leading-4 text-v2-fg">
              {birthday.name.replace(/\(.*\)$/, "")}
            </span>
            <span
              className={cn(
                "mt-0.5 text-sm leading-5 font-semibold text-v2-fg tabular-nums",
                "md:@max-[45rem]/home-main:text-[0.8125rem]",
              )}
            >
              {birthdayDateLabel(birthday.monthDay)}
            </span>
            <span
              className={cn(
                "text-xs leading-4 tabular-nums",
                birthday.daysUntil === 0 ? "font-semibold text-v2-fg" : "text-v2-fg-tertiary",
              )}
            >
              {birthday.daysUntil === 0 ? "오늘" : `${birthday.daysUntil}일 후`}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function HomeNewsBlock({
  news,
  timeZone,
  onRetry,
}: {
  news: HomeSourceResult<Post[]>;
  timeZone: string;
  onRetry: () => void;
}) {
  if (news.status === "error") {
    return <HomeFailureBlock className="flex-1" message="소식을 불러오지 못했어요" onRetry={onRetry} />;
  }
  if (news.data.length === 0) {
    return <HomeEmpty className="flex-1">등록된 소식이 없어요</HomeEmpty>;
  }
  return (
    <ul className="flex-1 rounded-lg bg-v2-surface px-2 py-1.5">
      {news.data.map((post) => (
        <li key={post.uid}>
          <Link
            to={`/posts/${post.uid}`}
            prefetch="intent"
            {...getV2LinkTransitionProps("forward")}
            className={`flex min-h-9 items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm text-v2-fg hover:bg-v2-hover ${v2FocusRing} v2-interaction-transition`}
          >
            <span className="min-w-0 truncate">{post.title}</span>
            <time dateTime={post.publishedAt} className="shrink-0 text-xs text-v2-fg-tertiary tabular-nums">
              {formatInstant(post.publishedAt as UtcIsoString, { timeZone, format: "MM/DD" })}
            </time>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// Birthdays and news sit side by side from md up, at the height of the taller one, and stack on mobile.
export function HomeBottomSection({
  birthdays,
  news,
  timeZone,
  onRetryBirthdays,
  onRetryNews,
}: {
  birthdays: HomeSourceResult<HomeBirthday[]>;
  news: HomeSourceResult<Post[]>;
  timeZone: string;
  onRetryBirthdays: () => void;
  onRetryNews: () => void;
}) {
  return (
    <div className="grid gap-v2-section-gap md:grid-cols-2 md:gap-6">
      <HomeSection id="home-birthdays" title="다가오는 생일">
        <HomeBirthdaysBlock birthdays={birthdays} onRetry={onRetryBirthdays} />
      </HomeSection>
      <HomeSection
        id="home-news"
        title="몰루로그 소식"
        action={
          <Link
            to="/news"
            className="inline-flex items-center gap-0.5 text-sm text-v2-fg-secondary hover:text-v2-fg v2-interaction-transition"
          >
            모두 보기
            <ChevronRightIcon aria-hidden="true" className="size-4" />
          </Link>
        }
      >
        <HomeNewsBlock news={news} timeZone={timeZone} onRetry={onRetryNews} />
      </HomeSection>
    </div>
  );
}
