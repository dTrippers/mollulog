import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { ClockIcon, EyeIcon } from "@heroicons/react/24/outline";
import { type ReactNode, useRef, useState } from "react";
import { Link } from "react-router";
import { groupFutureContents } from "~/domain/futures/content-timeline-grouping";
import {
  formatContentPeriod,
  getDayDividerParts,
  getRemainingTime,
  isOngoingFutureContent,
} from "~/domain/futures/futures-view-model";
import { isFeaturedRecruitRecommendation, type RecruitGoal } from "~/domain/recruit-recommendation";
import type { RecruitTimelineContent } from "~/domain/recruit-recommendation-timeline";
import { formatInstantDateKey, type UtcIsoString } from "~/lib/date-time";
import { cn } from "~/lib/utils";
import type { RecruitRecommendationStudent } from "~/models/recruit-recommendation-contract";
import { getV2LinkTransitionProps } from "../../layout/screen-transition";
import { v2FocusRing } from "../../layout/styles";
import { Button } from "../../primitives/Button";
import { LiveDot } from "../../primitives/LiveDot";
import { TrailingIconText } from "../../primitives/TrailingIconText";
import { ContentMedia } from "../futures/ContentMedia";
import { RemainingLabel } from "../futures/RemainingLabel";
import { StudentThumb } from "../students/StudentThumb";
import { StudentThumbList } from "../students/StudentThumbList";
import { RecruitEvidencePanel } from "./RecruitEvidencePanel";
import { RecruitStudentCard } from "./RecruitStudentCard";
import { RecruitStudentDetail } from "./RecruitStudentDetail";
import { ThumbFavoriteToggle } from "./RecruitValues";
import type { RecruitContentView, RecruitPickupView } from "./types";

type TimelineContent = RecruitTimelineContent<RecruitContentView, RecruitPickupView>;

// The upcoming pickups by date, on a rail of the dates as 미래시 groups them: each content with its recommended students
// as cards, then one card with the students without a recommendation, the recruited ones, and the ones not judged yet as
// thumbnails. The cards fill one column, two from a 40rem timeline, and three from 72rem; 최우선, 우선 and the first three
// of the newbie order take two. One student's evidence is open at a time.
export function RecruitTimeline({
  goal,
  contents,
  substituteNames,
  now,
  timeZone,
  onRevealSpoiler,
}: {
  goal: RecruitGoal;
  contents: TimelineContent[];
  substituteNames: ReadonlyMap<string, string>;
  now: UtcIsoString;
  timeZone: string;
  onRevealSpoiler: (contentUid: string) => void;
}) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const groups = groupFutureContents(
    contents.map((entry) => ({
      ...entry,
      since: entry.content.since,
      until: entry.content.until,
      contentType: entry.content.contentType,
      runType: entry.content.runType,
      students: entry.content.pickups,
    })),
    timeZone,
    now,
  );
  return (
    <div className="@container/timeline flex flex-col">
      {groups.map((group, index) => (
        <section
          key={group.groupDate ? formatInstantDateKey(group.groupDate, timeZone) : "live"}
          aria-label={group.groupDate ? undefined : "진행 중"}
          className="relative pb-7 last:pb-0 @min-[40rem]/timeline:pl-7"
        >
          {/* The rail joins the dates: from this date's dot to the next date's. */}
          {index < groups.length - 1 ? (
            <span
              aria-hidden="true"
              className="absolute top-3 bottom-0 left-[0.3125rem] hidden w-px bg-v2-divider @min-[40rem]/timeline:block"
            />
          ) : null}
          <DateHeader groupDate={group.groupDate} now={now} timeZone={timeZone} />
          <ol className="flex flex-col gap-6">
            {group.contents.map((entry) => (
              <li key={entry.content.uid}>
                <TimelineItem
                  goal={goal}
                  entry={entry}
                  substituteNames={substituteNames}
                  now={now}
                  timeZone={timeZone}
                  openKey={openKey}
                  onOpenKeyChange={setOpenKey}
                  onRevealSpoiler={onRevealSpoiler}
                />
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

// The date of a group with how far away it is, or 진행 중. On the rail its dot sits on the line; below the rail a rule
// runs to the right edge, as on 미래시.
function DateHeader({
  groupDate,
  now,
  timeZone,
}: {
  groupDate: UtcIsoString | null;
  now: UtcIsoString;
  timeZone: string;
}) {
  const rule = <span aria-hidden="true" className="h-px flex-1 bg-v2-divider @min-[40rem]/timeline:hidden" />;
  const dot = (
    <span
      aria-hidden="true"
      className="absolute top-2.5 -left-7 hidden size-[0.6875rem] -translate-y-1/2 items-center justify-center rounded-full bg-v2-canvas @min-[40rem]/timeline:flex"
    >
      {groupDate === null ? (
        <LiveDot className="size-[0.4375rem]" />
      ) : (
        <span className="size-[0.4375rem] rounded-full bg-v2-fg-tertiary" />
      )}
    </span>
  );
  if (groupDate === null) {
    return (
      <div className="relative flex items-center gap-3 pb-3">
        {dot}
        <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-v2-live">
          <LiveDot className="size-[0.4375rem] @min-[40rem]/timeline:hidden" />
          진행 중
        </span>
        {rule}
      </div>
    );
  }
  const parts = getDayDividerParts(groupDate, now, timeZone);
  return (
    <div className="relative flex items-center gap-3 pb-3">
      {dot}
      <p className="flex shrink-0 items-center gap-2 text-v2-fg">
        <span className="text-sm font-semibold tabular-nums">{parts.dateText}</span>
        <span className="rounded bg-v2-inset px-1.5 py-0.5 text-xs leading-4 text-v2-fg-secondary tabular-nums">
          {parts.relativeText}
        </span>
      </p>
      {rule}
    </div>
  );
}

function TimelineItem({
  goal,
  entry,
  substituteNames,
  now,
  timeZone,
  openKey,
  onOpenKeyChange,
  onRevealSpoiler,
}: {
  goal: RecruitGoal;
  entry: TimelineContent;
  substituteNames: ReadonlyMap<string, string>;
  now: UtcIsoString;
  timeZone: string;
  openKey: string | null;
  onOpenKeyChange: (key: string | null) => void;
  onRevealSpoiler: (contentUid: string) => void;
}) {
  const { content } = entry;
  const ongoing = isOngoingFutureContent(content.since, content.until, now);
  const remaining =
    ongoing && content.until && !content.endless ? getRemainingTime(content.until, now, timeZone) : null;
  const tileKey = (pickup: RecruitPickupView) => `${content.uid}\u0000${pickup.favoriteKey}`;
  const others = [
    { title: "추천 없음", pickups: entry.notRecommended },
    { title: "모집한 학생", pickups: entry.recruited },
  ].filter((group) => group.pickups.length > 0);
  const hasOthers = others.length > 0 || entry.pending.length > 0;

  return (
    <article>
      <div className="flex items-start gap-2.5">
        <div className="shrink-0">
          <ContentMedia
            source={content.hidden ? { kind: "placeholder" } : content.mediaSource}
            contentType={content.contentType}
            typeLabel={content.typeLabel}
            size="feed"
          />
        </div>
        <div className="min-w-0 flex-1">
          {content.hidden ? (
            <div className="space-y-1">
              <p className="text-base font-semibold text-v2-fg">스포일러가 포함되어 있어요</p>
              <Button variant="secondary" onClick={() => onRevealSpoiler(content.uid)}>
                <EyeIcon className="size-4" aria-hidden="true" />
                내용 보기
              </Button>
            </div>
          ) : (
            <>
              <ContentTitle content={content} />
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-v2-fg-tertiary">
                <span>{content.typeLabel}</span>
                <Separated>
                  <span className="tabular-nums">
                    {formatContentPeriod({
                      since: content.since,
                      until: content.until,
                      endless: content.endless,
                      contentType: content.contentType,
                      timeZone,
                    })}
                  </span>
                </Separated>
                {remaining ? (
                  <Separated>
                    <RemainingLabel remaining={remaining} />
                  </Separated>
                ) : null}
              </p>
              {content.cautionText ? (
                <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-v2-warning">
                  <ClockIcon className="size-3.5" aria-hidden="true" />
                  {content.cautionText}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
      {content.hidden ? null : (
        <>
          {entry.recommended.length > 0 ? (
            <ul className="mt-3 grid grid-cols-1 gap-2.5 @min-[40rem]/timeline:grid-cols-2 @min-[72rem]/timeline:grid-cols-3">
              {entry.recommended.map(({ pickup, student, aiRecommended }) => {
                const featured = isFeaturedRecruitRecommendation(goal, student.recommendation);
                return (
                  <li key={pickup.favoriteKey} className={cn(featured && "@min-[40rem]/timeline:col-span-2")}>
                    <RecruitStudentCard
                      goal={goal}
                      pickup={pickup}
                      student={student}
                      aiRecommended={aiRecommended}
                      featured={featured}
                      substituteNames={substituteNames}
                      timeZone={timeZone}
                      open={openKey === tileKey(pickup)}
                      onOpenChange={(open) => onOpenKeyChange(open ? tileKey(pickup) : null)}
                    />
                  </li>
                );
              })}
            </ul>
          ) : null}
          {/* The students without a card sit below the cards across the full width, without a surface of their own. */}
          {hasOthers ? (
            <div className="mt-3 flex flex-col gap-3">
              {others.map(({ title, pickups }) => (
                <StudentGroup key={title} title={title}>
                  {pickups.map(({ pickup, student }) => (
                    <li key={pickup.favoriteKey}>
                      <PickupStudentThumb
                        goal={goal}
                        pickup={pickup}
                        student={student}
                        substituteNames={substituteNames}
                        timeZone={timeZone}
                        open={openKey === tileKey(pickup)}
                        onOpenChange={(open) => onOpenKeyChange(open ? tileKey(pickup) : null)}
                      />
                    </li>
                  ))}
                </StudentGroup>
              ))}
              {entry.pending.length > 0 ? (
                <StudentGroup title="판정 준비 중">
                  {entry.pending.map((pickup) => (
                    <li key={pickup.favoriteKey}>
                      <PickupStudentThumb
                        goal={goal}
                        pickup={pickup}
                        student={null}
                        substituteNames={substituteNames}
                        timeZone={timeZone}
                        open={false}
                        onOpenChange={() => {}}
                      />
                    </li>
                  ))}
                </StudentGroup>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </article>
  );
}

function ContentTitle({ content }: { content: RecruitContentView }) {
  if (!content.linkable) {
    return <p className="text-base font-semibold whitespace-pre-line text-v2-fg">{content.name}</p>;
  }
  return (
    <Link
      to={content.link}
      prefetch="intent"
      className={cn(
        "block w-fit text-base font-semibold whitespace-pre-line text-v2-fg underline decoration-transparent hover:decoration-current v2-interaction-transition",
        v2FocusRing,
      )}
      {...getV2LinkTransitionProps("forward")}
    >
      <TrailingIconText text={content.name}>
        <ChevronRightIcon aria-hidden="true" className="ml-1 inline-block size-4 align-middle text-v2-fg-tertiary" />
      </TrailingIconText>
    </Link>
  );
}

function Separated({ children }: { children: ReactNode }) {
  return (
    <>
      <span aria-hidden="true" className="text-v2-fg-disabled">
        ·
      </span>
      {children}
    </>
  );
}

function StudentGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className="mb-1.5 text-xs font-normal text-v2-fg-tertiary">{title}</h3>
      <StudentThumbList>{children}</StudentThumbList>
    </section>
  );
}

// A pickup student without a recommendation, one already recruited, or one not judged yet: the thumbnail with its
// recruitment label, the name and variant below, and the favorite toggle on its top-right edge. A student the answer has
// opens its evidence. One not judged yet has no evidence to open but keeps its favorite toggle.
function PickupStudentThumb({
  goal,
  pickup,
  student,
  substituteNames,
  timeZone,
  open,
  onOpenChange,
}: {
  goal: RecruitGoal;
  pickup: RecruitPickupView;
  student: RecruitRecommendationStudent | null;
  substituteNames: ReadonlyMap<string, string>;
  timeZone: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const studentLabel = pickup.variant ? `${pickup.name}(${pickup.variant})` : pickup.name;
  return (
    <div ref={anchorRef}>
      <StudentThumb
        ref={triggerRef}
        studentUid={pickup.studentUid}
        name={pickup.name}
        variant={pickup.variant}
        recruitmentLabel={pickup.recruitmentLabel}
        isNew={pickup.isNew}
        favoriteControl={<ThumbFavoriteToggle favorite={pickup.favorite} studentLabel={studentLabel} />}
        onOpen={student ? () => onOpenChange(!open) : undefined}
        openActionLabel="근거"
        expanded={open}
      />
      {student ? (
        <RecruitEvidencePanel
          open={open}
          onClose={() => onOpenChange(false)}
          studentLabel={studentLabel}
          anchorRef={anchorRef}
          triggerRef={triggerRef}
          detail={(showHeader) => (
            <RecruitStudentDetail
              goal={goal}
              student={student}
              aiRecommended={false}
              substituteNames={substituteNames}
              timeZone={timeZone}
              name={pickup.name}
              variant={pickup.variant}
              showHeader={showHeader}
            />
          )}
        />
      ) : null}
    </div>
  );
}
