import { ChevronRightIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router";
import { getV2LinkTransitionProps } from "~/components/v2/layout/screen-transition";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import {
  getRecruitmentGuideQuestions,
  RECRUITMENT_GUIDE_PATH,
  recruitmentQuestionHref,
} from "./recruitment-guide-content";

const linkClassName = cn(
  "-mx-2.5 rounded-md px-2.5 py-2 break-keep hover:bg-v2-inset v2-interaction-transition",
  v2FocusRing,
);

const messages = defineMessages({
  ko: {
    heading: "게임 시스템 알아보기",
    recruitment: "모집",
    recruitmentSummary: "학생을 모집하는 방법과 스택, 필요한 청휘석",
  },
  en: {
    heading: "Learn the Game Systems",
    recruitment: "Recruitment",
    recruitmentSummary: "How recruiting works, recruitment stacks and the Pyroxenes you need",
  },
});

// The game topics on /guide, one card each. A card's title leads to the top of the topic screen, for reading it through;
// the questions under it each lead to their place on that screen.
export function GuideTopicSection() {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    <section aria-labelledby="guide-topics" className="mt-3">
      <h2 id="guide-topics" className="text-lg leading-snug font-semibold text-v2-fg">
        {t.heading}
      </h2>
      <div className="mt-4 rounded-lg bg-v2-surface p-4 @min-[40rem]/page-available:p-5">
        <Link
          to={RECRUITMENT_GUIDE_PATH}
          {...getV2LinkTransitionProps("forward")}
          className={cn(linkClassName, "-mt-2 block")}
        >
          <h3 className="text-[0.9375rem] leading-snug font-semibold text-v2-fg">
            {t.recruitment}
            <ChevronRightIcon
              aria-hidden="true"
              className="ml-0.5 inline-block size-3.5 align-[-2px] text-v2-fg-tertiary"
            />
          </h3>
          <p className="mt-1 text-[0.8125rem] leading-normal text-v2-fg-secondary">{t.recruitmentSummary}</p>
        </Link>
        <ul className="mt-1.5 grid gap-x-8 @min-[48rem]/page-available:grid-cols-2">
          {getRecruitmentGuideQuestions(language).map((question) => (
            <li key={question.id}>
              <Link
                to={recruitmentQuestionHref(question.id)}
                {...getV2LinkTransitionProps("forward")}
                className={cn(
                  linkClassName,
                  "flex items-center justify-between gap-3 text-sm text-v2-fg-secondary hover:text-v2-fg",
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
