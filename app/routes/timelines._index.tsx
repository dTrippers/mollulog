import {
  AdjustmentsHorizontalIcon,
  ChatBubbleOvalLeftIcon,
  FunnelIcon,
  InformationCircleIcon,
  PlusIcon,
} from "@heroicons/react/16/solid";
import { type ReactNode, useState } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { FeatureHint } from "~/components/v2/features/feature-hint";
import { FeedbackSheet } from "~/components/v2/features/feedback/FeedbackSheet";
import { FormationCardGrid } from "~/components/v2/features/raid-formations/FormationCardGrid";
import { WalkthroughBossSelect } from "~/components/v2/features/walkthroughs/WalkthroughBossSelect";
import { WalkthroughRouteError } from "~/components/v2/features/walkthroughs/WalkthroughRouteError";
import { UNKNOWN_STUDENT_NAME } from "~/components/v2/features/walkthroughs/walkthrough-parts";
import { MobileActionBar } from "~/components/v2/layout/MobileActionBar";
import { PageAside } from "~/components/v2/layout/PageAside";
import { PageHeader } from "~/components/v2/layout/PageHeader";
import { PageMain } from "~/components/v2/layout/PageMain";
import { PanelAction } from "~/components/v2/layout/PanelAction";
import { PanelSheet } from "~/components/v2/layout/PanelSheet";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { V2Page } from "~/components/v2/layout/V2Page";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { Button, v2ButtonClassName } from "~/components/v2/primitives/Button";
import { Pagination } from "~/components/v2/primitives/Pagination";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { Switch } from "~/components/v2/primitives/Switch";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import { useSignIn } from "~/contexts/SignInProvider";
import { DEFAULT_RAID_FORMATION_SORT, parseRaidFormationSort, type RaidFormationSort } from "~/domain/raid-formation";
import {
  WALKTHROUGH_TIMELINE_DEFENSE_TYPES,
  WALKTHROUGH_TIMELINE_DIFFICULTIES,
  WALKTHROUGH_TIMELINE_TERRAINS,
} from "~/domain/walkthrough-timeline";
import { trackGoogleAnalyticsEventIfAllowed } from "~/lib/google-analytics-events.client";
import { canonicalLink, socialMeta } from "~/lib/seo";
import { cn } from "~/lib/utils";
import { defenseTypeShortLocale, difficultyLocale, terrainLocale } from "~/locales/ko";
import { getTacticVideosPage } from "~/views/tactic-videos.server";
import { offersTimelineExtraction } from "./timeline-extractor._components/entry-access.server";
import { createTimelinePath } from "./timeline-extractor._components/extraction-view";

const PAGE_TITLE = "공략/택틱 영상";
const FILTER_PANEL_ID = "timeline-filter";
const DISPLAY_PANEL_ID = "timeline-display";
const FEEDBACK_TITLE = "의견/오류 제보";
const FILTER_KEYS = ["bossUid", "terrain", "defenseType", "difficulty", "auto", "mine", "liked", "recruited"] as const;
const SORT_OPTIONS: { value: RaidFormationSort; label: string }[] = [
  { value: "recent", label: "최신순" },
  { value: "score", label: "최고 점수순" },
];

export const meta: MetaFunction = ({ location, matches }) => {
  const description = "보스와 지형, 방어 타입, 난이도에 맞는 편성의 공략과 택틱 영상을 찾아보세요.";
  return [
    { title: pageDocumentTitle(`${PAGE_TITLE} | 몰루로그`, { location, matches }) },
    { name: "description", content: description },
    ...socialMeta({ title: PAGE_TITLE, description, pathname: location.pathname }),
    canonicalLink(location.pathname),
  ];
};

export const ErrorBoundary = WalkthroughRouteError;

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  const searchParams = new URL(request.url).searchParams;
  const sort = parseRaidFormationSort(searchParams.get("sort"));
  const pageIndex = Math.max(0, Number.parseInt(searchParams.get("page") ?? "1", 10) - 1 || 0);
  const canCreateTimeline = await offersTimelineExtraction(env, ctx, request, sensei);
  const page = await getTacticVideosPage(env, {
    ctx,
    sensei,
    sort,
    pageIndex,
    filters: {
      bossUid: searchParams.get("bossUid"),
      terrain: WALKTHROUGH_TIMELINE_TERRAINS.find((terrain) => terrain === searchParams.get("terrain")) ?? null,
      defenseType:
        WALKTHROUGH_TIMELINE_DEFENSE_TYPES.find((defenseType) => defenseType === searchParams.get("defenseType")) ??
        null,
      maxDifficulty:
        WALKTHROUGH_TIMELINE_DIFFICULTIES.find((difficulty) => difficulty === searchParams.get("difficulty")) ?? null,
      autoOnly: searchParams.get("auto") === "1",
      likedOnly: searchParams.get("liked") === "1",
      mineOnly: searchParams.get("mine") === "1",
      recruitedOnly: searchParams.get("recruited") === "1",
    },
  });
  return { ...page, pageIndex, sort, signedIn: sensei !== null, canCreateTimeline };
};

function FilterSignInPrompt() {
  const { showSignIn } = useSignIn();
  return (
    <FeatureHint
      Icon={InformationCircleIcon}
      message="로그인 후 모집한 학생에 맞는 공략을 모아볼 수 있어요"
      actionLabel="로그인"
      onAction={showSignIn}
    />
  );
}

function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-xs font-semibold text-v2-fg-tertiary">{title}</legend>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </fieldset>
  );
}

function ChoiceChips<T extends string>({
  title,
  options,
  value,
  label,
  onChange,
}: {
  title: string;
  options: readonly T[];
  value: T | null;
  label: (option: T) => string;
  onChange: (value: T | null) => void;
}) {
  return (
    <FilterGroup title={title}>
      <ToggleChip pressed={value === null} onPressedChange={() => onChange(null)}>
        전체
      </ToggleChip>
      {options.map((option) => (
        <ToggleChip key={option} pressed={value === option} onPressedChange={() => onChange(option)}>
          {label(option)}
        </ToggleChip>
      ))}
    </FilterGroup>
  );
}

export default function WalkthroughTimelineCatalogPage() {
  const {
    cards,
    total,
    pageIndex,
    pageCount,
    sort,
    filters,
    bosses,
    studentNames,
    recruitedStudentUids,
    signedIn,
    earlierPartiesPath,
    canCreateTimeline,
  } = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showUnrecruitedStudents, setShowUnrecruitedStudents] = useState(true);
  const [showStudentNames, setShowStudentNames] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const recruited = new Set(recruitedStudentUids);
  const studentName = (uid: string) => studentNames[uid] ?? UNKNOWN_STUDENT_NAME;
  const isUnrecruited = (uid: string) => signedIn && showUnrecruitedStudents && !recruited.has(uid);
  const filterActive = FILTER_KEYS.some((key) => searchParams.has(key));

  // A new filter or sort starts again from the first page.
  const setFilter = (key: (typeof FILTER_KEYS)[number] | "sort", value: string | null) => {
    if (searchParams.get(key) === value) return;
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    setSearchParams(next, { replace: true, preventScrollReset: true });
    trackGoogleAnalyticsEventIfAllowed("filter_apply", { scope: "timelines", filter: key });
  };
  // A chosen boss offers only the terrains its seasons were held on (every terrain when none is known); a terrain a
  // link chose is kept in view.
  const selectedBoss = bosses.find((boss) => boss.uid === filters.bossUid && boss.terrains.length > 0);
  const terrainOptions = selectedBoss
    ? WALKTHROUGH_TIMELINE_TERRAINS.filter(
        (terrain) => selectedBoss.terrains.includes(terrain) || terrain === filters.terrain,
      )
    : WALKTHROUGH_TIMELINE_TERRAINS;
  // Choosing a boss drops a chosen terrain that boss was never held on, so the list does not come up empty.
  const changeBoss = (value: string) => {
    const bossUid = value || null;
    if (searchParams.get("bossUid") === bossUid) return;
    const next = new URLSearchParams(searchParams);
    if (bossUid) next.set("bossUid", bossUid);
    else next.delete("bossUid");
    const boss = bosses.find((candidate) => candidate.uid === bossUid);
    const terrain = searchParams.get("terrain");
    if (boss && boss.terrains.length > 0 && terrain && !boss.terrains.some((candidate) => candidate === terrain))
      next.delete("terrain");
    next.delete("page");
    setSearchParams(next, { replace: true, preventScrollReset: true });
    trackGoogleAnalyticsEventIfAllowed("filter_apply", { scope: "timelines", filter: "bossUid" });
  };
  const resetFilters = () => {
    const next = new URLSearchParams(searchParams);
    for (const key of [...FILTER_KEYS, "sort", "page"]) next.delete(key);
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };
  const pageHref = (page: number) => {
    const next = new URLSearchParams(searchParams);
    if (page > 1) next.set("page", String(page));
    else next.delete("page");
    const query = next.toString();
    return query ? `/timelines?${query}` : "/timelines";
  };
  // The card's next videos follow the page's filters and sort.
  const videoQuery = new URLSearchParams();
  for (const key of ["terrain", "difficulty", "auto", "sort"] as const) {
    const value = searchParams.get(key);
    if (value) videoQuery.set(key, value);
  }
  // "내 공략" and "좋아요한 공략" list only formations with guides, so they speak of guides; the other filters, "오토" too,
  // pick videos as well.
  const emptyMessage = filters.mineOnly
    ? "조건에 맞는 내 공략이 없어요."
    : filters.likedOnly
      ? "조건에 맞는 좋아요한 공략이 없어요."
      : filters.recruitedOnly
        ? "모집한 학생으로 가능한 공략이나 영상이 없어요."
        : filters.autoOnly
          ? "조건에 맞는 오토 공략이나 오토 영상이 없어요."
          : "조건에 맞는 공략이나 영상이 없어요.";

  return (
    // Full width: a wide screen adds columns of cards rather than leaving margins beside a capped page.
    <V2Page width="full">
      <PageHeader
        title={PAGE_TITLE}
        trailing={
          signedIn ? (
            <Link to="/timelines/new" className={v2ButtonClassName({ variant: "primary" })}>
              <PlusIcon className="size-4" aria-hidden="true" />
              공략 작성
            </Link>
          ) : undefined
        }
        trailingInline
      />
      <PageAside>
        <PanelSheet
          panelId={FILTER_PANEL_ID}
          title="필터"
          Icon={FunnelIcon}
          headerAction={
            filterActive || sort !== DEFAULT_RAID_FORMATION_SORT ? (
              <PanelAction variant="danger" onClick={resetFilters}>
                초기화
              </PanelAction>
            ) : undefined
          }
        >
          <div className="space-y-4">
            {/* The same chips as the filters below, so the chosen order reads the same way as a chosen filter. */}
            <FilterGroup title="정렬">
              {SORT_OPTIONS.map((option) => (
                <ToggleChip
                  key={option.value}
                  pressed={sort === option.value}
                  onPressedChange={() =>
                    setFilter("sort", option.value === DEFAULT_RAID_FORMATION_SORT ? null : option.value)
                  }
                >
                  {option.label}
                </ToggleChip>
              ))}
            </FilterGroup>
            <div className="space-y-2">
              <p id="timeline-filter-boss" className="text-xs font-semibold text-v2-fg-tertiary">
                보스
              </p>
              <WalkthroughBossSelect
                describedBy="timeline-filter-boss"
                value={filters.bossUid ?? ""}
                options={[{ uid: "", name: "전체" }, ...bosses]}
                onChange={changeBoss}
              />
            </div>
            <ChoiceChips
              title="지형"
              options={terrainOptions}
              value={filters.terrain}
              label={(terrain) => terrainLocale[terrain]}
              onChange={(terrain) => setFilter("terrain", terrain)}
            />
            <ChoiceChips
              title="방어 타입"
              options={WALKTHROUGH_TIMELINE_DEFENSE_TYPES}
              value={filters.defenseType}
              label={(defenseType) => defenseTypeShortLocale[defenseType]}
              onChange={(defenseType) => setFilter("defenseType", defenseType)}
            />
            <ChoiceChips
              title="난이도"
              options={WALKTHROUGH_TIMELINE_DIFFICULTIES}
              value={filters.maxDifficulty}
              label={(difficulty) => difficultyLocale[difficulty]}
              onChange={(difficulty) => setFilter("difficulty", difficulty)}
            />
            <div className="space-y-1">
              <Switch
                id="timeline-filter-auto"
                label="오토 공략만 보기"
                checked={filters.autoOnly}
                onCheckedChange={(checked) => setFilter("auto", checked ? "1" : null)}
              />
              {signedIn ? (
                <>
                  <Switch
                    id="timeline-filter-recruited"
                    label="모집한 학생으로 가능한 공략만 보기"
                    checked={filters.recruitedOnly}
                    onCheckedChange={(checked) => setFilter("recruited", checked ? "1" : null)}
                  />
                  <Switch
                    id="timeline-filter-mine"
                    label="내 공략만 보기"
                    checked={filters.mineOnly}
                    onCheckedChange={(checked) => setFilter("mine", checked ? "1" : null)}
                  />
                  <Switch
                    id="timeline-filter-liked"
                    label="좋아요한 공략만 보기"
                    checked={filters.likedOnly}
                    onCheckedChange={(checked) => setFilter("liked", checked ? "1" : null)}
                  />
                </>
              ) : (
                // Where a signed-in Sensei finds "내 공략" and "좋아요한 공략", and in the sheet a phone shows.
                <FilterSignInPrompt />
              )}
            </div>
          </div>
        </PanelSheet>
        {/* How the cards look, which changes no result, so "초기화" leaves it alone. */}
        <PanelSheet panelId={DISPLAY_PANEL_ID} title="표시 설정" Icon={AdjustmentsHorizontalIcon} collapsible>
          <div className="space-y-1">
            <Switch
              id="timeline-filter-student-names"
              label="학생 이름 표시"
              checked={showStudentNames}
              onCheckedChange={setShowStudentNames}
            />
            {signedIn ? (
              <Switch
                id="timeline-filter-unrecruited"
                label="미모집 학생 표시"
                checked={showUnrecruitedStudents}
                onCheckedChange={setShowUnrecruitedStudents}
              />
            ) : null}
          </div>
        </PanelSheet>
        {signedIn ? (
          <div className="flex justify-end">
            <Button variant="secondary" className="text-xs" onClick={() => setFeedbackOpen(true)}>
              <ChatBubbleOvalLeftIcon className="size-4" aria-hidden="true" />
              {FEEDBACK_TITLE}
            </Button>
          </div>
        ) : null}
      </PageAside>
      <MobileActionBar
        panels={[
          { panelId: FILTER_PANEL_ID, title: "필터", Icon: FunnelIcon },
          { panelId: DISPLAY_PANEL_ID, title: "표시", shortTitle: "표시", Icon: AdjustmentsHorizontalIcon },
        ]}
        links={
          signedIn
            ? [
                {
                  key: "feedback",
                  title: FEEDBACK_TITLE,
                  Icon: ChatBubbleOvalLeftIcon,
                  onClick: () => setFeedbackOpen(true),
                },
              ]
            : []
        }
      />
      <PageMain>
        <div className="flex flex-col gap-4">
          {filters.mineOnly && earlierPartiesPath ? (
            <StatusNotice tone="neutral">
              이전 방식으로 등록한 편성과 공략은{" "}
              <Link to={earlierPartiesPath} className={cn("font-medium text-v2-link hover:underline", v2FocusRing)}>
                이전 편성·공략
              </Link>
              에서 볼 수 있어요.
            </StatusNotice>
          ) : null}
          {total === 0 && filterActive ? (
            <p role="status" className="rounded-lg bg-v2-surface p-v2-block-p text-sm text-v2-fg-secondary">
              {emptyMessage}
            </p>
          ) : null}
          {cards.length > 0 ? (
            <FormationCardGrid
              cards={cards}
              sort={sort}
              signedIn={signedIn}
              studentName={studentName}
              isUnrecruited={isUnrecruited}
              showNames={showStudentNames}
              videoQuery={videoQuery}
              createTimelinePath={canCreateTimeline ? createTimelinePath : undefined}
            />
          ) : null}
          <Pagination currentPage={pageIndex + 1} totalPages={pageCount} getHref={pageHref} />
        </div>
      </PageMain>
      <FeedbackSheet
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        featureName={PAGE_TITLE}
        feedbackType="walkthrough_timeline_feedback"
      />
    </V2Page>
  );
}
