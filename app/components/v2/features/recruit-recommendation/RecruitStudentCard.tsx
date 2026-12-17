import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { type ReactNode, useRef } from "react";
import { tierBucketShares } from "~/domain/raid-season-detail";
import {
  newbieGroupLabels,
  type RecruitGoal,
  recruitEvidenceLabels,
  recruitTileBossThreshold,
} from "~/domain/recruit-recommendation";
import { cn } from "~/lib/utils";
import type {
  RecruitBossUsage,
  RecruitGrowthSummary,
  RecruitRecommendationStudent,
} from "~/models/recruit-recommendation-contract";
import { v2FocusRing } from "../../layout/styles";
import { AiRecommendedMark } from "../ai/AiMarks";
import { TierStack } from "../raids/TierStack";
import { StudentThumb } from "../students/StudentThumb";
import { RecruitEvidencePanel } from "./RecruitEvidencePanel";
import { RecruitStudentDetail } from "./RecruitStudentDetail";
import {
  BossIcon,
  CommunityLevel,
  FavoriteToggle,
  formatShare,
  growthTierValue,
  NewbieRankPill,
  VerdictPill,
} from "./RecruitValues";
import type { RecruitPickupView } from "./types";

// One recommended student as a card: the portrait, the name with the verdict, then three values — the bosses that use
// the student, the growth tiers of the placements, and the community rating. The whole card opens the full evidence;
// the heart above it stays a separate control. A wide card (a featured one across two columns) puts the values in one
// row beside the portrait. 여유 시 and 특정 보스 기용 cards sit one step quieter.
export function RecruitStudentCard({
  goal,
  pickup,
  student,
  aiRecommended,
  featured,
  substituteNames,
  timeZone,
  open,
  onOpenChange,
}: {
  goal: RecruitGoal;
  pickup: RecruitPickupView;
  student: RecruitRecommendationStudent;
  aiRecommended: boolean;
  featured: boolean;
  substituteNames: ReadonlyMap<string, string>;
  timeZone: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const studentLabel = pickup.variant ? `${pickup.name}(${pickup.variant})` : pickup.name;
  const { recommendation } = student;
  const newbie = goal === "newbie" ? recommendation.newbie : null;
  const { verdict } = recommendation;
  const evidence = newbie ? (newbie.evidence === "community" ? "community" : null) : verdict.evidence;
  const quiet = newbie === null && verdict.level === 1;
  // 최우선 and 우선 are AI-recommended by definition, so the card marks only a 특정 보스 특화 whose boss comes after the
  // pickup starts. The detail marks every AI-recommended student.
  const showAiMark = newbie === null && aiRecommended && verdict.kind === "boss" && verdict.level === 2;

  return (
    <div
      ref={cardRef}
      className={cn(
        "@container/card relative h-full rounded-lg p-3 v2-interaction-transition @min-[34rem]/card:p-3.5",
        open ? "bg-v2-inset" : "bg-v2-surface",
      )}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${studentLabel} 근거`}
        onClick={() => onOpenChange(!open)}
        className={cn(
          "absolute inset-0 cursor-pointer rounded-lg [@media(hover:hover)_and_(pointer:fine)]:hover:bg-v2-hover v2-interaction-transition",
          v2FocusRing,
        )}
      />
      <div className="pointer-events-none relative grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-3 @min-[34rem]/card:gap-x-4">
        <div className={cn("row-span-1 self-start", featured && "@min-[34rem]/card:row-span-2")}>
          <StudentThumb
            studentUid={pickup.studentUid}
            name={pickup.name}
            variant={pickup.variant}
            recruitmentLabel={pickup.recruitmentLabel}
            isNew={pickup.isNew}
            showCaption={false}
            relaxed={featured}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex min-w-0 items-start gap-2">
            <p className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 gap-y-1">
              {newbie ? <NewbieRankPill rank={newbie.rank} /> : null}
              <span
                className={cn(
                  "whitespace-nowrap text-v2-fg",
                  quiet ? "text-sm/[1.3] font-medium" : "text-base/[1.3] font-semibold",
                )}
              >
                {pickup.name}
              </span>
              {pickup.variant ? (
                <span className="text-xs leading-[1.3] whitespace-nowrap text-v2-fg-tertiary">{pickup.variant}</span>
              ) : null}
            </p>
            <div className="relative z-10 -mt-0.5 -mr-0.5 flex shrink-0 items-center gap-1">
              <span className="pointer-events-auto">
                <FavoriteToggle favorite={pickup.favorite} studentLabel={studentLabel} />
              </span>
              <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-v2-fg-tertiary" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            {newbie ? (
              <span className="text-xs text-v2-fg-secondary">{newbieGroupLabels[newbie.group]}</span>
            ) : (
              <VerdictPill goal={goal} verdict={verdict} />
            )}
            {showAiMark ? <AiRecommendedMark /> : null}
            {evidence === "community" ? (
              <span className="text-[0.6875rem] whitespace-nowrap text-v2-fg-tertiary">
                {recruitEvidenceLabels.community}
              </span>
            ) : null}
          </div>
        </div>
        <dl
          className={cn(
            "col-span-2 grid min-w-0 grid-cols-2 gap-x-4 gap-y-3 @min-[34rem]/card:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,0.75fr)] @min-[34rem]/card:gap-x-5",
            featured && "@min-[34rem]/card:col-span-1 @min-[34rem]/card:col-start-2",
          )}
        >
          <BossUsageValue bosses={recommendation.tileBosses} />
          <Value title="육성 수준">
            <GrowthValue growth={recommendation.growth} />
          </Value>
          <Value title="평가">
            <CommunityLevel level={recommendation.communityLevel} dotClassName="w-3.5" />
          </Value>
        </dl>
      </div>
      <RecruitEvidencePanel
        open={open}
        onClose={() => onOpenChange(false)}
        studentLabel={studentLabel}
        anchorRef={cardRef}
        triggerRef={triggerRef}
        detail={(showHeader) => (
          <RecruitStudentDetail
            goal={goal}
            student={student}
            aiRecommended={aiRecommended}
            substituteNames={substituteNames}
            timeZone={timeZone}
            name={pickup.name}
            variant={pickup.variant}
            showHeader={showHeader}
          />
        )}
      />
    </div>
  );
}

// A small title above its value.
function Value({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <dt className="text-[0.6875rem] leading-4 whitespace-nowrap text-v2-fg-tertiary">{title}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

const BOSS_ICON_LIMIT = 8;

// The bosses the card summarizes. One boss: its image, name, a bar and the usage. Several: their images under the
// usage they all reach (70%, or 30% when none reaches 70%), past and this schedule's seasons together. None: a line
// that says so.
function BossUsageValue({ bosses }: { bosses: RecruitBossUsage[] }) {
  const className = "col-span-2 @min-[34rem]/card:col-span-1";
  const [first] = bosses;
  if (!first) {
    return (
      <Value title="보스 채용률" className={className}>
        <span className="text-xs leading-[1.375rem] text-v2-fg-tertiary">30% 이상인 보스 없음</span>
      </Value>
    );
  }
  if (bosses.length === 1) {
    return (
      <Value title="보스 채용률" className={className}>
        <span className="flex min-w-0 items-center gap-2 text-[0.8125rem] text-v2-fg">
          <BossIcon bossUid={first.bossUid} bossName={first.bossName} size="md" />
          <span className="min-w-0 truncate">{first.bossName}</span>
          <span aria-hidden="true" className="relative h-1.5 min-w-8 flex-1 rounded-full bg-v2-inset">
            <i
              className={cn("absolute inset-y-0 left-0 rounded-full bg-v2-accent", first.usage < 0.7 && "opacity-45")}
              style={{ width: formatShare(first.usage) }}
            />
          </span>
          <span className="shrink-0 font-semibold tabular-nums">{formatShare(first.usage)}</span>
        </span>
      </Value>
    );
  }
  const shown = bosses.length > BOSS_ICON_LIMIT ? bosses.slice(0, BOSS_ICON_LIMIT - 1) : bosses;
  const rest = bosses.length - shown.length;
  return (
    <Value title={`채용률 ${recruitTileBossThreshold(bosses)}% 이상 보스`} className={className}>
      <span className="flex min-w-0 flex-wrap items-center gap-1">
        {shown.map((boss) => (
          <BossIcon key={`${boss.source}-${boss.bossUid}`} bossUid={boss.bossUid} bossName={boss.bossName} size="md" />
        ))}
        {rest > 0 ? (
          <span className="pl-0.5 text-xs font-semibold text-v2-fg-secondary tabular-nums">+{rest}</span>
        ) : null}
      </span>
    </Value>
  );
}

// The growth tiers of the placements as the raid statistics show them: one stacked bar and the largest tiers named. A
// student with too few placements says so.
function GrowthValue({ growth }: { growth: RecruitGrowthSummary | null }) {
  if (!growth?.modal) {
    return <span className="text-xs leading-[1.375rem] text-v2-fg-tertiary">표본 부족</span>;
  }
  const shares = tierBucketShares(
    growth.distribution.map((entry) => ({ tier: growthTierValue(entry), count: entry.count })),
  );
  return <TierStack shares={shares} thirdNameClassName="" />;
}
