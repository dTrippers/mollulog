import { cn } from "~/lib/utils";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { RECRUITMENT_GUIDE_QUESTIONS } from "../guide._components/recruitment-guide-content";
import { jumpToGuideQuestion } from "./GuideQuestion";

const linkClassName = cn("rounded-md text-v2-fg-secondary hover:text-v2-fg v2-interaction-transition", v2FocusRing);

// The topic's questions as a list to jump along. Where the page has room beside the 48rem reading column (from 60rem) the
// list stands on its right and sticks while the answers scroll; below that it is a row of chips above the first question.
// It is not a PageAside, whose place is left of Main: the answers start right under the page title.
export function QuestionSideNav() {
  return (
    <div className="absolute inset-y-0 left-full ml-8 hidden w-40 @min-[60rem]/page-available:block">
      <nav aria-label="질문 목록" className="sticky top-6 text-sm">
        <p className="px-2.5 pb-1 text-xs font-semibold text-v2-fg-tertiary">질문</p>
        <ul className="grid gap-0.5">
          {RECRUITMENT_GUIDE_QUESTIONS.map((question) => (
            <li key={question.id}>
              <a
                href={`#${question.id}`}
                onClick={(event) => jumpToGuideQuestion(event, question.id)}
                className={cn(linkClassName, "block px-2.5 py-1.5 leading-snug hover:bg-v2-surface")}
              >
                {question.shortTitle}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

export function QuestionChipNav() {
  return (
    <nav aria-label="질문 목록" className="relative -mx-4 mb-8 overflow-x-auto px-4 @min-[60rem]/page-available:hidden">
      <ul className="flex w-max gap-1.5 pb-1">
        {RECRUITMENT_GUIDE_QUESTIONS.map((question) => (
          <li key={question.id}>
            <a
              href={`#${question.id}`}
              onClick={(event) => jumpToGuideQuestion(event, question.id)}
              className={cn(
                linkClassName,
                "block rounded-full bg-v2-surface px-3 py-1.5 text-sm whitespace-nowrap hover:bg-v2-filled-hover",
              )}
            >
              {question.shortTitle}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
