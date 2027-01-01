import { ArrowRightIcon, ChevronRightIcon, ExclamationTriangleIcon, StarIcon } from "@heroicons/react/16/solid";
import type { ReactNode } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  isWalkthroughStrikerSlot,
  type TimelineAction,
  type TimelineStep,
  type WalkthroughParty,
  type WalkthroughTimelineDocument,
  type WalkthroughUnit,
} from "~/domain/walkthrough-timeline";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../../layout/styles";
import { EmptyPartySlot, PartySlotGroups, partySlotWidthClassName } from "../raid-records/PartySlotGroups";
import { formatRaidStudentName, type RaidPartyStudent } from "../raid-records/raid-party-student";
import { RoundStudentImage } from "../students/RoundStudentImage";
import { StudentThumb } from "../students/StudentThumb";
import { splitVisibleStudentName } from "../students/split-student-name";
import type { SiteLanguage } from "~/lib/site-language";

export type WalkthroughStudent = RaidPartyStudent;
export type WalkthroughStudentsByUid = ReadonlyMap<string, WalkthroughStudent>;

export const UNKNOWN_STUDENT_NAME = "알 수 없는 학생";

export function walkthroughStudentName(studentsByUid: WalkthroughStudentsByUid, uid: string | undefined): string {
  const student = uid ? studentsByUid.get(uid) : undefined;
  return student ? formatRaidStudentName(student.name) : UNKNOWN_STUDENT_NAME;
}

// ---------------------------------------------------------------------------------------------------------------------
// Portrait marks
// ---------------------------------------------------------------------------------------------------------------------

const STARTING_SKILL_LABEL: Record<SiteLanguage, (order: number) => string> = {
  ko: (order) => `시작 스킬 ${order}번`,
  en: (order) => `Starting skill ${order}`,
  ja: (order) => `開始スキル${order}番目`,
};

// The starting skill order on a portrait's top-left corner: 1-3 amber, 4 and later blue, as the raid rank screen marks
// it.
export function StartingSkillBadge({ order, className }: { order: number; className?: string }) {
  const language = useSiteLanguage();
  return (
    <span
      role="img"
      aria-label={STARTING_SKILL_LABEL[language](order)}
      className={cn(
        "pointer-events-none absolute top-0.5 left-0.5 z-10 inline-flex size-3.5 items-center justify-center rounded text-[0.6875rem] leading-none font-bold tabular-nums shadow-sm",
        order <= 3
          ? "bg-v2-start-skill-early text-v2-on-start-skill-early"
          : "bg-v2-start-skill-late text-v2-on-start-skill-late",
        className,
      )}
    >
      {order}
    </span>
  );
}

export function tierMeaning(tier: number): string {
  return tier <= 5 ? `${tier}성` : `고유무기 ${tier - 5}`;
}

// The star tier in a portrait's band: a star with the tier up to 5, then the exclusive weapon icon with its level.
export function TierBandLabel({ tier }: { tier: number }) {
  return (
    <span className="inline-flex items-center gap-0.5 tabular-nums">
      {tier <= 5 ? (
        <StarIcon className="size-3 shrink-0 text-v2-star" aria-hidden="true" />
      ) : (
        <img src="/icons/exclusive_weapon.png" alt="" className="size-3 shrink-0" />
      )}
      {tier <= 5 ? tier : tier - 5}
    </span>
  );
}

function startingSkillOrderOf(party: Pick<WalkthroughParty, "startingSkillStudentUids">, studentUid: string) {
  const index = party.startingSkillStudentUids.indexOf(studentUid);
  return index >= 0 ? index + 1 : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Party portraits
// ---------------------------------------------------------------------------------------------------------------------

// A party's students as portraits with their star tier and starting skill order: strikers, a gap, then specials. Empty
// slots keep their place. With `onSelect`, each portrait is a toggle (the starting skill order editor).
export function WalkthroughPartyThumbs({
  party,
  partySize,
  studentsByUid,
  size = "default",
  groupLabels = false,
  onSelect,
  label,
  emptySlot,
  unitBand,
  itemClassName,
}: {
  party: Pick<WalkthroughParty, "units" | "startingSkillStudentUids">;
  partySize: WalkthroughTimelineDocument["partySize"];
  studentsByUid: WalkthroughStudentsByUid;
  size?: "default" | "small";
  // Shows the portraits under STRIKER and SPECIAL, as the party slots of the editor do.
  groupLabels?: boolean;
  onSelect?: (studentUid: string) => void;
  label: string;
  // What an empty slot shows in place of the person icon, as a list item with its own key.
  emptySlot?: (slot: number) => ReactNode;
  // A band of its own for a portrait, such as a star tier that could not be read.
  unitBand?: (unit: WalkthroughUnit) => { label: ReactNode; ariaLabel: string } | undefined;
  itemClassName?: string;
}) {
  const unitsBySlot = new Map(
    party.units.flatMap((unit) =>
      unit.studentUid ? [[unit.slot, { ...unit, studentUid: unit.studentUid }] as const] : [],
    ),
  );
  const slots = Array.from({ length: partySize }, (_, slot) => slot);
  const thumbWidth = size === "small" ? "w-12" : groupLabels ? partySlotWidthClassName : "w-11 sm:w-16";
  const renderThumb = (unit: WalkthroughUnit & { studentUid: string }) => {
    const student = studentsByUid.get(unit.studentUid);
    const { name, variant } = splitVisibleStudentName(student?.name ?? UNKNOWN_STUDENT_NAME);
    const order = startingSkillOrderOf(party, unit.studentUid);
    const tier = unit.snapshot?.tier;
    const band = unitBand?.(unit);
    return (
      <li key={unit.slot} className={cn("relative shrink-0", thumbWidth, itemClassName)}>
        <StudentThumb
          studentUid={unit.studentUid}
          name={student ? name : UNKNOWN_STUDENT_NAME}
          variant={student ? variant : null}
          fluid
          scrimLabel={band ? band.label : tier !== undefined ? <TierBandLabel tier={tier} /> : undefined}
          scrimAriaLabel={band ? band.ariaLabel : tier !== undefined ? tierMeaning(tier) : undefined}
          onSelect={onSelect ? () => onSelect(unit.studentUid) : undefined}
          selected={order !== null}
          showSelectedIndicator={false}
          selectionActionLabel={order !== null ? `시작 스킬 ${order}번` : "시작 스킬"}
        />
        {order !== null ? <StartingSkillBadge order={order} /> : null}
      </li>
    );
  };
  const renderSlot = (slot: number) => {
    const unit = unitsBySlot.get(slot);
    if (unit) return renderThumb(unit);
    return emptySlot ? emptySlot(slot) : <EmptyPartySlot key={slot} className={thumbWidth} />;
  };
  const strikers = slots.filter((slot) => isWalkthroughStrikerSlot(slot, partySize)).map(renderSlot);
  const specials = slots.filter((slot) => !isWalkthroughStrikerSlot(slot, partySize)).map(renderSlot);
  if (groupLabels) {
    return (
      <fieldset aria-label={label} className="m-0 min-w-0 border-0 p-0">
        <PartySlotGroups strikers={strikers} specials={specials} />
      </fieldset>
    );
  }
  return (
    <fieldset aria-label={label} className="flex min-w-0 flex-wrap items-start gap-x-3 gap-y-3 sm:gap-x-4">
      <ul className="flex flex-wrap gap-1.5 sm:gap-2">{strikers}</ul>
      <ul className="flex flex-wrap gap-1.5 sm:gap-2">{specials}</ul>
    </fieldset>
  );
}

// Up to three faces of a party, overlapping, for a mention chip or a list card.
export function PartyFaceStack({
  party,
  size = "sm",
  max = 3,
}: {
  party: Pick<WalkthroughParty, "units">;
  size?: "xs" | "sm";
  max?: number;
}) {
  const uids = [...party.units]
    .sort((left, right) => left.slot - right.slot)
    .flatMap((unit) => (unit.studentUid ? [unit.studentUid] : []))
    .slice(0, max);
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 items-center">
      {uids.map((uid, index) => (
        <span key={uid} className={cn("inline-flex rounded-full", index > 0 && (size === "xs" ? "-ml-1.5" : "-ml-2"))}>
          <RoundStudentImage studentUid={uid} size="sm" className={size === "xs" ? "size-[1.125rem]" : undefined} />
        </span>
      ))}
    </span>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Timeline notation
// ---------------------------------------------------------------------------------------------------------------------

export function timelineActionText(action: TimelineAction): string {
  return (action.text ?? "")
    .trim()
    .replace(/(?:^|\s*\/\s*)[-–—]+\s*$/, "")
    .trim();
}

export function timelineActionDetail(action: TimelineAction): string {
  return [action.copied ? "복제 스킬" : null, timelineActionText(action) || null].filter(Boolean).join(" · ");
}

export function timelineMarkerText(step: Pick<TimelineStep, "marker">): string {
  if (!step.marker) return "";
  if (step.marker.kind === "immediate") return step.marker.value || "즉시";
  return step.marker.value ?? "";
}

// Whether a timeline needs the wide timing column: a remaining time with a cost ("03:52.967 · 2.5코") stays on one line
// there. A timeline with short timings keeps the room for its actions.
export function hasLongTimelineMarker(steps: readonly Pick<TimelineStep, "marker">[]): boolean {
  return steps.some((step) => timelineMarkerText(step).length > 10);
}

// What a reader of a video could not make out about one action.
export type TimelineActionMark = {
  // A skill was used, but by whom could not be read.
  studentUnread?: boolean;
  // The skill has a target that could not be read.
  targetMissing?: boolean;
};

const UNREAD_STUDENT_NAME = "읽지 못한 학생";

function actionAccessibleName(
  action: TimelineAction,
  studentsByUid: WalkthroughStudentsByUid,
  unread: boolean,
): string {
  const detail = timelineActionDetail(action);
  if (!action.studentUid && !unread) return detail;
  return [
    unread ? UNREAD_STUDENT_NAME : walkthroughStudentName(studentsByUid, action.studentUid),
    action.targetStudentUid ? `대상 ${walkthroughStudentName(studentsByUid, action.targetStudentUid)}` : null,
    detail || null,
  ]
    .filter(Boolean)
    .join(", ");
}

// A step's actions as faces: a chevron between actions, and a skill with a target as one gray pill holding the student,
// an arrow, and the target. The detail text follows the faces. The same notation is used on the detail page, in the
// timeline editor's collapsed rows, and in the viewer.
export function TimelineActionSequence({
  actions,
  studentsByUid,
  size = "sm",
  marks,
}: {
  actions: readonly TimelineAction[];
  studentsByUid: WalkthroughStudentsByUid;
  size?: "sm" | "md";
  // In the order of `actions`.
  marks?: readonly (TimelineActionMark | undefined)[];
}) {
  const visible = actions
    .map((action, index) => ({ action, mark: marks?.[index] }))
    .filter(({ action, mark }) => action.studentUid || mark?.studentUnread || timelineActionText(action));
  const faceClassName = size === "md" ? "size-8" : undefined;
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
      {visible.map(({ action, mark }, index) => {
        const detail = timelineActionDetail(action);
        const unread = !action.studentUid && mark?.studentUnread === true;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: actions are an ordered list without their own ids
          <span key={index} className="inline-flex min-w-0 items-center gap-1.5">
            {index > 0 ? <ChevronRightIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" /> : null}
            {action.studentUid || unread ? (
              <span
                role="img"
                aria-label={actionAccessibleName(action, studentsByUid, unread)}
                className="inline-flex items-center gap-1"
              >
                <span
                  className={cn(
                    "inline-flex items-center",
                    action.targetStudentUid && "gap-1 rounded-full bg-v2-action-pair p-[3px]",
                  )}
                >
                  {action.studentUid ? (
                    <RoundStudentImage studentUid={action.studentUid} size="sm" className={faceClassName} />
                  ) : (
                    <span
                      className={cn(
                        "inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-v2-surface text-xs font-bold text-v2-warning",
                        faceClassName,
                      )}
                    >
                      ?
                    </span>
                  )}
                  {action.targetStudentUid ? (
                    <>
                      <ArrowRightIcon className="size-3.5 shrink-0 text-v2-fg-secondary" aria-hidden="true" />
                      <RoundStudentImage studentUid={action.targetStudentUid} size="sm" className={faceClassName} />
                    </>
                  ) : null}
                </span>
                {detail ? (
                  <span aria-hidden="true" className="text-xs font-semibold break-keep text-v2-fg-secondary">
                    {detail}
                  </span>
                ) : null}
              </span>
            ) : (
              <span className="rounded-md bg-v2-inset px-1.5 py-0.5 text-xs font-semibold text-v2-fg-secondary">
                {detail}
              </span>
            )}
            {mark?.targetMissing ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap text-v2-warning">
                <ExclamationTriangleIcon className="size-3.5 shrink-0" aria-hidden="true" />
                대상<span className="sr-only"> 확인 필요</span>
              </span>
            ) : null}
          </span>
        );
      })}
    </span>
  );
}

// A timeline divider: a line, the text, and a line.
export function TimelineDivider({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <span aria-hidden="true" className="h-px flex-1 bg-v2-divider" />
      <span className="max-w-64 truncate text-xs font-semibold text-v2-fg-secondary">{text || "설명글"}</span>
      <span aria-hidden="true" className="h-px flex-1 bg-v2-divider" />
      {children}
    </span>
  );
}

// What a screen adds to one step of a read-only timeline, such as the step's moment in a video.
export type TimelineStepRow = {
  anchorId?: string;
  className?: string;
  // Shown at the row's end.
  trailing?: ReactNode;
  // Makes the whole row a button.
  onSelect?: () => void;
  selected?: boolean;
  marks?: readonly (TimelineActionMark | undefined)[];
};

// A row with something at its end. The timing column holds a remaining time with a cost on one line.
const timedRowClassName =
  "grid min-h-11 w-full grid-cols-[minmax(0,8.75rem)_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-md bg-v2-inset px-3 py-2 text-left max-[345px]:grid-cols-[5rem_minmax(0,1fr)_auto] sm:grid-cols-[1rem_8.75rem_minmax(0,1fr)_auto]";

function TimedStepRow({
  step,
  number,
  row,
  studentsByUid,
}: {
  step: TimelineStep;
  number: number;
  row: TimelineStepRow;
  studentsByUid: WalkthroughStudentsByUid;
}) {
  const content = (
    <>
      <span className="hidden text-xs text-v2-fg-tertiary tabular-nums sm:block">{number}</span>
      <span className="text-sm font-semibold [overflow-wrap:anywhere] text-v2-link tabular-nums">
        {timelineMarkerText(step) || "시점 없음"}
      </span>
      <TimelineActionSequence actions={step.actions} studentsByUid={studentsByUid} marks={row.marks} />
      <span className="justify-self-end">{row.trailing}</span>
    </>
  );
  return (
    <li id={row.anchorId} className={cn("scroll-mt-[calc(var(--mobile-header-height,0px)+1rem)]", row.className)}>
      {row.onSelect ? (
        <button
          type="button"
          onClick={row.onSelect}
          aria-current={row.selected || undefined}
          className={cn(
            timedRowClassName,
            "cursor-pointer hover:bg-v2-filled-hover v2-interaction-transition",
            row.selected && "ring-2 ring-v2-ai-hue-sky ring-inset",
            v2FocusRing,
          )}
        >
          {content}
        </button>
      ) : (
        <div className={timedRowClassName}>{content}</div>
      )}
    </li>
  );
}

// A party's timeline, read-only: number, timing, actions, and note in one row on wide screens; the note drops under the
// actions on narrow ones.
export function WalkthroughTimelineSteps({
  steps,
  studentsByUid,
  label,
  stepRow,
  newestFirst = false,
}: {
  steps: readonly TimelineStep[];
  studentsByUid: WalkthroughStudentsByUid;
  label: string;
  stepRow?: (step: TimelineStep) => TimelineStepRow | undefined;
  // Lists the last step on top. Each step keeps its number.
  newestFirst?: boolean;
}) {
  const ordered = [...steps].sort((left, right) => left.order - right.order).map((step, index) => ({ step, index }));
  if (newestFirst) ordered.reverse();
  const wideMarker = hasLongTimelineMarker(steps);
  return (
    <ol aria-label={label} className="flex list-none flex-col gap-1">
      {ordered.map(({ step, index }) => {
        const row = stepRow?.(step);
        if (row) {
          return <TimedStepRow key={step.uid} step={step} number={index + 1} row={row} studentsByUid={studentsByUid} />;
        }
        return step.kind === "divider" ? (
          <li key={step.uid} className="flex min-h-9 items-center gap-3 px-3">
            <span className="hidden w-4 shrink-0 text-xs text-v2-fg-tertiary tabular-nums sm:block">{index + 1}</span>
            <TimelineDivider text={step.note ?? ""} />
          </li>
        ) : (
          <li
            key={step.uid}
            className={cn(
              "grid min-h-11 items-center gap-x-3 gap-y-1 rounded-md bg-v2-inset px-3 py-2",
              wideMarker
                ? "grid-cols-[minmax(0,8.75rem)_minmax(0,1fr)] max-[345px]:grid-cols-[5rem_minmax(0,1fr)] sm:grid-cols-[1rem_8.75rem_minmax(0,1fr)_minmax(0,0.6fr)]"
                : "grid-cols-[5rem_minmax(0,1fr)] sm:grid-cols-[1rem_5.5rem_minmax(0,1fr)_minmax(0,0.6fr)]",
            )}
          >
            <span className="hidden text-xs text-v2-fg-tertiary tabular-nums sm:block">{index + 1}</span>
            <span className="text-sm font-semibold [overflow-wrap:anywhere] text-v2-link tabular-nums">
              {timelineMarkerText(step) || "시점 없음"}
            </span>
            <TimelineActionSequence actions={step.actions} studentsByUid={studentsByUid} />
            {step.note?.trim() ? (
              <span className="col-start-2 text-xs break-words text-v2-fg-secondary sm:col-start-auto">
                {step.note}
              </span>
            ) : (
              <span className="hidden sm:block" />
            )}
          </li>
        );
      })}
    </ol>
  );
}
