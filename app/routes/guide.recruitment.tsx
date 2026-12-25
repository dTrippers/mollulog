import { ChevronRightIcon, LockClosedIcon } from "@heroicons/react/24/outline";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { Link, useLoaderData } from "react-router";
import { navigationMenuMessages } from "~/components/v2/layout/navigation/navigation-menu-messages";
import { PageHeader } from "~/components/v2/layout/PageHeader";
import { PageMain } from "~/components/v2/layout/PageMain";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { V2Page } from "~/components/v2/layout/V2Page";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { GUIDE_CARRY_OVER_ROWS, guideSimulatorPath, selectGuideSimulatorEventUid } from "~/domain/recruitment-guide";
import { nowUtcIso } from "~/lib/date-time";
import type { GameText } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { captureServerError, getLogger } from "~/lib/observability.server";
import { localizedPageLinks, metaSiteLanguage, socialMeta } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { getEnglishStudentNamesByUid } from "~/models/student-directory";
import { getFutureContents } from "~/views/futures";
import { getGuideFeatureCards } from "./guide._components/guide-content";
import { useGuideContext } from "./guide._components/guide-context";
import {
  getRecruitmentGuideQuestions,
  RECRUITMENT_GUIDE_NEXT_FEATURES,
  RECRUITMENT_GUIDE_QUESTION_FEATURES,
} from "./guide._components/recruitment-guide-content";
import { useHashFocus } from "./guide._components/use-hash-focus";
import { CostQuestion } from "./guide.recruitment._components/CostQuestion";
import { GuideFeatureLink, guidePanelClassName } from "./guide.recruitment._components/GuideQuestion";
import { QuestionChipNav, QuestionSideNav } from "./guide.recruitment._components/QuestionNav";
import { RateQuestion } from "./guide.recruitment._components/RateQuestion";
import {
  CarryOverQuestion,
  StackMileageQuestion,
  TypesQuestion,
} from "./guide.recruitment._components/StaticQuestions";

const messages = defineMessages({
  ko: {
    title: "모집",
    subtitle: "블루 아카이브 한국 서버 기준",
    metaTitle: "블루 아카이브 모집 가이드: 확률, 스택, 마일리지",
    documentTitle: "블루 아카이브 모집 가이드: 확률, 스택, 마일리지 | 몰루로그",
    metaDescription:
      "블루 아카이브 한국 서버의 모집 종류와 스택·마일리지 규칙을 이해하고, 픽업 확률과 필요한 청휘석을 직접 계산해 보세요",
    signInRequired: "로그인 필요",
    nextHeading: "이제 내 모집을 준비해 보세요",
    sourcesBefore: "출처: 블루 아카이브 공식 게임 가이드 ",
    sourcesAfter: ", 2026/11/10 업데이트 안내, 한국 서버 게임 데이터 · 확인일 2026/12/22",
    simulatorPrompt: "실제 픽업 학생으로 미리 모집해 보세요",
    simulatorName: "모집 시뮬레이션",
    carryOverPrompt: "다음 모집이 어떤 종류인지 확인하세요",
    costPrompt: "모집 시점까지 모을 청휘석을 계산해 보세요",
  },
  en: {
    title: "Recruitment",
    subtitle: "Based on the Korean server",
    metaTitle: "Blue Archive Recruitment Guide: Rates, Charge and Mileage",
    documentTitle: "Blue Archive Recruitment Guide: Rates, Charge and Mileage | MolluLog",
    metaDescription:
      "Learn the recruitment types and the Recruitment Charge and Mileage rules of the Blue Archive Korean server, and calculate Pick-Up rates and the Pyroxenes you need.",
    signInRequired: "Sign-in required",
    nextHeading: "Now plan your own recruitment",
    sourcesBefore: "Sources: the official Blue Archive game guide in Korean, ",
    sourcesAfter: ", the November 10, 2026 update notice and Korean server game data · Checked December 22, 2026",
    simulatorPrompt: "Practice with a real Pick-Up",
    simulatorName: "Recruitment Simulator",
    carryOverPrompt: "See what kind of recruitment comes next",
    costPrompt: "Calculate the Pyroxenes you'll have by then",
  },
});

// The title of the official game guide the answers come from. It is Korean, the language the guide is published in.
const SOURCE_GUIDE_TITLE = "‘[시스템] 모집’";

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  const t = messages[language];
  return [
    { title: t.documentTitle },
    { name: "description", content: t.metaDescription },
    ...socialMeta({ title: t.metaTitle, description: t.metaDescription, pathname: location.pathname, language }),
    ...localizedPageLinks(location.pathname, language),
  ];
};

// The simulator link leads to an event running now. With no such event the link is left out; a failed read leaves it out
// too, but is reported, so the guide still renders. The English page also reads the names of the carry-over example's
// students; the Korean page shows the names recorded with the example.
export const loader = async ({ request, context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const reportFailure = (operation: string, message: string, error: unknown) => {
    const errorContext = { route: "guide.recruitment.loader", operation };
    getLogger(env, ctx, { route: errorContext.route }).error(message, error, errorContext);
    captureServerError(error, errorContext);
  };

  const readSimulatorEventUid = async () => {
    try {
      return selectGuideSimulatorEventUid(await getFutureContents(env, false, ctx), nowUtcIso());
    } catch (error) {
      reportFailure("simulator-link", "Failed to read the event for the recruitment guide's simulator link", error);
      return null;
    }
  };

  const readStudentNames = async (): Promise<Record<string, GameText | null> | null> => {
    if (parseSiteAddress(new URL(request.url).pathname).language !== "en") return null;
    try {
      const names = await getEnglishStudentNamesByUid(env);
      const uids = GUIDE_CARRY_OVER_ROWS.flatMap((row) => [...row.recruited, ...row.next.flatMap((n) => n.students)]);
      return Object.fromEntries(uids.map(({ uid }) => [uid, names.get(uid) ?? null]));
    } catch (error) {
      reportFailure("student-names", "Failed to read the English student names for the recruitment guide", error);
      return {};
    }
  };

  const [simulatorEventUid, studentNames] = await Promise.all([readSimulatorEventUid(), readStudentNames()]);
  return { simulatorEventUid, ...(studentNames ? { studentNames } : {}) };
};

const nextCardClassName = cn(
  guidePanelClassName,
  "flex h-full w-full min-w-0 flex-col gap-1 p-3.5 text-left hover:bg-v2-filled-hover v2-interaction-transition",
  v2FocusRing,
);

function NextFeatures({ onSignIn }: { onSignIn: () => void }) {
  const { username } = useGuideContext();
  const language = useSiteLanguage();
  const t = messages[language];
  const cards = getGuideFeatureCards(username, RECRUITMENT_GUIDE_NEXT_FEATURES, language);
  return (
    <section aria-labelledby="guide-recruitment-next">
      <h2 id="guide-recruitment-next" className="text-lg leading-snug font-semibold text-v2-fg">
        {t.nextHeading}
      </h2>
      <ul className="mt-3 grid gap-2.5 @min-[34rem]/guide:grid-cols-3">
        {cards.map((card) => {
          const content = (
            <>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-[0.9375rem] leading-snug font-semibold text-v2-fg">
                  {card.name}
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="ml-0.5 inline-block size-3.5 align-[-2px] text-v2-fg-tertiary"
                  />
                </span>
                {card.action.kind === "sign-in" ? (
                  <span className="inline-flex items-center gap-0.75 text-xs whitespace-nowrap text-v2-fg-tertiary">
                    <LockClosedIcon aria-hidden="true" className="size-3" />
                    {t.signInRequired}
                  </span>
                ) : null}
              </span>
              <span className="block text-[0.8125rem] leading-normal break-keep text-v2-fg-secondary">
                {card.description}
              </span>
            </>
          );
          return (
            <li key={card.menuId} className="min-w-0">
              {card.action.kind === "sign-in" ? (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  className={cn(nextCardClassName, "cursor-pointer")}
                  onClick={onSignIn}
                >
                  {content}
                </button>
              ) : (
                <Link to={card.action.to} className={nextCardClassName}>
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-6 max-w-prose text-[0.8125rem] leading-normal break-keep text-v2-fg-tertiary">
        {t.sourcesBefore}
        {language === "en" ? <span lang="ko">{SOURCE_GUIDE_TITLE}</span> : SOURCE_GUIDE_TITLE}
        {t.sourcesAfter}
      </p>
    </section>
  );
}

export default function RecruitmentGuidePage() {
  const { simulatorEventUid, studentNames } = useLoaderData<typeof loader>();
  const language = useSiteLanguage();
  const t = messages[language];
  const { username } = useGuideContext();
  const { showSignIn } = useSignIn();
  useHashFocus("[data-guide-question-heading]");
  const [carryOverCard] = getGuideFeatureCards(username, [RECRUITMENT_GUIDE_QUESTION_FEATURES.carryOver], language);
  const [costCard] = getGuideFeatureCards(username, [RECRUITMENT_GUIDE_QUESTION_FEATURES.cost], language);
  const [types, rate, stackMileage, carryOver, cost] = getRecruitmentGuideQuestions(language);

  return (
    <V2Page width="wide">
      <PageHeader
        back={{ title: navigationMenuMessages[language].menus.guide.name, to: "/guide" }}
        title={t.title}
        description={t.subtitle}
      />
      <PageMain>
        {/* One container holds the answers and the question list, at the answers' 48rem reading width and the list's own. */}
        <div className="mb-12 max-w-5xl @min-[40rem]/page-available:rounded-lg @min-[40rem]/page-available:bg-v2-surface @min-[40rem]/page-available:p-8 @min-[60rem]/page-available:flex @min-[60rem]/page-available:gap-8">
          <div className="@container/guide min-w-0 flex-1 [&>section+section]:mt-14">
            <QuestionChipNav />
            <TypesQuestion id={types.id} title={types.title} />
            <RateQuestion id={rate.id} title={rate.title} />
            <StackMileageQuestion
              id={stackMileage.id}
              title={stackMileage.title}
              footer={
                simulatorEventUid ? (
                  <GuideFeatureLink
                    prompt={t.simulatorPrompt}
                    name={t.simulatorName}
                    action={{ kind: "link", to: guideSimulatorPath(simulatorEventUid) }}
                    onSignIn={showSignIn}
                  />
                ) : null
              }
            />
            <CarryOverQuestion
              id={carryOver.id}
              title={carryOver.title}
              studentNames={studentNames ?? null}
              footer={
                <GuideFeatureLink
                  prompt={t.carryOverPrompt}
                  name={carryOverCard.name}
                  action={carryOverCard.action}
                  onSignIn={showSignIn}
                />
              }
            />
            <CostQuestion
              id={cost.id}
              title={cost.title}
              footer={
                <GuideFeatureLink
                  prompt={t.costPrompt}
                  name={costCard.name}
                  action={costCard.action}
                  onSignIn={showSignIn}
                />
              }
            />
            <NextFeatures onSignIn={showSignIn} />
          </div>
          <QuestionSideNav />
        </div>
      </PageMain>
    </V2Page>
  );
}
