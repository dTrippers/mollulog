import { ArrowPathIcon, ChevronRightIcon, HeartIcon, PlusIcon } from "@heroicons/react/16/solid";
import { LightBulbIcon, StarIcon } from "@heroicons/react/24/outline";
import { type ReactNode, useEffect, useState } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { Link, useLoaderData, useOutletContext, useRevalidator } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { SenseiAvatar } from "~/components/v2/features/comments/SenseiAvatar";
import StudentPortrait from "~/components/v2/features/students/StudentPortrait";
import { splitVisibleStudentName } from "~/components/v2/features/students/split-student-name";
import {
  mobileNavigationSettingsAnchorId,
  useMobileNavigationSettingsArrival,
} from "~/components/v2/layout/navigation/mobile-navigation-tutorial";
import { NavigationDotMark, navigationDotMessages } from "~/components/v2/layout/navigation/NavigationDotMark";
import {
  getMoreNavigationSections,
  guideMessages,
  localizedBadgeOverride,
  type MoreNavigationSection,
  type NavigationItem,
} from "~/components/v2/layout/navigation/navigation-menu";
import { navigationMenuMessages } from "~/components/v2/layout/navigation/navigation-menu-messages";
import { PageHeader } from "~/components/v2/layout/PageHeader";
import { PageMain } from "~/components/v2/layout/PageMain";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { V2Page } from "~/components/v2/layout/V2Page";
import { Button, v2ButtonClassName } from "~/components/v2/primitives/Button";
import { LiveDot } from "~/components/v2/primitives/LiveDot";
import { Sheet } from "~/components/v2/primitives/Sheet";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  MOBILE_NAVIGATION_IDS,
  type MobileNavigationId,
  type MobileNavigationPair,
  normalizeMobileNavigationIds,
} from "~/domain/mobile-navigation";
import { applyMenuBadgeOverride, type NavigationDot } from "~/domain/navigation-menu-badges";
import { type GameText, gameTextLang, gameTextValue } from "~/lib/game-text";
import { trackGoogleAnalyticsEventIfAllowed } from "~/lib/google-analytics-events.client";
import { defineMessages } from "~/lib/messages";
import { submitPreference } from "~/lib/preference-submission.client";
import { localizedPageLinks, metaSiteLanguage, socialMeta } from "~/lib/seo";
import { parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { resourceImageUrl } from "~/models/assets";
import type { RootOutletContext } from "~/root";
import { getMoreViewData, type MoreAccount, type MoreSummary } from "~/views/more";

type MoreMenuItem = NavigationItem;
type PinnableItem = NavigationItem & { mobileNavigationId: MobileNavigationId };

const PYROXENE_IMAGE_URL = resourceImageUrl("currency", "2");
const PIN_SHEET_ID = "more-bottom-tab-pins";

const englishOrdinal = (n: number) => (n === 3 ? "3rd" : `${n}th`);
const englishCount = (count: number, one: string, many: string) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

const messages = defineMessages({
  ko: {
    documentTitle: "더보기 | 몰루로그",
    description: "몰루로그의 메뉴, 프로필, 설정을 한곳에서 확인하세요.",
    signInTitle: "로그인 후 이용해 보세요",
    signInDescription: "청휘석, 학생 성장, 인연 랭크 등 다양한 데이터를 관리할 수 있어요",
    signIn: "로그인",
    myProfile: "내 프로필",
    retry: "다시 시도",
    summaryFailed: "내 정보를 불러오지 못했어요.",
    recruitedStudents: "모집한 학생",
    studentUnit: "명",
    pickupHistory: "모집 기록",
    pickupHistoryUnit: "건",
    coupons: "쿠폰",
    couponUnit: "개 사용 가능",
    myPlans: "내 계획",
    upcomingRecruitment: "다가오는 모집",
    scheduleToday: "D-0",
    scheduleWithinDay: "D-1",
    scheduleInDays: (days: number) => `D-${days}`,
    enterResources: "현재 보유 재화를 입력해 주세요",
    enterResourcesDescription: "관심 학생 모집 시점의 예상 청휘석을 계산할 수 있어요",
    noFavoriteSchedule: "관심 학생 모집 일정이 없어요",
    expectedPyroxene: "예상 청휘석",
    cannotCalculate: "계산할 수 없어요",
    pyroxeneUnit: "개",
    ticketPrefix: "티켓 ",
    ticketUnit: (_count: number) => "회",
    heldPyroxene: (count: number) => `현재 보유 ${count.toLocaleString()}개`,
    favoritedRecruitments: (count: number) => `관심 모집 ${count.toLocaleString()}건`,
    heldTickets: (count: number) => `티켓 ${count.toLocaleString()}회`,
    openRelationship: "인연 랭크 계산기 열기",
    relationshipCalculator: "인연 랭크 계산기",
    trackedStudents: (count: number) => `${count.toLocaleString()}명의 학생 관리 중`,
    currentRelationship: (level: number) => `현재 인연 랭크 ${level}`,
    noGoals: "목표 없음",
    add: "추가",
    allMenus: "모든 메뉴",
    newNews: "새 소식 있음",
    unreadReplies: "읽지 않은 답변 있음",
    pinTitle: "하단 탭 고정",
    pinDescription: "즐겨찾는 메뉴를 하단 탭에 고정할 수 있어요",
    change: "바꾸기",
    pinMenu: (name: string) => `${name} 고정`,
    chooseReplaced: "하단 탭에서 교체할 메뉴를 선택해 주세요",
    tab: (position: number) => `${position}번째 탭`,
    replaceTab: "이 탭과 교체",
    saveFailed: "저장하지 못했어요.",
    pinnedAt: (name: string, position: number) => `${name}, 현재 ${position}번째 하단 탭에 고정됨`,
    account: "계정",
  },
  en: {
    documentTitle: "More | MolluLog",
    description: "Every MolluLog menu, your profile and your settings in one place.",
    signInTitle: "Sign in to do more with MolluLog",
    signInDescription: "Keep track of your Pyroxenes, student growth, Relationship Ranks and more.",
    signIn: "Sign in",
    myProfile: "My profile",
    retry: "Try again",
    summaryFailed: "We couldn't load your information.",
    recruitedStudents: "Recruited Students",
    studentUnit: "",
    pickupHistory: "Recruitment History",
    pickupHistoryUnit: "",
    coupons: "Coupons",
    couponUnit: " available",
    myPlans: "My Plans",
    upcomingRecruitment: "Upcoming Recruitment",
    scheduleToday: "Today",
    scheduleWithinDay: "Within 24 hours",
    scheduleInDays: (days: number) => `In ${days} days`,
    enterResources: "Enter the resources you have",
    enterResourcesDescription: "See how many Pyroxenes you can expect when your favorite students arrive.",
    noFavoriteSchedule: "No recruitment is scheduled for your favorite students",
    expectedPyroxene: "Expected Pyroxenes",
    cannotCalculate: "Can't calculate",
    pyroxeneUnit: "",
    ticketPrefix: "",
    ticketUnit: (count: number) => (count === 1 ? " ticket pull" : " ticket pulls"),
    heldPyroxene: (count: number) => `${englishCount(count, "Pyroxene", "Pyroxenes")} now`,
    favoritedRecruitments: (count: number) => englishCount(count, "favorite recruitment", "favorite recruitments"),
    heldTickets: (count: number) => englishCount(count, "ticket pull", "ticket pulls"),
    openRelationship: "Open the Relationship Rank Calculator",
    relationshipCalculator: "Relationship Rank Calculator",
    trackedStudents: (count: number) => englishCount(count, "student", "students"),
    currentRelationship: (level: number) => `Current Relationship Rank ${level}`,
    noGoals: "No goals",
    add: "Add",
    allMenus: "All Menus",
    newNews: "new updates",
    unreadReplies: "unread replies",
    pinTitle: "Bottom Tab Pins",
    pinDescription: "Pin the menus you use most to the bottom tabs.",
    change: "Change",
    pinMenu: (name: string) => `Pin ${name}`,
    chooseReplaced: "Choose the bottom tab to replace.",
    tab: (position: number) => `${englishOrdinal(position)} Tab`,
    replaceTab: "Replace this tab",
    saveFailed: "We couldn't save that.",
    pinnedAt: (name: string, position: number) => `${name}, pinned as the ${englishOrdinal(position)} bottom tab`,
    account: "Account",
  },
});

/** The numbers on an English page are written the same way on the server and in every browser. */
function formatNumber(value: number, language: SiteLanguage): string {
  return value.toLocaleString(language === "en" ? "en-US" : undefined);
}

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  const { documentTitle: title, description } = messages[language];
  return [
    { title },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname, language }),
    ...localizedPageLinks(location.pathname, language),
  ];
};

export const loader = async ({ request, context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request);
  return getMoreViewData(env, ctx, sensei, parseSiteAddress(new URL(request.url).pathname).language);
};

export default function MoreIndexPage() {
  const language = useSiteLanguage();
  const { account, summary } = useLoaderData<typeof loader>();
  const { mobileNavigationIds, setMobileNavigationIds, navigationBarContents, isAdmin } =
    useOutletContext<RootOutletContext>();

  const sections = orderMoreSections(
    getMoreNavigationSections({
      language,
      pathname: "/more",
      upcomingEvent: navigationBarContents.upcomingEvent,
      hasOngoingRaid: navigationBarContents.hasOngoingRaid,
      // The coupon account dot sits on the coupon tile of the account summary only.
      hasUnconsumedCoupons: false,
      hasRecentNews: navigationBarContents.hasRecentNews,
      hasUnreadFeedbackReplies: navigationBarContents.hasUnreadFeedbackReplies,
      menuBadgeOverrides: navigationBarContents.menuBadgeOverrides,
      isSignedIn: account !== null,
      isAdmin,
      canUseChat: navigationBarContents.canUseChat,
      currentUsername: account?.username ?? null,
    }),
  );
  const menuSections = sections.filter((section) => section.id !== "settings");
  const settingsItems = sections.find((section) => section.id === "settings")?.items ?? [];
  // When the summary fails, the coupon tile keeps the dot from the navigation's own coupon state.
  const hasUnconsumedCoupons = summary ? summary.availableCouponCount > 0 : navigationBarContents.hasUnconsumedCoupons;

  const guideBadge = applyMenuBadgeOverride(
    "guide",
    {},
    localizedBadgeOverride(navigationBarContents.menuBadgeOverrides?.guide, language),
  );

  return (
    <V2Page width="reading">
      <PageHeader title={navigationMenuMessages[language].menus.more.name} readingWidth />
      <PageMain>
        {/* From a 34rem body width the menus take three columns and show their labels, and the plan cards sit side by
            side. */}
        <div className="@container/more flex flex-col gap-6 pb-6">
          {/* The guide row stays close to the block above it, at the gap of the plan cards. */}
          <div className="flex flex-col gap-2">
            {account ? (
              <AccountSummary account={account} summary={summary} hasUnconsumedCoupons={hasUnconsumedCoupons} />
            ) : (
              <SignInPrompt />
            )}
            <GuideEntry badgeLabel={guideBadge.label} dot={guideBadge.dot} />
          </div>
          {account ? <MyPlans summary={summary} /> : null}
          <AllMenus sections={menuSections} />
          <BottomTabPins
            items={getPinnableItems(sections)}
            mobileNavigationIds={mobileNavigationIds}
            onApply={setMobileNavigationIds}
          />
          {account ? <AccountMenus items={settingsItems} /> : null}
        </div>
      </PageMain>
    </V2Page>
  );
}

// This screen puts 플래너·계산기 first. The other groups keep the catalog order.
function orderMoreSections(sections: MoreNavigationSection[]): MoreNavigationSection[] {
  return [
    ...sections.filter((section) => section.id === "planner"),
    ...sections.filter((section) => section.id !== "planner"),
  ];
}

// The menus that can go on the bottom tabs, in the order of the bottom-tab choices.
function getPinnableItems(sections: MoreNavigationSection[]): PinnableItem[] {
  const order = new Map<MobileNavigationId, number>(MOBILE_NAVIGATION_IDS.map((id, index) => [id, index]));
  return sections
    .flatMap((section) => section.items)
    .filter((item): item is PinnableItem => Boolean(item.mobileNavigationId))
    .sort(
      (a, b) =>
        (order.get(a.mobileNavigationId) ?? Number.POSITIVE_INFINITY) -
        (order.get(b.mobileNavigationId) ?? Number.POSITIVE_INFINITY),
    );
}

function SectionHeading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="mb-2.5 text-base font-semibold text-v2-fg">
      {children}
    </h2>
  );
}

const groupHeadingClassName = "mx-0.5 mb-1.5 text-[0.8125rem] font-semibold text-v2-fg-tertiary";

function SignInPrompt() {
  const { showSignIn } = useSignIn();
  const t = messages[useSiteLanguage()];
  return (
    <section className="flex items-center gap-3 rounded-lg bg-v2-surface p-3.5">
      <SenseiAvatar profileStudentId={null} size="post" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-v2-fg">{t.signInTitle}</p>
        <p className="mt-0.5 text-xs break-keep text-v2-fg-tertiary">{t.signInDescription}</p>
      </div>
      <Button variant="primary" onClick={showSignIn}>
        {t.signIn}
      </Button>
    </section>
  );
}

// 가이드 sits right below the sign-in prompt or the account summary, as a one-line surface row. The
// description shares the line only from a 34rem body width.
function GuideEntry({ badgeLabel, dot }: { badgeLabel?: string; dot?: NavigationDot }) {
  const language = useSiteLanguage();
  const guide = guideMessages[language];
  return (
    <Link
      to="/guide"
      className={cn(
        "flex items-center gap-2.5 rounded-lg bg-v2-surface px-3.5 py-3 hover:bg-v2-inset v2-interaction-transition",
        v2FocusRing,
      )}
      onClick={() => trackGoogleAnalyticsEventIfAllowed("nav_menu_click", { menu_id: "guide", surface: "more" })}
    >
      <LightBulbIcon className="size-5 shrink-0 text-v2-accent" aria-hidden="true" />
      <span className="flex min-w-0 flex-1 items-center gap-x-2">
        <span className="flex shrink-0 items-center gap-x-1.5">
          <span className="text-sm font-semibold text-v2-fg">{navigationMenuMessages[language].menus.guide.name}</span>
          {badgeLabel ? (
            badgeLabel === navigationMenuMessages[language].badges.ongoing ? (
              <LiveLabel />
            ) : (
              <span className="text-xs font-medium text-v2-fg-secondary">{badgeLabel}</span>
            )
          ) : null}
          {dot ? (
            <>
              <NavigationDotMark dot={dot} className="shrink-0" />
              <span className="sr-only">, {navigationDotMessages[language][dot]}</span>
            </>
          ) : null}
        </span>
        <span className="hidden min-w-0 truncate text-xs text-v2-fg-tertiary @min-[34rem]/more:block">
          {guide.description}
        </span>
      </span>
      <ChevronRightIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
    </Link>
  );
}

function AccountSummary({
  account,
  summary,
  hasUnconsumedCoupons,
}: {
  account: MoreAccount;
  summary: MoreSummary | null;
  hasUnconsumedCoupons: boolean;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const revalidator = useRevalidator();
  const retrying = revalidator.state !== "idle";
  return (
    <section className="rounded-lg bg-v2-surface p-3.5">
      <div className="flex items-center gap-3">
        <SenseiAvatar profileStudentId={account.profileStudentId} size="account" />
        <p className="min-w-0 flex-1 truncate text-base font-semibold text-v2-fg">@{account.username}</p>
        <Link to={`/@${account.username}`} className={v2ButtonClassName({ variant: "secondary", size: "sm" })}>
          {t.myProfile}
        </Link>
      </div>
      {summary ? null : (
        <StatusNotice
          tone="danger"
          boxed
          className="mt-3 items-center"
          action={
            <Button size="sm" onClick={() => revalidator.revalidate()} disabled={retrying}>
              <ArrowPathIcon
                className={cn("size-3.5", retrying && "animate-spin motion-reduce:animate-none")}
                aria-hidden="true"
              />
              {t.retry}
            </Button>
          }
        >
          {t.summaryFailed}
        </StatusNotice>
      )}
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <SummaryTile
          to={`/@${account.username}/students`}
          label={t.recruitedStudents}
          value={summary ? <Count value={summary.recruitedStudentCount} unit={t.studentUnit} /> : null}
        />
        <SummaryTile
          to={`/@${account.username}/pickups`}
          label={t.pickupHistory}
          value={summary ? <Count value={summary.pickupHistoryCount} unit={t.pickupHistoryUnit} /> : null}
        />
        <SummaryTile
          to="/coupons"
          label={t.coupons}
          dot={hasUnconsumedCoupons}
          value={summary ? <Count value={summary.availableCouponCount} unit={t.couponUnit} /> : null}
        />
      </div>
    </section>
  );
}

function Count({ value, unit }: { value: number; unit: string }) {
  const language = useSiteLanguage();
  return (
    <>
      <span className="tabular-nums">{formatNumber(value, language)}</span>
      {unit ? <span className="ml-px text-[0.8125rem] font-medium text-v2-fg-secondary">{unit}</span> : null}
    </>
  );
}

function SummaryTile({
  to,
  label,
  value,
  dot = false,
}: {
  to: string;
  label: string;
  // Null when the summary failed to load: the tile stays a link with an empty value, never a zero.
  value: ReactNode | null;
  dot?: boolean;
}) {
  const language = useSiteLanguage();
  return (
    <Link
      to={to}
      className={cn(
        "flex min-w-0 flex-col justify-between rounded-md bg-v2-inset px-2.5 pt-2 pb-2.5 hover:bg-v2-filled-hover v2-interaction-transition",
        v2FocusRing,
      )}
    >
      <span className="flex min-w-0 items-center gap-1 text-xs text-v2-fg-tertiary">
        <span className={language === "ko" ? "truncate" : "leading-4"}>{label}</span>
        {dot ? <NavigationDotMark dot="account" className="shrink-0" /> : null}
        {dot ? <span className="sr-only">, {navigationDotMessages[language].account}</span> : null}
      </span>
      <span className="mt-0.5 min-h-7 text-lg font-semibold text-v2-fg">{value}</span>
    </Link>
  );
}

function MyPlans({ summary }: { summary: MoreSummary | null }) {
  const t = messages[useSiteLanguage()];
  return (
    <section aria-labelledby="more-my-plans">
      <SectionHeading id="more-my-plans">{t.myPlans}</SectionHeading>
      <div className="grid gap-2 @min-[34rem]/more:grid-cols-2">
        <PyroxenePlanCard summary={summary} />
        <RelationshipPlanCard summary={summary} />
      </div>
    </section>
  );
}

const planCardClassName =
  "flex min-w-0 flex-col gap-2.5 rounded-lg bg-v2-surface px-3.5 py-3 hover:bg-v2-inset v2-interaction-transition";

// The title, an optional badge after it, and an optional meta text before the chevron at the right edge.
function PlanCardHeader({ title, badge, meta }: { title: string; badge?: ReactNode; meta?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="shrink-0 text-sm font-semibold text-v2-fg">{title}</span>
      {badge}
      <span className="min-w-0 flex-1 truncate text-right text-xs text-v2-fg-tertiary">{meta}</span>
      <ChevronRightIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
    </div>
  );
}

function PyroxenePlanCard({ summary }: { summary: MoreSummary | null }) {
  const language = useSiteLanguage();
  const t = messages[language];
  const pyroxene = summary?.pyroxene ?? null;
  const nextStudents = pyroxene?.nextStudents ?? [];
  const scheduleLabel = pyroxene?.nextTimelineLabel ?? null;

  return (
    <Link to="/utils/pyroxene" className={cn(planCardClassName, v2FocusRing)}>
      <PlanCardHeader
        title={t.upcomingRecruitment}
        badge={scheduleLabel ? <ScheduleLabel label={scheduleLabel} /> : null}
      />
      {!summary ? null : !pyroxene ? (
        <PlanStatus primary={t.enterResources} secondary={t.enterResourcesDescription} />
      ) : nextStudents.length === 0 ? (
        <PlanStatus primary={t.noFavoriteSchedule} secondary={getHoldingsLine(pyroxene, language)} />
      ) : (
        // When the value does not fit beside the portraits, it moves below them as a whole.
        <div className="flex min-w-0 flex-wrap items-center gap-x-3.5 gap-y-2">
          <div className="flex shrink-0 gap-1.5">
            {nextStudents.map((student) => (
              <MiniPortrait key={student.uid} uid={student.imageUid} name={student.name} />
            ))}
          </div>
          <div className="min-w-0">
            <p className="text-xs text-v2-fg-tertiary">{t.expectedPyroxene}</p>
            {pyroxene.expectedPyroxene === null ? (
              <p className="mt-0.5 text-sm text-v2-fg">{t.cannotCalculate}</p>
            ) : (
              // Each amount keeps its number and unit on one line; only the space around "+" can break.
              <p className="mt-0.5 flex flex-wrap items-center text-[0.9375rem] font-semibold text-v2-fg">
                <span className="flex items-center whitespace-nowrap">
                  <img
                    src={PYROXENE_IMAGE_URL}
                    alt=""
                    className="-my-0.5 mr-1 size-5.5 object-contain"
                    loading="lazy"
                  />
                  <span className="tabular-nums">{formatNumber(pyroxene.expectedPyroxene, language)}</span>
                  {t.pyroxeneUnit ? <PlanUnit>{t.pyroxeneUnit}</PlanUnit> : null}
                </span>
                <span className="mx-1.5 font-medium text-v2-fg-tertiary">+</span>
                <span className="whitespace-nowrap">
                  {t.ticketPrefix ? <PlanUnit>{t.ticketPrefix}</PlanUnit> : null}
                  <span className="tabular-nums">{formatNumber(pyroxene.expectedTicketTrialCount ?? 0, language)}</span>
                  <PlanUnit>{t.ticketUnit(pyroxene.expectedTicketTrialCount ?? 0)}</PlanUnit>
                </span>
              </p>
            )}
          </div>
        </div>
      )}
    </Link>
  );
}

function PlanUnit({ children }: { children: ReactNode }) {
  return <span className="text-[0.84375rem] font-medium text-v2-fg-secondary">{children}</span>;
}

function getHoldingsLine(pyroxene: NonNullable<MoreSummary["pyroxene"]>, language: SiteLanguage): string {
  const t = messages[language];
  const ticketCount = pyroxene.oneTimeTicket + pyroxene.tenTimeTicket * 10;
  const items = [t.heldPyroxene(pyroxene.pyroxene)];
  if (pyroxene.favoritedRecruitmentCount > 0) {
    items.push(t.favoritedRecruitments(pyroxene.favoritedRecruitmentCount));
  } else if (ticketCount > 0) {
    items.push(t.heldTickets(ticketCount));
  }
  return items.join(" / ");
}

function ScheduleLabel({ label }: { label: string }) {
  const t = messages[useSiteLanguage()];
  if (label === "진행중") {
    return <LiveLabel />;
  }
  // The view writes the label as `D-<days>`, with the count rounded up, so 1 is any time in the next 24 hours.
  const days = Number(/^D-(\d+)$/.exec(label)?.[1]);
  const text = Number.isNaN(days)
    ? label
    : days === 0
      ? t.scheduleToday
      : days === 1
        ? t.scheduleWithinDay
        : t.scheduleInDays(days);
  return (
    <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-v2-inset px-2 text-xs font-medium text-v2-fg-secondary tabular-nums">
      {text}
    </span>
  );
}

function LiveLabel({ className }: { className?: string }) {
  const { ongoing } = navigationMenuMessages[useSiteLanguage()].badges;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-v2-live", className)}>
      <LiveDot />
      <span className="min-w-0 truncate">{ongoing}</span>
    </span>
  );
}

function PlanStatus({ primary, secondary }: { primary: string; secondary: string }) {
  return (
    <div className="min-w-0">
      <p className="text-sm break-keep text-v2-fg">{primary}</p>
      <p className="mt-0.5 text-xs break-keep text-v2-fg-tertiary">{secondary}</p>
    </div>
  );
}

// A planned student is one the user registered, so the image goes without a caption. Its name is the alt text.
function getStudentImageLabel(name: GameText): string {
  // Only Korean names carry the older form of a variant that this rewrites.
  if (gameTextLang(name)) return gameTextValue(name);
  const { name: mainName, variant } = splitVisibleStudentName(gameTextValue(name));
  return variant ? `${mainName}(${variant})` : mainName;
}

// A pickup student who is not in the catalog yet has no image, so it shows the unlisted image with its name.
function MiniPortrait({ uid, name }: { uid: string | null; name: GameText | null }) {
  const language = useSiteLanguage();
  const portrait = (
    <StudentPortrait
      uid={uid ?? "unlisted"}
      alt={name ? (language === "ko" ? getStudentImageLabel(name) : gameTextValue(name)) : ""}
      className="h-9 w-7.5 shrink-0 rounded object-cover"
    />
  );
  const lang = gameTextLang(name);
  return lang ? (
    <span lang={lang} className="contents">
      {portrait}
    </span>
  ) : (
    portrait
  );
}

function RelationshipPlanCard({ summary }: { summary: MoreSummary | null }) {
  const language = useSiteLanguage();
  const t = messages[language];
  const relationship = summary?.relationship ?? null;
  const targetStudents = relationship?.targetStudents ?? [];

  return (
    <div className={cn("relative", planCardClassName)}>
      <Link
        to="/utils/relationship"
        aria-label={t.openRelationship}
        className={cn("absolute inset-0 rounded-lg", v2FocusRing)}
      />
      <div className="pointer-events-none relative">
        <PlanCardHeader
          title={t.relationshipCalculator}
          meta={
            relationship && relationship.targetStudentCount > 0
              ? t.trackedStudents(relationship.targetStudentCount)
              : null
          }
        />
      </div>
      {!relationship ? null : targetStudents.length > 0 ? (
        <div className="pointer-events-none relative flex flex-wrap gap-x-4 gap-y-2">
          {targetStudents.map((student) => {
            // A name in another language is read from the image, which is marked with that language.
            const otherLanguage = gameTextLang(student.name) !== undefined;
            const imageLabel = student.name && !otherLanguage ? getStudentImageLabel(student.name) : null;
            const levelLabel = student.currentLevel == null ? null : t.currentRelationship(student.currentLevel);
            return (
              <Link
                key={student.uid}
                to={`/utils/relationship?studentUid=${encodeURIComponent(student.uid)}`}
                aria-label={
                  otherLanguage ? undefined : [imageLabel, levelLabel].filter(Boolean).join(", ") || undefined
                }
                className={cn("pointer-events-auto flex items-center gap-1.5 rounded", v2FocusRing)}
              >
                <MiniPortrait uid={student.uid} name={student.name} />
                {student.currentLevel == null ? null : (
                  <span className="flex items-center gap-0.5 text-[0.8125rem] font-semibold text-v2-fg tabular-nums">
                    <HeartIcon className="size-3.5 text-v2-relationship" aria-hidden="true" />
                    {student.currentLevel}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="pointer-events-none relative flex items-center gap-2 text-xs font-medium text-v2-fg-tertiary">
          <span className="flex size-6 items-center justify-center rounded-full bg-v2-inset">
            <PlusIcon className="size-4" aria-hidden="true" />
          </span>
          {relationship.savedCount > 0 ? t.noGoals : t.add}
        </div>
      )}
    </div>
  );
}

function AllMenus({ sections }: { sections: MoreNavigationSection[] }) {
  const t = messages[useSiteLanguage()];
  return (
    <section aria-labelledby="more-all-menus">
      <SectionHeading id="more-all-menus">{t.allMenus}</SectionHeading>
      <div className="flex flex-col gap-4">
        {sections.map((section) => (
          <div key={section.id}>
            <h3 className={groupHeadingClassName}>{section.name}</h3>
            <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-v2-surface p-1 @min-[34rem]/more:grid-cols-3">
              {section.items.map((item) => (
                <MenuCell key={item.menuId ?? item.to} item={item} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

// Every cell is 36px high, whatever its label, dot, or name length. A long Korean name truncates, and the full name
// stays in the title and the accessible name. English names are longer, so they take a second line instead.
function MenuCell({ item }: { item: MoreMenuItem }) {
  const language = useSiteLanguage();
  const Icon = item.OutlineIcon;
  const content = (
    <>
      <Icon className="size-5 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
      <span className={cn("flex min-w-0 flex-1 items-center", language === "ko" ? "whitespace-nowrap" : "leading-4")}>
        <span className={cn("min-w-0", language === "ko" ? "truncate" : "line-clamp-2")}>{item.name}</span>
        {item.badgeLabel ? <MenuLabel label={item.badgeLabel} /> : null}
        {item.dot ? <NavigationDotMark dot={item.dot} className="ml-1 shrink-0" /> : null}
      </span>
    </>
  );
  const className = "flex h-9 min-w-0 items-center gap-2 rounded-md px-2 text-sm";

  // A disabled menu is not a link, as in the other v2 navigation. Its label is hidden in two columns, so a screen
  // reader gets it from a copy that is there only while the label is hidden.
  if (item.disabled || !item.to) {
    return (
      <div aria-disabled="true" title={item.name} className={cn(className, "text-v2-fg-disabled")}>
        {content}
        {item.badgeLabel ? <span className="sr-only @min-[34rem]/more:hidden">, {item.badgeLabel}</span> : null}
      </div>
    );
  }

  return (
    <Link
      to={item.to}
      title={item.name}
      aria-label={getMoreMenuItemAriaLabel(item, language)}
      className={cn(
        className,
        "text-v2-fg hover:bg-v2-hover active:bg-v2-filled-hover v2-interaction-transition",
        v2FocusRing,
      )}
      onClick={() => {
        if (item.menuId)
          trackGoogleAnalyticsEventIfAllowed("nav_menu_click", { menu_id: item.menuId, surface: "more" });
      }}
    >
      {content}
    </Link>
  );
}

// Two columns hide the label, so a label never makes a cell taller. Three columns show it after the name, and it
// truncates before the name does.
function MenuLabel({ label }: { label: string }) {
  const { ongoing } = navigationMenuMessages[useSiteLanguage()].badges;
  const placement = "ml-1.5 min-w-0 shrink-[1000] hidden @min-[34rem]/more:inline-flex";
  if (label === ongoing) {
    return <LiveLabel className={cn(placement, "overflow-hidden")} />;
  }
  return <span className={cn(placement, "truncate text-xs text-v2-fg-secondary")}>{label}</span>;
}

function getMoreMenuItemAriaLabel(item: MoreMenuItem, language: SiteLanguage): string {
  const t = messages[language];
  const label = item.badgeLabel ? `${item.name}, ${item.badgeLabel}` : item.name;
  if (!item.dot) return label;
  if (item.dot === "attention" && item.to === "/news") return `${label}, ${t.newNews}`;
  if (item.dot === "account" && item.to === "/contact") return `${label}, ${t.unreadReplies}`;
  return `${label}, ${navigationDotMessages[language][item.dot]}`;
}

function BottomTabPins({
  items,
  mobileNavigationIds,
  onApply,
}: {
  items: PinnableItem[];
  mobileNavigationIds: MobileNavigationPair;
  onApply: (ids: MobileNavigationPair) => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const arrival = useMobileNavigationSettingsArrival();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pendingItem, setPendingItem] = useState<PinnableItem | null>(null);
  const [savingSlot, setSavingSlot] = useState<0 | 1 | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const itemsById = new Map(items.map((item) => [item.mobileNavigationId, item]));
  const pinnedItems = mobileNavigationIds.flatMap((id) => {
    const item = itemsById.get(id);
    return item ? [item] : [];
  });
  const isSaving = savingSlot !== null;

  // The slot step replaces the menu list in the same sheet, so focus moves to its title.
  useEffect(() => {
    if (!pendingItem) return;
    document.querySelector<HTMLElement>(`[data-panel-title="${PIN_SHEET_ID}"]`)?.focus();
  }, [pendingItem]);

  const openSheet = () => {
    setPendingItem(null);
    setSaveFailed(false);
    setSheetOpen(true);
  };

  const replaceTab = async (slot: 0 | 1) => {
    if (!pendingItem || mobileNavigationIds.includes(pendingItem.mobileNavigationId)) {
      return;
    }
    const nextIds: MobileNavigationPair = [...normalizeMobileNavigationIds(mobileNavigationIds)];
    nextIds[slot] = pendingItem.mobileNavigationId;
    setSavingSlot(slot);
    setSaveFailed(false);
    try {
      const response = await submitPreference({ mobileNavigationIds: nextIds });
      const result: unknown = await response.json();
      if (!result || typeof result !== "object" || (result as { ok?: unknown }).ok !== true) {
        throw new Error("preference response was not successful");
      }
      onApply(nextIds);
      setSheetOpen(false);
    } catch {
      setSaveFailed(true);
    } finally {
      setSavingSlot(null);
    }
  };

  return (
    <section
      id={mobileNavigationSettingsAnchorId}
      aria-labelledby="more-bottom-tab-pins-title"
      className="relative scroll-mt-[var(--mobile-header-height)]"
    >
      <SectionHeading id="more-bottom-tab-pins-title">{t.pinTitle}</SectionHeading>
      <p className="-mt-1 mb-2.5 text-[0.8125rem] break-keep text-v2-fg-tertiary">{t.pinDescription}</p>
      <div className="flex items-center gap-3.5 rounded-lg bg-v2-surface py-2 pr-2 pl-3.5">
        <ul className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3.5 gap-y-1">
          {pinnedItems.map((item) => {
            const Icon = item.OutlineIcon;
            return (
              <li key={item.mobileNavigationId} className="flex min-w-0 items-center gap-1.5 text-sm text-v2-fg">
                <Icon className="size-5 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
                <span className="truncate">{item.mobileLabel ?? item.name}</span>
              </li>
            );
          })}
        </ul>
        <Button aria-haspopup="dialog" onClick={openSheet}>
          {t.change}
        </Button>
      </div>
      {arrival > 0 ? (
        <span
          key={arrival}
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1.5 rounded-[0.625rem] bg-v2-highlight opacity-0 v2-panel-highlight"
        />
      ) : null}
      <Sheet
        open={sheetOpen}
        Icon={StarIcon}
        title={pendingItem ? t.pinMenu(pendingItem.name) : t.pinTitle}
        description={pendingItem ? t.chooseReplaced : undefined}
        panelId={PIN_SHEET_ID}
        onClose={() => {
          if (!isSaving) setSheetOpen(false);
        }}
      >
        {pendingItem ? (
          <div className="flex flex-col gap-2">
            {([0, 1] as const).map((slot) => {
              const currentItem = itemsById.get(mobileNavigationIds[slot]);
              const CurrentIcon = currentItem?.OutlineIcon;
              return (
                <button
                  type="button"
                  key={slot}
                  disabled={isSaving}
                  onClick={() => replaceTab(slot)}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg bg-v2-inset px-3 py-2.5 text-left enabled:hover:bg-v2-filled-hover disabled:cursor-wait v2-interaction-transition",
                    v2FocusRing,
                  )}
                >
                  {CurrentIcon ? (
                    <CurrentIcon className="size-5 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
                  ) : null}
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-v2-fg-tertiary">{t.tab(slot + 3)}</span>
                    {currentItem ? (
                      <span className="mt-px block truncate text-sm font-semibold text-v2-fg">
                        {currentItem.mobileLabel ?? currentItem.name}
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={cn(
                      "inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-md bg-v2-surface px-3 text-sm font-medium",
                      isSaving ? "text-v2-fg-disabled" : "text-v2-fg",
                    )}
                  >
                    {savingSlot === slot ? (
                      <ArrowPathIcon className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    ) : null}
                    {t.replaceTab}
                  </span>
                </button>
              );
            })}
            {saveFailed ? <StatusNotice tone="danger">{t.saveFailed}</StatusNotice> : null}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-0.5">
            {items.map((item) => {
              const slot = mobileNavigationIds.indexOf(item.mobileNavigationId);
              const Icon = item.OutlineIcon;
              return (
                <button
                  type="button"
                  key={item.mobileNavigationId}
                  disabled={slot >= 0}
                  aria-label={slot >= 0 ? t.pinnedAt(item.name, slot + 3) : undefined}
                  onClick={() => {
                    setSaveFailed(false);
                    setPendingItem(item);
                  }}
                  className={cn(
                    "flex h-13 min-w-0 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-left text-sm text-v2-fg enabled:hover:bg-v2-hover enabled:active:bg-v2-filled-hover disabled:cursor-default disabled:text-v2-fg-tertiary v2-interaction-transition",
                    v2FocusRing,
                  )}
                >
                  <Icon className="size-5 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className={cn("block", language === "ko" ? "truncate" : "line-clamp-2 leading-4")}>
                      {item.name}
                    </span>
                    {slot >= 0 ? <span className="block text-xs">{t.tab(slot + 3)}</span> : null}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </Sheet>
    </section>
  );
}

function AccountMenus({ items }: { items: MoreMenuItem[] }) {
  const language = useSiteLanguage();
  return (
    <section aria-labelledby="more-account">
      <h2 id="more-account" className={groupHeadingClassName}>
        {messages[language].account}
      </h2>
      <div className="grid gap-0.5 rounded-lg bg-v2-surface p-1 @min-[34rem]/more:grid-cols-3">
        {items.map((item) => (
          <MenuCell key={item.menuId ?? item.to} item={item} />
        ))}
      </div>
      <Link to="/signout" className={v2ButtonClassName({ variant: "danger-text", size: "sm", className: "mt-1.5" })}>
        {navigationMenuMessages[language].menus.signOut.name}
      </Link>
    </section>
  );
}
