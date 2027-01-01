import { PlusIcon } from "@heroicons/react/16/solid";
import { QuestionMarkCircleIcon } from "@heroicons/react/24/outline";
import { useEffect, useRef, useState } from "react";
import { Button } from "~/components/v2/primitives/Button";
import { Dialog } from "~/components/v2/primitives/Dialog";
import { IconButton } from "~/components/v2/primitives/IconButton";
import { NumberInput } from "~/components/v2/primitives/NumberInput";
import { Popover } from "~/components/v2/primitives/Popover";
import { SearchInput } from "~/components/v2/primitives/SearchInput";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { MAX_RECRUITMENT_STACK } from "~/domain/pyroxene-recruitment-goal";
import { CALL_CHARGE_CEILING, CALL_CHARGE_MIDPOINT } from "~/domain/recruitment-call-charge-simulation";
import {
  getPickupStackScope,
  isPickupTarget,
  listRecruitmentTargetCandidates,
  type RecruitmentChargeScope,
  type RecruitmentStacks,
} from "~/domain/recruitment-simulation";
import { getObtainedPull, type SimulationRun } from "~/domain/recruitment-simulation-session";
import type { RecruitmentPoolSnapshot, SimulationStudent } from "~/domain/recruitment-simulator";
import { cn } from "~/lib/utils";
import { SimulatorStudentThumb } from "./SimulatorStudentThumb";
import { formatCount } from "./simulator-format";
import { messages as recruitmentSimulatorMessages } from "~/messages/recruitment-simulator/simulator";

const blockHeadingClassName = "text-[0.8125rem] font-bold text-v2-fg-secondary";
// Before the first pull the targets are the first thing to do on the screen, so their heading is as large as a section's.
const startHeadingClassName = "text-base font-semibold text-v2-fg";
const cellLabelClassName = "truncate text-center text-[0.6875rem] leading-[0.9375rem] text-v2-fg-tertiary";
const orderBadgeClassName =
  "absolute top-0.5 right-0.5 min-w-[1.125rem] rounded-full bg-v2-selected-on-media px-1 text-center text-[0.6875rem] leading-[1.125rem] font-bold text-v2-on-media tabular-nums";

/** The planner's stacks as the screen got them: read, none entered, or the read failed. */
export type PlannerStacksState = { kind: "stacks"; stacks: RecruitmentStacks } | { kind: "none" } | { kind: "failed" };

function TargetCell({
  student,
  index,
  obtainedAt,
  label,
  dimmed,
  selectable = false,
  onToggle,
}: {
  student: SimulationStudent;
  /** 0-based position among the targets; -1 when the student is not a target. */
  index: number;
  obtainedAt: number | null;
  label: string | null;
  dimmed: boolean;
  /** Shows an empty mark where the order number goes, so an unselected student reads as one to choose. */
  selectable?: boolean;
  onToggle: () => void;
}) {
  const t = recruitmentSimulatorMessages[useSiteLanguage()];
  const selected = index >= 0;
  const detail = [label, selected ? t.targetRank({ rank: index + 1 }) : null, obtainedAt ? t.obtainedOn({ pull: obtainedAt }) : null]
    .filter(Boolean)
    .join(", ");
  return (
    <div className="flex w-16 shrink-0 flex-col gap-0.5 min-[1360px]:w-14">
      <div className={cn("relative rounded-md", selected && "ring-2 ring-v2-accent-solid")}>
        <SimulatorStudentThumb
          student={student}
          onSelect={onToggle}
          selected={selected}
          showSelectedIndicator={false}
          selectionActionLabel={t.select}
          mutedWhenUnselected={dimmed}
          grayscaleWhenUnselected={dimmed}
          scrimAriaLabel={detail || undefined}
        />
        {selected ? (
          <span aria-hidden="true" className={orderBadgeClassName}>
            {index + 1}
          </span>
        ) : selectable ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0.5 right-0.5 size-[1.125rem] rounded-full border-2 border-v2-on-media bg-v2-scrim/50"
          />
        ) : null}
      </div>
      {label ? <span className={cellLabelClassName}>{label}</span> : null}
      {obtainedAt ? (
        <span className="text-center text-[0.6875rem] leading-[0.9375rem] font-bold text-v2-success tabular-nums">
          {t.obtainedBefore}
          {formatCount(obtainedAt)}
          {t.obtainedAfter}
        </span>
      ) : null}
    </div>
  );
}

function normalizeSearchText(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function TargetSearchDialog({
  open,
  onClose,
  students,
  targets,
  onToggle,
}: {
  open: boolean;
  onClose: () => void;
  students: SimulationStudent[];
  targets: readonly string[];
  onToggle: (uid: string) => void;
}) {
  const t = recruitmentSimulatorMessages[useSiteLanguage()];
  const [query, setQuery] = useState("");
  const normalized = normalizeSearchText(query);
  const found = normalized
    ? students.filter((student) =>
        [student.name, student.uid, ...(student.searchNames ?? [])].some((value) =>
          normalizeSearchText(value).includes(normalized),
        ),
      )
    : [];
  return (
    <Dialog open={open} onClose={onClose} title={t.selectTargets} size="sm">
      <SearchInput aria-label={t.searchOthers} placeholder={t.searchOthers} value={query} onChange={setQuery} />
      <div className="min-h-24 overflow-y-auto">
        {normalized && found.length === 0 ? (
          <p className="text-sm text-v2-fg-secondary">{t.noResults}</p>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(3.75rem,1fr))] gap-2 p-0.5">
            {found.map((student) => {
              const index = targets.indexOf(student.uid);
              return (
                <TargetCell
                  key={student.uid}
                  student={student}
                  index={index}
                  obtainedAt={null}
                  label={`★${student.initialTier}`}
                  dimmed={false}
                  onToggle={() => onToggle(student.uid)}
                />
              );
            })}
          </div>
        )}
      </div>
    </Dialog>
  );
}

/** Who to obtain: the event's pickups and any other student, picked in the order they are recruited. */
export function TargetsBlock({
  snapshot,
  targets,
  run,
  mixedScopes,
  onToggle,
}: {
  snapshot: RecruitmentPoolSnapshot;
  targets: readonly string[];
  run: SimulationRun;
  /** The event's pickups use both stack kinds, so each pickup names its own. */
  mixedScopes: boolean;
  onToggle: (uid: string) => void;
}) {
  const t = recruitmentSimulatorMessages[useSiteLanguage()];
  const [searching, setSearching] = useState(false);
  const candidates = listRecruitmentTargetCandidates(snapshot);
  const pool = candidates.filter((student) => !isPickupTarget(snapshot, student.uid));
  const extraTargets = targets
    .filter((uid) => !isPickupTarget(snapshot, uid))
    .flatMap((uid) => candidates.find((student) => student.uid === uid) ?? []);
  const pulled = run.total > 0;
  const cell = (student: SimulationStudent, label: string | null) => (
    <TargetCell
      key={student.uid}
      student={student}
      index={targets.indexOf(student.uid)}
      obtainedAt={targets.includes(student.uid) ? getObtainedPull(run, student.uid) : null}
      label={label}
      // Grey students look unavailable, so only a run that has started sets the others apart from its targets.
      dimmed={pulled && targets.length > 0}
      selectable={!pulled}
      onToggle={() => onToggle(student.uid)}
    />
  );
  return (
    <div className="min-w-0">
      <div className="mb-2.5 flex min-h-7 items-center justify-between gap-2">
        <h2 className={pulled ? blockHeadingClassName : startHeadingClassName}>
          {pulled ? t.targets : t.selectTargets}
        </h2>
        <Button size="sm" onClick={() => setSearching(true)}>
          <PlusIcon className="size-3.5" aria-hidden="true" />
          {t.addOther}
        </Button>
      </div>
      <div className="relative -mx-v2-block-p flex gap-2 overflow-x-auto px-v2-block-p pt-0.5 pb-1">
        {snapshot.pickupStudents.map((student) => {
          const scope = getPickupStackScope(snapshot, student.uid);
          return cell(student, mixedScopes && scope ? t.shortStacks[scope] : null);
        })}
        {extraTargets.length > 0 ? (
          <>
            <span aria-hidden="true" className="mx-0.5 mt-1 mb-[1.875rem] w-px shrink-0 bg-v2-divider" />
            {extraTargets.map((student) => cell(student, t.otherStudent))}
          </>
        ) : null}
      </div>
      <TargetSearchDialog
        open={searching}
        onClose={() => setSearching(false)}
        students={pool}
        targets={targets}
        onToggle={onToggle}
      />
    </div>
  );
}

function StackInput({ value, label, onChange }: { value: number; label: string; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const toStack = (raw: string) => Math.min(MAX_RECRUITMENT_STACK, Math.max(0, Math.round(Number(raw) || 0)));
  return (
    <NumberInput
      compact
      min={0}
      max={MAX_RECRUITMENT_STACK}
      step={1}
      aria-label={label}
      value={draft}
      className="w-16 text-right"
      // The stack counts as typed, so a press on a recruit button that blurs the field lands on the same button.
      onChange={(event) => {
        const raw = event.currentTarget.value;
        setDraft(raw);
        if (raw.trim() !== "") onChange(toStack(raw));
      }}
      onBlur={() => {
        const next = toStack(draft);
        setDraft(String(next));
        onChange(next);
      }}
    />
  );
}

function StackRow({
  scope,
  value,
  startValue,
  pulled,
  onStartChange,
}: {
  scope: RecruitmentChargeScope;
  value: number;
  startValue: number;
  pulled: boolean;
  onStartChange: (scope: RecruitmentChargeScope, value: number) => void;
}) {
  const t = recruitmentSimulatorMessages[useSiteLanguage()];
  const label = t.stacks[scope];
  const showStart = pulled && startValue !== value;
  return (
    <div>
      <div className="flex min-h-7 items-center justify-between gap-2">
        <span className="text-[0.8125rem] font-bold text-v2-fg">{label}</span>
        {pulled ? (
          <span className="min-w-10 text-right text-[0.9375rem] font-bold text-v2-fg tabular-nums">
            {formatCount(value)}
          </span>
        ) : (
          <StackInput value={value} label={t.startingStackOf({ label })} onChange={(next) => onStartChange(scope, next)} />
        )}
      </div>
      <div
        role="img"
        aria-label={`${label} ${value} / ${CALL_CHARGE_CEILING}`}
        className="relative mt-2 h-2 rounded-sm bg-v2-fg-tertiary/25 dark:bg-v2-inset"
      >
        <span
          className="absolute inset-y-0 left-0 rounded-sm bg-v2-accent"
          style={{ width: `${(value / CALL_CHARGE_CEILING) * 100}%` }}
        />
        <span className="absolute -top-[3px] -bottom-[3px] left-1/2 -ml-px w-0.5 rounded-[1px] bg-v2-fg-tertiary" />
        {showStart ? (
          <span
            title={t.startingStackValue({ value: startValue })}
            className="absolute -top-1 -ml-1 size-0 border-4 border-transparent border-t-v2-fg-secondary"
            style={{ left: `${(startValue / CALL_CHARGE_CEILING) * 100}%` }}
          />
        ) : null}
      </div>
      <div className="relative mt-[3px] h-4 text-[0.6875rem] text-v2-fg-tertiary tabular-nums">
        <span className="absolute left-0">0</span>
        <span className="absolute inset-x-0 text-center">{CALL_CHARGE_MIDPOINT}</span>
        <span className="absolute right-0">{CALL_CHARGE_CEILING}</span>
      </div>
    </div>
  );
}

function StackHelpBody({
  legacy,
  scopes,
  stacks,
  pulled,
  fromPlanner,
}: {
  legacy: boolean;
  scopes: readonly RecruitmentChargeScope[];
  stacks: RecruitmentStacks;
  pulled: boolean;
  fromPlanner: boolean;
}) {
  const t = recruitmentSimulatorMessages[useSiteLanguage()];
  if (legacy) {
    return <p className="text-sm text-v2-fg-secondary">{t.legacyHelp}</p>;
  }
  return (
    <div className="space-y-2 text-sm leading-relaxed text-v2-fg-secondary">
      <dl className="grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-0.5">
        <dt className="font-bold text-v2-fg tabular-nums">{CALL_CHARGE_MIDPOINT}</dt>
        <dd>{t.midpointHelp}</dd>
        <dt className="font-bold text-v2-fg tabular-nums">{CALL_CHARGE_CEILING}</dt>
        <dd>{t.ceilingHelp}</dd>
      </dl>
      <p>{t.resetStackHelp}</p>
      <ul className="space-y-0.5">
        {scopes.map((scope) => {
          const next = stacks[scope] < CALL_CHARGE_MIDPOINT ? CALL_CHARGE_MIDPOINT : CALL_CHARGE_CEILING;
          return (
            <li key={scope} className="flex justify-between gap-4 font-semibold text-v2-fg tabular-nums">
              <span>{t.stacks[scope]}</span>
              <span>{t.pullsToNext({ next, pulls: next - stacks[scope] })}</span>
            </li>
          );
        })}
      </ul>
      {pulled ? <p>{t.resetToChange}</p> : fromPlanner ? <p>{t.loadedFromPlanner}</p> : null}
    </div>
  );
}

/** The (?) beside the stack title. The panel lists what the stacks do and updates while it is open. */
function StackHelp(
  props: Parameters<typeof StackHelpBody>[0] & { open: boolean; onOpenChange: (open: boolean) => void },
) {
  const { open, onOpenChange, ...body } = props;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const helpLabel = recruitmentSimulatorMessages[useSiteLanguage()].stackHelp;
  // The panel has nothing to tab to, and it sits at the end of the page, so Tab would carry focus off to the top. It closes
  // the panel and puts focus back on the trigger instead. The panel is a portal, so this is read from the document.
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !(event.target instanceof Element)) return;
      if (!event.target.closest(`[role="dialog"][aria-label="${helpLabel}"]`)) return;
      event.preventDefault();
      onOpenChange(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange, helpLabel]);
  return (
    <>
      <IconButton
        ref={triggerRef}
        icon={QuestionMarkCircleIcon}
        label={helpLabel}
        showTitle={false}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="size-7"
        onClick={() => onOpenChange(!open)}
      />
      <Popover
        open={open}
        label={helpLabel}
        onClose={() => onOpenChange(false)}
        returnFocusRef={triggerRef}
        focusPanelIfNoFocusable
      >
        <StackHelpBody {...body} />
      </Popover>
    </>
  );
}

/** The stacks: typed in before the first pull, then followed as the run goes on. */
export function StacksBlock({
  legacy,
  scopes,
  startStacks,
  stacks,
  pulled,
  planner,
  helpOpen,
  onHelpOpenChange,
  onStartChange,
}: {
  legacy: boolean;
  scopes: readonly RecruitmentChargeScope[];
  startStacks: RecruitmentStacks;
  stacks: RecruitmentStacks;
  pulled: boolean;
  planner: PlannerStacksState;
  helpOpen: boolean;
  onHelpOpenChange: (open: boolean) => void;
  onStartChange: (scope: RecruitmentChargeScope, value: number) => void;
}) {
  const t = recruitmentSimulatorMessages[useSiteLanguage()];
  const fromPlanner =
    planner.kind === "stacks" && scopes.every((scope) => startStacks[scope] === planner.stacks[scope]);
  return (
    <div className="space-y-3.5">
      <div className="mb-2.5 flex min-h-7 items-center gap-0.5">
        <h2 className={blockHeadingClassName}>
          {legacy ? t.legacyTitle : pulled ? t.stackTitle : t.startingStackTitle}
        </h2>
        <StackHelp
          legacy={legacy}
          scopes={scopes}
          stacks={stacks}
          pulled={pulled}
          fromPlanner={fromPlanner}
          open={helpOpen}
          onOpenChange={onHelpOpenChange}
        />
      </div>
      {legacy
        ? null
        : scopes.map((scope) => (
            <StackRow
              key={scope}
              scope={scope}
              value={stacks[scope]}
              startValue={startStacks[scope]}
              pulled={pulled}
              onStartChange={onStartChange}
            />
          ))}
      {!legacy && planner.kind === "failed" ? (
        <StatusNotice tone="warning" boxed>
          {t.plannerFailed}
        </StatusNotice>
      ) : null}
    </div>
  );
}
