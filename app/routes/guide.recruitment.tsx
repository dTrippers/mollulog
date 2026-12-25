import { ChevronRightIcon, LockClosedIcon } from "@heroicons/react/24/outline";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { Link, useLoaderData } from "react-router";
import { GUIDE_TITLE } from "~/components/v2/layout/navigation/navigation-menu";
import { PageHeader } from "~/components/v2/layout/PageHeader";
import { PageMain } from "~/components/v2/layout/PageMain";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { V2Page } from "~/components/v2/layout/V2Page";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { useSignIn } from "~/contexts/SignInProvider";
import { guideSimulatorPath, selectGuideSimulatorEventUid } from "~/domain/recruitment-guide";
import { nowUtcIso } from "~/lib/date-time";
import { captureServerError, getLogger } from "~/lib/observability.server";
import { canonicalLink, socialMeta } from "~/lib/seo";
import { cn } from "~/lib/utils";
import { getFutureContents } from "~/views/futures";
import { getGuideFeatureCards } from "./guide._components/guide-content";
import { useGuideContext } from "./guide._components/guide-context";
import {
  RECRUITMENT_GUIDE_NEXT_FEATURES,
  RECRUITMENT_GUIDE_QUESTION_FEATURES,
  RECRUITMENT_GUIDE_QUESTIONS,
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

const TITLE = "모집";
const SUBTITLE = "블루 아카이브 한국 서버 기준";
// Search results and share cards show these away from the site, so they name the game; the page's own heading is short.
const META_TITLE = "블루 아카이브 모집 가이드: 확률, 스택, 마일리지";
const META_DESCRIPTION =
  "블루 아카이브 한국 서버의 모집 종류와 스택·마일리지 규칙을 이해하고, 픽업 확률과 필요한 청휘석을 직접 계산해 보세요";

export const meta: MetaFunction = ({ location, matches }) => {
  return [
    { title: pageDocumentTitle(`${META_TITLE} | 몰루로그`, { location, matches }) },
    { name: "description", content: META_DESCRIPTION },
    ...socialMeta({ title: META_TITLE, description: META_DESCRIPTION, pathname: location.pathname }),
    canonicalLink(location.pathname),
  ];
};

// The simulator link leads to an event running now. With no such event the link is left out; a failed read leaves it out
// too, but is reported, so the guide still renders.
export const loader = async ({ context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  try {
    const contents = await getFutureContents(env, false, ctx);
    return { simulatorEventUid: selectGuideSimulatorEventUid(contents, nowUtcIso()) };
  } catch (error) {
    const errorContext = { route: "guide.recruitment.loader", operation: "simulator-link" };
    getLogger(env, ctx, { route: errorContext.route }).error(
      "Failed to read the event for the recruitment guide's simulator link",
      error,
      errorContext,
    );
    captureServerError(error, errorContext);
    return { simulatorEventUid: null };
  }
};

const nextCardClassName = cn(
  guidePanelClassName,
  "flex h-full w-full min-w-0 flex-col gap-1 p-3.5 text-left hover:bg-v2-filled-hover v2-interaction-transition",
  v2FocusRing,
);

function NextFeatures({ onSignIn }: { onSignIn: () => void }) {
  const { username } = useGuideContext();
  const cards = getGuideFeatureCards(username, RECRUITMENT_GUIDE_NEXT_FEATURES);
  return (
    <section aria-labelledby="guide-recruitment-next">
      <h2 id="guide-recruitment-next" className="text-lg leading-snug font-semibold text-v2-fg">
        이제 내 모집을 준비해 보세요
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
                    로그인 필요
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
        출처: 블루 아카이브 공식 게임 가이드 ‘[시스템] 모집’, 2026/11/10 업데이트 안내, 한국 서버 게임 데이터 · 확인일
        2026/12/22
      </p>
    </section>
  );
}

export default function RecruitmentGuidePage() {
  const { simulatorEventUid } = useLoaderData<typeof loader>();
  const { username } = useGuideContext();
  const { showSignIn } = useSignIn();
  useHashFocus("[data-guide-question-heading]");
  const [carryOverCard] = getGuideFeatureCards(username, [RECRUITMENT_GUIDE_QUESTION_FEATURES.carryOver]);
  const [costCard] = getGuideFeatureCards(username, [RECRUITMENT_GUIDE_QUESTION_FEATURES.cost]);
  const [types, rate, stackMileage, carryOver, cost] = RECRUITMENT_GUIDE_QUESTIONS;

  return (
    <V2Page width="wide">
      <PageHeader back={{ title: GUIDE_TITLE, to: "/guide" }} title={TITLE} description={SUBTITLE} />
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
                    prompt="실제 픽업 학생으로 미리 모집해 보세요"
                    name="모집 시뮬레이션"
                    action={{ kind: "link", to: guideSimulatorPath(simulatorEventUid) }}
                    onSignIn={showSignIn}
                  />
                ) : null
              }
            />
            <CarryOverQuestion
              id={carryOver.id}
              title={carryOver.title}
              footer={
                <GuideFeatureLink
                  prompt="다음 모집이 어떤 종류인지 확인하세요"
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
                  prompt="모집 시점까지 모을 청휘석을 계산해 보세요"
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
