import { v2FocusRing } from "~/components/v2/layout/styles";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { getRecruitmentGuideQuestions } from "../guide._components/recruitment-guide-content";
import { jumpToGuideQuestion } from "./GuideQuestion";

const linkClassName = cn("rounded-md text-v2-fg-secondary hover:text-v2-fg v2-interaction-transition", v2FocusRing);

const messages = defineMessages({
  ko: { list: "질문 목록", heading: "질문" },
  en: { list: "Question list", heading: "Questions" },
});

// The topic's questions as a list to jump along. From 60rem the list stands on the right of the answers, inside their
// container, and sticks while they scroll; below that it is a row of chips above the first question, which pins under the
// mobile header as a PageToolbar does. GuideQuestion leaves room for the row, 3rem tall, when a jump lands.
// It is not a PageAside, whose place is left of Main: the answers start right under the page title.
export function QuestionSideNav() {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    <div className="hidden w-40 shrink-0 @min-[60rem]/page-available:block">
      <nav aria-label={t.list} className="sticky top-6 text-sm">
        <p className="px-2.5 pb-1 text-xs font-semibold text-v2-fg-tertiary">{t.heading}</p>
        <ul className="grid gap-0.5">
          {getRecruitmentGuideQuestions(language).map((question) => (
            <li key={question.id}>
              <a
                href={`#${question.id}`}
                onClick={(event) => jumpToGuideQuestion(event, question.id)}
                className={cn(linkClassName, "block px-2.5 py-1.5 leading-snug hover:bg-v2-filled-hover")}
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
  const language = useSiteLanguage();
  return (
    <nav
      aria-label={messages[language].list}
      className="sticky top-0 z-20 -mx-4 -mt-2 mb-7 overflow-x-auto bg-v2-canvas/94 px-4 py-2 backdrop-blur-md @min-[40rem]/page-available:bg-v2-surface/94 @min-[60rem]/page-available:hidden"
    >
      <ul className="flex w-max gap-1.5">
        {getRecruitmentGuideQuestions(language).map((question) => (
          <li key={question.id}>
            <a
              href={`#${question.id}`}
              onClick={(event) => jumpToGuideQuestion(event, question.id)}
              className={cn(
                linkClassName,
                "block rounded-full bg-v2-surface @min-[40rem]/page-available:bg-v2-inset px-3 py-1.5 text-sm whitespace-nowrap hover:bg-v2-filled-hover",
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
