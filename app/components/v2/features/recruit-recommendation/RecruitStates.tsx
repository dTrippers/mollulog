import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { ArrowPathIcon, CheckCircleIcon, InformationCircleIcon } from "@heroicons/react/24/outline";
import { RECRUIT_GOALS, type RecruitGoal, recruitGoalLabels } from "~/domain/recruit-recommendation";
import { cn } from "~/lib/utils";
import { PageHeader } from "../../layout/PageHeader";
import { v2FocusRing } from "../../layout/styles";
import { PageTitleText } from "../../layout/untranslated-page-title";
import { Button } from "../../primitives/Button";
import { Skeleton } from "../../primitives/Skeleton";
import { StatusNotice } from "../../primitives/StatusNotice";
import { AronaGradientMark } from "../ai/AronaMark";

const goalDescriptions: Record<RecruitGoal, string> = {
  top: "1,000위 안에 들기 위한 필수 조건 확인",
  platinum: "플래티넘 트로피를 획득하기 위한 모집 학생 추천",
  newbie: "높은 순위로 오르기 위한 모집 순서 추천",
};

// A Sensei who never picked a goal picks one here instead of the timeline. The Aside's goal panel picks the same goal.
export function RecruitGoalCards({ onSelect }: { onSelect: (goal: RecruitGoal) => void }) {
  return (
    <section aria-labelledby="recruit-goal-cards-title" className="@container pt-1">
      <h2 id="recruit-goal-cards-title" className="mb-2.5 text-lg font-semibold text-v2-fg">
        목표를 골라 주세요
      </h2>
      <ul className="grid grid-cols-1 gap-2 @xl:grid-cols-3">
        {RECRUIT_GOALS.map((goal) => (
          <li key={goal}>
            <button
              type="button"
              onClick={() => onSelect(goal)}
              className={cn(
                "relative flex h-full w-full cursor-pointer items-center gap-3 rounded-lg bg-v2-surface px-4 py-3.5 text-left",
                "before:pointer-events-none before:absolute before:inset-0 before:rounded-lg before:content-[''] hover:before:bg-v2-hover before:v2-interaction-transition",
                v2FocusRing,
              )}
            >
              <span className="min-w-0 flex-1 self-start">
                <span className="block text-base font-semibold text-v2-fg">{recruitGoalLabels[goal]}</span>
                <span className="mt-0.5 block break-keep text-[0.8125rem] text-v2-fg-secondary">
                  {goalDescriptions[goal]}
                </span>
              </span>
              <ChevronRightIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// The recommendations could not be read. The page keeps its header, and the message never shows the raw error.
export function RecruitLoadFailure({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex justify-center py-12">
      <div role="alert" className="w-full max-w-xl rounded-lg bg-v2-surface p-v2-block-p">
        <p className="text-base font-semibold text-v2-fg">추천 결과를 불러오지 못했어요</p>
        <Button variant="secondary" className="mt-3" onClick={onRetry}>
          <ArrowPathIcon className="size-4" aria-hidden="true" />
          다시 시도
        </Button>
      </div>
    </div>
  );
}

// One line above the timeline when the viewer's own records failed. The screen still works without them.
export function RecruitViewerNotice({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <StatusNotice
      tone="warning"
      boxed
      className="mb-3 items-center"
      action={
        <Button size="sm" onClick={onRetry}>
          <ArrowPathIcon className="size-4" aria-hidden="true" />
          다시 시도
        </Button>
      }
    >
      {message}
    </StatusNotice>
  );
}

// The page's title under the Arona Intelligence name, beside its mark, with the beta disclaimer under it. The
// ErrorBoundary shows the same header.
export function RecruitPageHeader() {
  return (
    <PageHeader
      media={<AronaGradientMark className="size-[3.25rem]" />}
      title={
        <>
          <span className="mb-0.5 block text-[0.8125rem] font-medium text-v2-fg-tertiary">Arona Intelligence</span>
          <PageTitleText>모집 추천 (β)</PageTitleText>
        </>
      }
      meta={<RecruitBetaNotice />}
    />
  );
}

// The beta disclaimer, one quiet line under the page header.
export function RecruitBetaNotice() {
  return (
    <p className="inline-flex items-center gap-[0.3125rem] text-xs break-keep text-v2-fg-tertiary">
      <InformationCircleIcon className="size-3.5 shrink-0" aria-hidden="true" />
      아직 베타 단계라 추천이 정확하지 않을 수 있어요. 참고용으로만 봐주세요.
    </p>
  );
}

export function RecruitAllRecruited() {
  return (
    <div className="mb-2 flex items-center gap-2 rounded-lg bg-v2-surface p-v2-block-p">
      <CheckCircleIcon className="size-5 shrink-0 text-v2-success" aria-hidden="true" />
      <p className="text-base font-semibold text-v2-fg">추천 학생을 모두 모집했어요</p>
    </div>
  );
}

export function RecruitNoPickups() {
  return (
    <div className="rounded-lg bg-v2-surface p-v2-block-p">
      <p className="text-base font-semibold text-v2-fg">다가오는 픽업이 없어요</p>
    </div>
  );
}

const skeletonContents = [
  { key: "first", cards: ["a", "b"] },
  { key: "second", cards: ["a"] },
];

// The timeline's shape while the recommendations load: the summary, a date, content headers and cards in their final
// sizes, so nothing moves much when the values arrive.
export function RecruitTimelineSkeleton() {
  return (
    <div role="status" aria-busy="true" className="@container/timeline">
      <span className="sr-only">추천 결과를 불러오는 중</span>
      <div aria-hidden="true" className="mb-v2-group-gap flex flex-col gap-2.5">
        <div className="flex flex-col gap-3 rounded-lg bg-v2-surface p-v2-block-p">
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-2.5 w-full" />
        </div>
        <Skeleton className="h-4 w-64" />
      </div>
      <Skeleton className="mt-1 mb-3 h-4 w-24" />
      {skeletonContents.map((content) => (
        <div
          key={content.key}
          aria-hidden="true"
          className="grid grid-cols-[minmax(0,1fr)] pb-6 @min-[40rem]/timeline:grid-cols-[2.75rem_minmax(0,1fr)] @min-[40rem]/timeline:gap-x-3.5"
        >
          <Skeleton className="hidden size-11 rounded-md @min-[40rem]/timeline:block" />
          <div className="min-w-0">
            <div className="flex items-start gap-2.5">
              <Skeleton className="size-10 rounded-md @min-[40rem]/timeline:hidden" />
              <div className="min-w-0">
                <Skeleton className="mt-0.5 h-5 w-48" />
                <Skeleton className="mt-1.5 h-3.5 w-40" />
              </div>
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 @min-[40rem]/timeline:grid-cols-2 @min-[72rem]/timeline:grid-cols-3">
              {content.cards.map((card) => (
                <div key={card} className="flex flex-col gap-3 rounded-lg bg-v2-surface p-3">
                  <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
                    <Skeleton className="aspect-[5/6] w-14 sm:w-16" />
                    <div className="min-w-0">
                      <Skeleton className="h-5 w-28" />
                      <Skeleton className="mt-1.5 h-[1.375rem] w-20" />
                    </div>
                  </div>
                  <Skeleton className="h-10 w-full" />
                </div>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
