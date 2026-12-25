import { CheckIcon, ChevronUpIcon, PauseIcon } from "@heroicons/react/16/solid";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { forwardRef, useRef, useState } from "react";
import { ResourceIcon } from "~/components/v2/features/pyroxene/pyroxene-ui";
import { Button } from "~/components/v2/primitives/Button";
import { Popover } from "~/components/v2/primitives/Popover";
import { TooltipButton } from "~/components/v2/primitives/TooltipButton";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { RecruitmentSpending } from "~/domain/recruitment-simulation";
import type { SessionStatus } from "~/domain/recruitment-simulation-session";
import type { GameTextLanguage } from "~/lib/game-text";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../../layout/styles";
import { SimulatorStudentThumb } from "./SimulatorStudentThumb";
import { formatCount, formatTier3Rate } from "./simulator-format";
import { messages as recruitmentSimulatorMessages } from "~/messages/recruitment-simulator/simulator";

export type PickupChoice = {
  uid: string;
  name: string;
  nameLanguage?: GameTextLanguage;
  /** The stack kind of the pickup and its stack now; null when the rule has no stacks. */
  stack: { label: string; value: number } | null;
  /** 1-based position among the targets; null when the pickup is not a target. */
  targetOrder: number | null;
};

function PickupMenu({
  choices,
  activeUid,
  disabled,
  onChoose,
}: {
  choices: readonly PickupChoice[];
  activeUid: string;
  disabled: boolean;
  onChoose: (uid: string) => void;
}) {
  const t = recruitmentSimulatorMessages[useSiteLanguage()];
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const active = choices.find((choice) => choice.uid === activeUid);
  if (!active) return null;
  // On a phone the chip is only the portrait and "스택" over the number: the kind follows from the student shown.
  const stackWord = active.stack?.label.split(" ").at(-1);
  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          active.stack
            ? t.pickupStudentChipWithStack({
                name: active.name,
                stack: `${active.stack.label} ${active.stack.value}`,
              })
            : t.pickupStudentChip({ name: active.name })
        }
        onClick={() => setOpen((current) => !current)}
        className={cn(
          "flex h-8 max-w-48 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-v2-inset py-0 pr-0.5 pl-1 hover:bg-v2-filled-hover disabled:cursor-not-allowed disabled:opacity-60 sm:gap-1.5 sm:pr-2 v2-interaction-transition",
          v2FocusRing,
        )}
      >
        <SimulatorStudentThumb student={active} small fluid={false} showCaption={false} captionPlacement="below" />
        <span className="min-w-0 text-left text-xs leading-tight font-semibold text-v2-fg">
          <span lang={active.nameLanguage} className="hidden truncate sm:block">
            {active.name}
          </span>
          {active.stack ? (
            <small className="block text-center text-[0.625rem] font-medium text-v2-fg-tertiary tabular-nums sm:text-left">
              <span className="hidden sm:inline">{active.stack.label} </span>
              <span className="block sm:hidden">{stackWord}</span>
              <b className="font-medium">{active.stack.value}</b>
            </small>
          ) : null}
        </span>
        <ChevronUpIcon className="size-3.5 shrink-0" aria-hidden="true" />
      </button>
      <Popover
        open={open}
        label={t.pickupStudent}
        onClose={() => setOpen(false)}
        returnFocusRef={triggerRef}
        placement="above"
        autoFocus={false}
      >
        <p id="simulator-pickup-menu-title" className="mb-1.5 text-xs font-semibold text-v2-fg-tertiary">
          {t.pickupStudent}
        </p>
        <div
          role="menu"
          aria-labelledby="simulator-pickup-menu-title"
          className="-mx-1.5 flex flex-col"
          onKeyDown={(event) => {
            const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitemradio"]'));
            const current = items.indexOf(document.activeElement as HTMLElement);
            const move = (index: number) => {
              event.preventDefault();
              items[(index + items.length) % items.length]?.focus();
            };
            if (event.key === "ArrowDown") move(current + 1);
            else if (event.key === "ArrowUp") move(current - 1);
            else if (event.key === "Home") move(0);
            else if (event.key === "End") move(items.length - 1);
            else if (event.key === "Tab") setOpen(false);
          }}
        >
          {choices.map((choice) => {
            const note = [choice.stack?.label, choice.targetOrder ? t.targetRank({ rank: choice.targetOrder }) : null]
              .filter(Boolean)
              .join(" · ");
            const checked = choice.uid === activeUid;
            return (
              <button
                key={choice.uid}
                ref={(element) => {
                  // The menu opens on the pickup in use.
                  if (checked) element?.focus();
                }}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                tabIndex={-1}
                onClick={() => {
                  onChoose(choice.uid);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-2.5 rounded-md px-1.5 py-1.5 text-left hover:bg-v2-hover v2-interaction-transition",
                  v2FocusRing,
                )}
              >
                <SimulatorStudentThumb
                  student={choice}
                  small
                  fluid={false}
                  showCaption={false}
                  captionPlacement="below"
                />
                <span className="min-w-0 flex-1 text-[0.8125rem] font-semibold text-v2-fg">
                  <span lang={choice.nameLanguage}>{choice.name}</span>
                  {note ? (
                    <small className="block text-[0.6875rem] font-medium text-v2-fg-tertiary">{note}</small>
                  ) : null}
                </span>
                {checked ? <CheckIcon className="size-3.5 shrink-0 text-v2-accent" aria-hidden="true" /> : null}
              </button>
            );
          })}
        </div>
      </Popover>
    </>
  );
}

function StatusMark({ status, completed }: { status: SessionStatus; completed: boolean }) {
  const t = recruitmentSimulatorMessages[useSiteLanguage()];
  if (status === "running") {
    return <ArrowPathIcon className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />;
  }
  if (completed) {
    return (
      <span role="img" aria-label={t.allObtained} title={t.allObtained} className="inline-flex">
        <CheckIcon className="size-3.5" aria-hidden="true" />
      </span>
    );
  }
  if (status === "stopped") {
    return (
      <span role="img" aria-label={t.stopped} title={t.stopped} className="inline-flex">
        <PauseIcon className="size-3.5" aria-hidden="true" />
      </span>
    );
  }
  return null;
}

export type RecruitControlsProps = {
  status: SessionStatus;
  canRunUntilTargets: boolean;
  pickups: readonly PickupChoice[];
  activeUid: string | null;
  onPullTen: () => void;
  onPullHundred: () => void;
  onRunUntilTargets: () => void;
  onStop: () => void;
  onChoosePickup: (uid: string) => void;
};

/** The pickup being recruited and the buttons that recruit: in the empty results card at first, then in the floating bar. */
export function RecruitControls({
  status,
  canRunUntilTargets,
  pickups,
  activeUid,
  onPullTen,
  onPullHundred,
  onRunUntilTargets,
  onStop,
  onChoosePickup,
}: RecruitControlsProps) {
  const t = recruitmentSimulatorMessages[useSiteLanguage()];
  const running = status === "running";
  return (
    <div data-recruit-buttons className="flex items-center gap-1 sm:gap-1.5">
      {activeUid ? (
        <PickupMenu choices={pickups} activeUid={activeUid} disabled={running} onChoose={onChoosePickup} />
      ) : null}
      <Button
        variant="primary"
        className="flex-auto max-sm:px-1 max-sm:text-[0.8125rem]"
        disabled={running}
        onClick={onPullTen}
      >
        {t.pullTen}
      </Button>
      <Button className="flex-auto max-sm:px-1 max-sm:text-[0.8125rem]" disabled={running} onClick={onPullHundred}>
        {t.pullHundred}
      </Button>
      {/* One button in one place: pressing "중지" always lands on the button the run started from. */}
      <Button
        className="flex-auto max-sm:px-1 max-sm:text-[0.8125rem]"
        disabled={!running && !canRunUntilTargets}
        onClick={running ? onStop : onRunUntilTargets}
      >
        {running ? (
          t.stop
        ) : t.untilTargetsShort === t.untilTargets ? (
          t.untilTargets
        ) : (
          <>
            <span className="sm:hidden">{t.untilTargetsShort}</span>
            <span className="max-sm:hidden">{t.untilTargets}</span>
          </>
        )}
      </Button>
    </div>
  );
}

/**
 * The floating bar: what the run has used so far, and the buttons that move it on. The pickup being recruited is chosen
 * in the chip at its left. It is a two-row capsule, so it does not use `PageActionBar`'s single row of summary and actions.
 */
export const SimulatorActionBar = forwardRef<
  HTMLDivElement,
  RecruitControlsProps & {
    total: number;
    tier3: number;
    spending: RecruitmentSpending;
    completed: boolean;
    onReset: () => void;
    className?: string;
  }
>(function SimulatorActionBar({ total, tier3, spending, status, completed, onReset, className, ...controls }, ref) {
  const t = recruitmentSimulatorMessages[useSiteLanguage()];
  const rate = formatTier3Rate(tier3, total);
  return (
    <div
      ref={ref}
      data-v2-fixed-bar="bottom"
      data-page-bottom-bar=""
      className={cn(
        "v2-floating-inverse sticky mt-auto bottom-[calc(var(--mobile-nav-height)+var(--mobile-nav-tip-space,0px)+0.5rem)] z-20 mx-auto flex w-full flex-col gap-2 rounded-[14px] p-2 shadow-lg backdrop-blur-md sm:w-fit sm:max-w-full sm:min-w-[min(100%,35rem)] lg:bottom-4",
        className,
      )}
    >
      {total > 0 ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 pt-0.5 pr-0.5 pl-1.5 sm:gap-x-4 sm:pl-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[0.8125rem] sm:gap-x-3.5 font-semibold text-v2-fg-secondary tabular-nums sm:flex-none">
            <b className="inline-flex items-center gap-1 text-[0.9375rem] text-v2-fg">
              <StatusMark status={status} completed={completed} />
              {formatCount(total)}
              {t.totalAfter}
            </b>
            {spending.freePulls > 0 ? (
              <span>
                {t.barFreeBefore}
                {formatCount(spending.freePulls)}
                {t.barFreeAfter}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1">
              <ResourceIcon resource="pyroxene" className="my-0 size-4.5" />
              {formatCount(spending.pyroxene)}
            </span>
            {spending.tickets > 0 ? (
              <span className="inline-flex items-center gap-1">
                <ResourceIcon resource="tenTimeTicket" className="my-0 size-4.5" />
                {formatCount(spending.tickets)}
              </span>
            ) : null}
            <TooltipButton label={t.tier3Label({ rate })} tooltip={t.tier3Tooltip} className="rounded-sm">
              ★3 {rate}
            </TooltipButton>
          </div>
          <Button size="sm" variant="danger-subtle" className="ml-auto" onClick={onReset}>
            {t.reset}
          </Button>
        </div>
      ) : null}
      <RecruitControls {...controls} status={status} />
    </div>
  );
});
