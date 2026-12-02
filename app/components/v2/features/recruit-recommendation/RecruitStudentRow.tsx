import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { type ReactNode, useRef } from "react";
import { communityLevelLabels, type RecruitGoal, recruitEvidenceLabels } from "~/domain/recruit-recommendation";
import { cn } from "~/lib/utils";
import type {
  RecruitBossUsage,
  RecruitGrowthTier,
  RecruitRecommendationStudent,
} from "~/models/recruit-recommendation-contract";
import { v2FocusRing } from "../../layout/styles";
import { AiRecommendedMark } from "../ai/AiMarks";
import { StudentThumb } from "../students/StudentThumb";
import { TierFace, tierMeaning } from "../students/TierFace";
import { RecruitEvidencePanel } from "./RecruitEvidencePanel";
import { RecruitStudentDetail } from "./RecruitStudentDetail";
import { BossIcon, FavoriteToggle, formatShare, growthTierValue, NewbieRankPill, VerdictPill } from "./RecruitValues";
import type { RecruitPickupView } from "./types";

// The row's columns. From 47rem of the row list (the widest the fixed columns need) the row is one line: the portrait, the name and verdict, the three
// evidence cells and the actions, each in a fixed column so the cells line up from row to row. Below that the name and
// verdict sit beside the portrait with the actions on the right, and the three cells share the line under them.
const rowClassName =
  "relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-lg px-3 v2-interaction-transition @min-[47rem]/rows:grid-cols-[auto_minmax(10rem,1fr)_11.5rem_4.75rem_5.5rem_5.75rem] @min-[47rem]/rows:gap-y-0 @min-[47rem]/rows:px-3.5";
const evidenceClassName =
  "pointer-events-none relative col-span-2 col-start-2 row-start-2 grid min-w-0 grid-cols-[minmax(0,1fr)_2.5rem_4rem] gap-x-2.5 @min-[47rem]/rows:contents";
const cellClassName =
  "flex min-w-0 flex-col gap-px text-[0.8125rem] text-v2-fg-secondary @min-[47rem]/rows:row-start-1 @min-[47rem]/rows:justify-center @min-[47rem]/rows:gap-0.5";

// One recommended student: the portrait, the name with the verdict under it, the main bosses, the community rating and
// the most common growth tier, then the heart and a chevron. The whole row opens the full evidence. The heart button sits
// above the row's own button, so it stays a separate control. 여유 시 and 특정 보스 기용 rows sit one step quieter.
export function RecruitStudentRow({
  goal,
  pickup,
  student,
  aiRecommended,
  substituteNames,
  timeZone,
  open,
  onOpenChange,
}: {
  goal: RecruitGoal;
  pickup: RecruitPickupView;
  student: RecruitRecommendationStudent;
  aiRecommended: boolean;
  substituteNames: ReadonlyMap<string, string>;
  timeZone: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const studentLabel = pickup.variant ? `${pickup.name}(${pickup.variant})` : pickup.name;
  const { recommendation } = student;
  const newbie = goal === "newbie" ? recommendation.newbie : null;
  const { verdict } = recommendation;
  const evidence = newbie ? (newbie.evidence === "community" ? "community" : null) : verdict.evidence;
  const quiet = newbie === null && verdict.level === 1;
  // 최우선 and 우선 are AI-recommended by definition, so the row marks only a 특정 보스 특화 whose boss comes after the
  // pickup starts. The detail marks every AI-recommended student.
  const showAiMark = newbie === null && aiRecommended && verdict.kind === "boss" && verdict.level === 2;
  const modal = recommendation.growth?.modal ?? null;

  return (
    <div ref={rowRef} className={cn(rowClassName, quiet ? "py-2" : "py-2.5", open ? "bg-v2-inset" : "bg-v2-surface")}>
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
      <div className="pointer-events-none relative col-start-1 row-span-2 row-start-1 @min-[47rem]/rows:row-span-1">
        <StudentThumb
          studentUid={pickup.studentUid}
          name={pickup.name}
          variant={pickup.variant}
          recruitmentLabel={pickup.recruitmentLabel}
          isNew={pickup.isNew}
          showCaption={false}
        />
      </div>
      <div className="pointer-events-none relative col-start-2 row-start-1 flex min-w-0 flex-col gap-1">
        <p className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-1">
          {newbie ? <NewbieRankPill rank={newbie.rank} /> : null}
          <span
            className={cn(
              "whitespace-nowrap text-v2-fg",
              quiet ? "text-sm/[1.3] font-medium" : "text-[0.9375rem]/[1.3] font-semibold",
            )}
          >
            {pickup.name}
          </span>
          {pickup.variant ? (
            <span className="text-xs leading-[1.3] whitespace-nowrap text-v2-fg-tertiary">{pickup.variant}</span>
          ) : null}
        </p>
        {newbie === null || evidence === "community" ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {newbie ? null : <VerdictPill goal={goal} verdict={verdict} />}
            {showAiMark ? <AiRecommendedMark /> : null}
            {evidence === "community" ? (
              <span className="text-[0.6875rem] whitespace-nowrap text-v2-fg-tertiary">
                {recruitEvidenceLabels.community}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className={evidenceClassName}>
        <EvidenceCell label="주요 보스" className="@min-[47rem]/rows:col-start-3">
          {recommendation.tileBosses.length > 0 ? <BossSummary bosses={recommendation.tileBosses} /> : null}
        </EvidenceCell>
        <EvidenceCell label="평가" className="@min-[47rem]/rows:col-start-4">
          <CommunityValue level={recommendation.communityLevel} />
        </EvidenceCell>
        <EvidenceCell label="최다 편성" className="@min-[47rem]/rows:col-start-5">
          {modal ? <GrowthValue modal={modal} /> : null}
        </EvidenceCell>
      </div>
      <div className="pointer-events-none relative z-10 col-start-3 row-start-1 flex items-center justify-end gap-1.5 @min-[47rem]/rows:col-start-6">
        <span className="pointer-events-auto">
          <FavoriteToggle favorite={pickup.favorite} studentLabel={studentLabel} />
        </span>
        <ChevronRightIcon aria-hidden="true" className="pointer-events-none size-4 shrink-0 text-v2-fg-tertiary" />
      </div>
      <RecruitEvidencePanel
        open={open}
        onClose={() => onOpenChange(false)}
        studentLabel={studentLabel}
        anchorRef={rowRef}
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

// A small label above its value. A missing value leaves the cell empty, so the columns stay aligned across rows.
function EvidenceCell({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  if (children === null) {
    return <div aria-hidden="true" className={cn("min-w-0 @min-[47rem]/rows:row-start-1", className)} />;
  }
  return (
    <div className={cn(cellClassName, className)}>
      <span className="text-[0.6875rem] leading-4 whitespace-nowrap text-v2-fg-tertiary">{label}</span>
      <span className="inline-flex min-w-0 items-center gap-1 whitespace-nowrap">{children}</span>
    </div>
  );
}

const BOSS_ICON_LIMIT = 4;

// One boss as its image, name and usage; two to four as their images; five or more as four images and "+N" for the rest.
function BossSummary({ bosses }: { bosses: RecruitBossUsage[] }) {
  const [first] = bosses;
  if (bosses.length === 1 && first) {
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <BossIcon bossUid={first.bossUid} bossName={first.bossName} size="sm" />
        <span className="truncate">{first.bossName}</span>
        <span className="font-semibold text-v2-fg tabular-nums">{formatShare(first.usage)}</span>
      </span>
    );
  }
  const rest = bosses.length - BOSS_ICON_LIMIT;
  return (
    <span className="inline-flex items-center gap-1">
      <span className="inline-flex shrink-0 items-center gap-[0.1875rem]">
        {bosses.slice(0, BOSS_ICON_LIMIT).map((boss) => (
          <BossIcon key={`${boss.source}-${boss.bossUid}`} bossUid={boss.bossUid} bossName={boss.bossName} size="sm" />
        ))}
      </span>
      {rest > 0 ? <span className="font-medium text-v2-fg tabular-nums">+{rest}</span> : null}
    </span>
  );
}

// The community rating's name, or 부족 for a student fewer than two community sources rate. 높음 reads strongest.
function CommunityValue({ level }: { level: 0 | 1 | 2 | null }) {
  return (
    <span className={level === 2 ? "font-semibold text-v2-fg" : "font-medium"}>
      {level === null ? "부족" : communityLevelLabels[level]}
    </span>
  );
}

// The most common growth tier and its share of the placements.
function GrowthValue({ modal }: { modal: RecruitGrowthTier & { share: number } }) {
  const tier = growthTierValue(modal);
  return (
    <span className="inline-flex items-center gap-[0.1875rem]">
      <span className="inline-flex items-center font-semibold text-v2-fg">
        <span className="sr-only">{tierMeaning(tier)}</span>
        <span aria-hidden="true" className="inline-flex">
          <TierFace tier={tier} iconClassName="size-3.5" />
        </span>
      </span>
      <span className="text-[0.6875rem] text-v2-fg-tertiary tabular-nums">({formatShare(modal.share)})</span>
    </span>
  );
}
