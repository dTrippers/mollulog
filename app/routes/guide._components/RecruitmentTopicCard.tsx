import { ChevronRightIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router";
import { getV2LinkTransitionProps } from "~/components/v2/layout/screen-transition";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { GUIDE_STACK_PICKUP_GUARANTEE, GUIDE_STACK_STAR3_GUARANTEE } from "~/domain/recruitment-guide";
import { cn } from "~/lib/utils";
import { RECRUITMENT_GUIDE_QUESTIONS, recruitmentQuestionHref } from "./recruitment-guide-content";

// A stack past the 100 that guarantees a ★3 student and short of the 200, only to show what a stack is.
const EXAMPLE_STACK = 120;

// The stack as a bar with its two guarantees marked. It only illustrates the topic's subject; the numbers come from
// the topic itself.
function StackMiniature() {
  const percent = (value: number) => `${(value / GUIDE_STACK_PICKUP_GUARANTEE) * 100}%`;
  return (
    <div aria-hidden="true" className="rounded-md bg-v2-inset px-4 pt-4 pb-5 tabular-nums">
      <span className="text-xs text-v2-fg-tertiary">스택</span>
      <div className="relative mt-12 h-4.5 rounded-full bg-v2-surface">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-v2-accent"
          style={{ width: percent(EXAMPLE_STACK) }}
        />
        <div className="absolute inset-y-0 w-0.5 bg-v2-surface" style={{ left: percent(GUIDE_STACK_STAR3_GUARANTEE) }}>
          <span className="absolute right-0 bottom-7 translate-x-1/2 text-center text-xs leading-snug whitespace-nowrap text-v2-accent">
            <b className="block text-[0.9375rem] font-semibold">{GUIDE_STACK_STAR3_GUARANTEE}</b>★3 확정
          </span>
        </div>
        <span className="absolute right-0 bottom-7 text-right text-xs leading-snug whitespace-nowrap text-v2-fg-tertiary">
          <b className="block text-[0.9375rem] font-semibold text-v2-fg-secondary">{GUIDE_STACK_PICKUP_GUARANTEE}</b>
          픽업 확정
        </span>
      </div>
    </div>
  );
}

// The recruitment topic on /guide: its five questions, each leading to its place on the topic screen.
export function RecruitmentTopicCard() {
  return (
    <section
      aria-labelledby="guide-topic-recruitment"
      className="grid items-center gap-5 rounded-lg bg-v2-surface p-4 @min-[48rem]/page-available:grid-cols-[18.75rem_minmax(0,1fr)] @min-[48rem]/page-available:gap-8 @min-[48rem]/page-available:p-6"
    >
      <StackMiniature />
      <div className="min-w-0">
        <h2 id="guide-topic-recruitment" className="text-lg leading-snug font-semibold text-v2-fg">
          모집
        </h2>
        <ul className="mt-2">
          {RECRUITMENT_GUIDE_QUESTIONS.map((question) => (
            <li key={question.id}>
              <Link
                to={recruitmentQuestionHref(question.id)}
                {...getV2LinkTransitionProps("forward")}
                className={cn(
                  "-mx-2.5 flex items-center justify-between gap-3 rounded-md px-2.5 py-2.5 text-[0.9375rem] break-keep text-v2-fg hover:bg-v2-inset v2-interaction-transition",
                  v2FocusRing,
                )}
              >
                {question.title}
                <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-v2-fg-tertiary" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
