import { ChevronRightIcon } from "@heroicons/react/24/outline";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { GradingTagIcon } from "~/components/v2/features/students/GradingTagIcon";
import type { StudentGradingTimelineItem } from "~/components/v2/features/students/StudentGradingTimeline";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { ProgressBar } from "~/components/v2/primitives/ProgressBar";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { STUDENT_GRADING_TAG_DISPLAY, type StudentGradingTagValue } from "~/models/student-grading-tag";

const messages = defineMessages({
  ko: {
    tags: STUDENT_GRADING_TAG_DISPLAY,
    recent: "최근 평가",
    mine: "나의 평가",
    edit: "내 평가 수정",
    nobody: "아무도 평가를 남기지 않았어요",
    notYet: "아직 평가를 작성하지 않았어요",
    signIn: "로그인 후 학생 평가를 공유해보세요",
    first: "첫 번째 평가를 남겨보세요!",
    write: "평가 작성",
  },
  en: {
    tags: {
      performance: "Strong Performance",
      universal: "Versatile",
      growth: "Fine at Low Stars",
      love: "Favorite",
    },
    recent: "Latest review",
    mine: "My review",
    edit: "Edit my review",
    nobody: "No one has left a review yet.",
    notYet: "You haven't written a review yet.",
    signIn: "Sign in to share your review.",
    first: "Write the first review",
    write: "Write a review",
  },
});

type StudentGradingChartProps = {
  student: { uid: string; name: string };
  tagCounts: Array<{ tag: StudentGradingTagValue; displayName: string; count: number }>;
  noGrading: boolean;
  signedIn: boolean;
  recentReview?: StudentGradingTimelineItem;
  currentUserReview?: StudentGradingTimelineItem;
  showRecentReview?: boolean;
  variant?: "default" | "embedded";
};

export default function StudentGradingChart({
  student,
  tagCounts,
  noGrading,
  signedIn,
  recentReview,
  currentUserReview,
  showRecentReview = true,
  variant = "default",
}: StudentGradingChartProps) {
  const language = useSiteLanguage();
  const t = messages[language];
  const maxCount = Math.max(...tagCounts.map(({ count }) => count), 1);
  // Embedded, the tag rows share one grid: the name and count columns take their widest content and the bar takes the
  // rest.
  const meters = (
    <div className={variant === "embedded" ? "grid grid-cols-[max-content_minmax(3rem,1fr)_max-content] content-center items-center gap-2" : "grid grid-cols-1 gap-2 md:grid-cols-2 md:gap-x-6"}>
      {tagCounts.map(({ tag, count }) => (
        <div key={tag} className={variant === "embedded" ? "contents text-xs leading-[1.43]" : "grid min-w-0 grid-cols-[8.75rem_minmax(3rem,1fr)_1.75rem] items-center gap-2 text-xs leading-[1.43]"}>
          <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-v2-fg-secondary">
            <GradingTagIcon tag={tag} size="sm" />
            <span>{t.tags[tag]}</span>
          </span>
          <ProgressBar value={count} max={maxCount} label={`${t.tags[tag]} ${count}`} className="[&::-webkit-progress-value]:bg-v2-fg-secondary [&::-moz-progress-bar]:bg-v2-fg-secondary" />
          <span className="text-right tabular-nums text-v2-fg">{count.toLocaleString(NUMBER_LOCALES[language])}</span>
        </div>
      ))}
    </div>
  );
  const reviews = (
    <div className="flex min-w-0 flex-col gap-4">
      {showRecentReview && recentReview ? (
        <ReviewGroup label={t.recent}>
          <RecentReview review={recentReview} />
        </ReviewGroup>
      ) : null}
      <ReviewGroup label={t.mine}>
        <MyReviewRow
          studentUid={student.uid}
          signedIn={signedIn}
          noGrading={noGrading}
          review={currentUserReview}
        />
      </ReviewGroup>
    </div>
  );

  return (
    <div className="rounded-lg bg-v2-surface p-v2-block-p">
      {variant === "embedded" ? (
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem] md:gap-6">
          {reviews}
          {meters}
        </div>
      ) : (
        <div className="space-y-3">
          {meters}
          <div className="border-t border-v2-divider pt-3">{reviews}</div>
        </div>
      )}
    </div>
  );
}

/** A small heading over its group: "최근 평가" over the latest review, "나의 평가" over the user's own row. */
function ReviewGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs leading-[1.43] text-v2-fg-tertiary">{label}</span>
      {children}
    </div>
  );
}

function ReviewTags({ tags }: { tags: StudentGradingTimelineItem["tags"] }) {
  const t = messages[useSiteLanguage()];
  if (!tags || tags.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs leading-[1.43] text-v2-fg-secondary">
      {tags.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1">
          <GradingTagIcon tag={tag} size="xs" />
          {t.tags[tag]}
        </span>
      ))}
    </span>
  );
}

/** The latest review as the 평가 tab lists one: the name line, the comment, then the tags. Not pressable. */
function RecentReview({ review }: { review: StudentGradingTimelineItem }) {
  // What visitors wrote stays as written.
  const commentLang = useSiteLanguage() === "ko" ? undefined : "ko";
  const comment = review.comment?.trim();
  return (
    <div className="flex min-w-0 flex-col gap-0.5 text-sm leading-[1.43]">
      <span className="truncate font-medium text-v2-fg">{`@${review.user.username}`}</span>
      {comment ? <span lang={commentLang} className="truncate text-v2-fg">{comment}</span> : null}
      <ReviewTags tags={review.tags} />
    </div>
  );
}

/**
 * The user's own review as one pressable row with a trailing chevron: the review's comment and tags, "내 평가 수정"
 * when the review has neither, or the guide sentence and its action when there is no review. Signed out, it opens the
 * sign-in dialog; otherwise it goes to the grading page.
 */
function MyReviewRow({
  studentUid,
  signedIn,
  noGrading,
  review,
}: {
  studentUid: string;
  signedIn: boolean;
  noGrading: boolean;
  review?: StudentGradingTimelineItem;
}) {
  const { showSignIn } = useSignIn();
  const language = useSiteLanguage();
  const t = messages[language];
  let content: ReactNode;
  if (review) {
    const comment = review.comment?.trim();
    const hasTags = Boolean(review.tags && review.tags.length > 0);
    content =
      comment || hasTags ? (
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {comment ? <span lang={language === "ko" ? undefined : "ko"} className="truncate text-v2-fg">{comment}</span> : null}
          <ReviewTags tags={review.tags} />
        </span>
      ) : (
        <span className="min-w-0 flex-1 text-v2-fg-secondary">{t.edit}</span>
      );
  } else {
    const title = signedIn ? (noGrading ? t.nobody : t.notYet) : t.signIn;
    content = (
      <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
        <span className="min-w-0 break-keep text-v2-fg-secondary">{title}</span>
        <span className="min-w-0 break-keep font-medium text-v2-fg">{noGrading ? t.first : t.write}</span>
      </span>
    );
  }
  const className = cn(
    "flex min-h-v2-row-min w-full min-w-0 cursor-pointer items-center gap-2 rounded-md bg-v2-inset py-2 pr-2 pl-3 text-left text-sm leading-[1.43] hover:bg-v2-filled-hover active:bg-v2-filled-hover v2-interaction-transition",
    v2FocusRing,
  );
  const chevron = <ChevronRightIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />;
  return signedIn ? (
    <Link to={`/students/${studentUid}/grade`} className={className}>
      {content}
      {chevron}
    </Link>
  ) : (
    <button type="button" className={className} onClick={() => showSignIn()}>
      {content}
      {chevron}
    </button>
  );
}
