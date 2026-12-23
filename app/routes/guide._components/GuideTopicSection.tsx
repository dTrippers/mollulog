import { ChevronRightIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router";
import { getV2LinkTransitionProps } from "~/components/v2/layout/screen-transition";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { cn } from "~/lib/utils";
import { RECRUITMENT_GUIDE_QUESTIONS, recruitmentQuestionHref } from "./recruitment-guide-content";

// The game topics on /guide, one card each. The recruitment card lists its five questions, each leading to its place
// on the topic screen.
export function GuideTopicSection() {
  return (
    <section aria-labelledby="guide-topics" className="mt-3">
      <h2 id="guide-topics" className="text-lg leading-snug font-semibold text-v2-fg">
        게임 시스템 알아보기
      </h2>
      <div className="mt-4 rounded-lg bg-v2-surface p-4 @min-[40rem]/page-available:p-5">
        <h3 className="text-[0.9375rem] leading-snug font-semibold text-v2-fg">모집</h3>
        <ul className="mt-1.5 grid gap-x-8 @min-[48rem]/page-available:grid-cols-2">
          {RECRUITMENT_GUIDE_QUESTIONS.map((question) => (
            <li key={question.id}>
              <Link
                to={recruitmentQuestionHref(question.id)}
                {...getV2LinkTransitionProps("forward")}
                className={cn(
                  "-mx-2.5 flex items-center justify-between gap-3 rounded-md px-2.5 py-2 text-sm break-keep text-v2-fg-secondary hover:bg-v2-inset hover:text-v2-fg v2-interaction-transition",
                  v2FocusRing,
                )}
              >
                {question.title}
                <ChevronRightIcon aria-hidden="true" className="size-3.5 shrink-0 text-v2-fg-tertiary" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
