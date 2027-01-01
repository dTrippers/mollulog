import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { MinusCircleIcon, PlusCircleIcon } from "@heroicons/react/24/outline";
import { type ElementType, type ReactNode, useRef, useState } from "react";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { PartySlotView } from "~/domain/raid-party";
import { cn } from "~/lib/utils";
import { messages } from "~/messages/raids/raid-party-card";
import { getV2LinkTransitionProps } from "../../layout/screen-transition";
import { useV2Page } from "../../layout/V2Page";
import { EmptyPartySlot } from "../raid-records/PartySlotGroups";
import { StudentQuickPanel, studentQuickPanelRowClassName } from "../students/StudentQuickPanel";
import { StudentThumb } from "../students/StudentThumb";
import { splitVisibleStudentName } from "../students/split-student-name";
import { TierFace, tierMeaning } from "../students/TierFace";
import { StartingSkillBadge } from "../walkthroughs/walkthrough-parts";

export type RaidPartyStudentAction = {
  key: string;
  label: string;
  /** The tier that the label names in parentheses. The row draws it as its icon and number; the label is still read out. */
  tier?: number;
  Icon: ElementType;
  to?: string;
  onSelect?: () => void;
};

export type RaidPartyCardStat = { label: string; value: ReactNode };

export const INCLUDE_ACTION_ICON = PlusCircleIcon;
export const EXCLUDE_ACTION_ICON = MinusCircleIcon;

const SLOT_COUNT = 6;

// The in-game assist mark: a blue "A" on the portrait's bottom-left corner.
function AssistMark() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute bottom-0 left-0 z-10 flex size-4 items-center justify-center rounded-tr rounded-bl-md bg-v2-attr-blue text-[0.625rem] leading-none font-bold text-v2-on-media"
    >
      A
    </span>
  );
}

function ActionLabel({ label, tier }: Pick<RaidPartyStudentAction, "label" | "tier">) {
  const language = useSiteLanguage();
  if (tier === undefined) return <span className="min-w-0 flex-1">{label}</span>;
  const [before, after] = label.split(`(${tierMeaning(tier, language)})`);
  return (
    <span className="min-w-0 flex-1">
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className="break-keep">
        {before}
        <span className="whitespace-nowrap">
          (
          <span className="inline-flex align-bottom">
            <TierFace tier={tier} />
          </span>
          )
        </span>
        {after}
      </span>
    </span>
  );
}

function PartySlot({
  slot,
  getActions,
  reserveTierLine,
}: {
  slot: PartySlotView;
  getActions?: (slot: PartySlotView) => RaidPartyStudentAction[];
  // Keeps the line under the portrait when another slot of the party shows its growth there, so portraits stay aligned.
  reserveTierLine: boolean;
}) {
  const { stacked } = useV2Page();
  const language = useSiteLanguage();
  const text = messages[language];
  const anchorRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  if (!slot.uid) {
    // An empty slot is a list item of its own; the grid aligns it to the top beside portraits with a growth line.
    return <EmptyPartySlot className="min-w-0 self-start" square />;
  }
  const fullName = slot.name || text.unknownStudent;
  const { name, variant } = splitVisibleStudentName(fullName);
  const nameLanguage = slot.name ? slot.nameLanguage : undefined;
  const actions = getActions?.(slot) ?? [];
  const accessibleName = [
    fullName,
    slot.tier ? tierMeaning(slot.tier, language) : null,
    slot.startingSkillOrder != null ? text.startingSkill({ order: slot.startingSkillOrder }) : null,
    slot.isAssist ? text.assist : null,
    slot.unrecruited ? text.unrecruited : null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <li className="min-w-0">
      <div ref={anchorRef} className={cn("relative", slot.unrecruited && "opacity-50 grayscale")}>
        <StudentThumb
          ref={triggerRef}
          studentUid={slot.uid}
          name={name}
          variant={variant}
          nameLanguage={nameLanguage}
          fluid
          square
          showCaption={false}
          scrimAriaLabel={accessibleName}
          onOpen={() => setOpen((current) => !current)}
          expanded={open && !stacked}
        />
        {slot.startingSkillOrder != null ? <StartingSkillBadge order={slot.startingSkillOrder} /> : null}
        {slot.isAssist ? <AssistMark /> : null}
      </div>
      {reserveTierLine ? (
        // The growth sits under the portrait, never over the outfit; the button's name already says it.
        <span
          aria-hidden="true"
          className="mt-0.5 flex h-4 items-center justify-center text-xs leading-none font-medium text-v2-fg-secondary"
        >
          {slot.tier ? <TierFace tier={slot.tier} iconClassName="size-3" /> : null}
        </span>
      ) : null}
      <StudentQuickPanel
        open={open}
        onClose={() => setOpen(false)}
        returnFocusRef={triggerRef}
        anchorRef={anchorRef}
        name={name}
        variant={variant}
        nameLanguage={nameLanguage}
        attackType={slot.attackType}
        defenseType={slot.defenseType}
        role={slot.role}
        detailHref={`/students/${slot.uid}`}
        onSheetExited={() => triggerRef.current?.focus({ preventScroll: true })}
      >
        {actions.length > 0
          ? actions.map((action) =>
              action.to ? (
                <Link
                  key={action.key}
                  to={action.to}
                  prefetch="intent"
                  className={studentQuickPanelRowClassName}
                  {...getV2LinkTransitionProps("forward", () => setOpen(false))}
                >
                  <action.Icon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
                  <ActionLabel label={action.label} tier={action.tier} />
                  <ChevronRightIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
                </Link>
              ) : (
                <button
                  key={action.key}
                  type="button"
                  className={studentQuickPanelRowClassName}
                  onClick={() => {
                    setOpen(false);
                    action.onSelect?.();
                  }}
                >
                  <action.Icon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
                  <ActionLabel label={action.label} tier={action.tier} />
                </button>
              ),
            )
          : null}
      </StudentQuickPanel>
    </li>
  );
}

// One party: six slots on one row, without the STRIKER/SPECIAL split.
export function RaidPartySlots({
  slots,
  label,
  getActions,
}: {
  slots: PartySlotView[];
  label: string;
  getActions?: (slot: PartySlotView) => RaidPartyStudentAction[];
}) {
  const padded = [...slots];
  const reserveTierLine = slots.some((slot) => slot.uid && slot.tier);
  while (padded.length < SLOT_COUNT) {
    padded.push({ uid: null, name: null, tier: null, isAssist: false, unrecruited: false });
  }
  return (
    <ul aria-label={label} className="grid max-w-[20rem] grid-cols-6 gap-1.5">
      {padded.map((slot, index) => (
        // Slots keep their order; a party never reorders while it is on screen.
        // biome-ignore lint/suspicious/noArrayIndexKey: The slot position is the slot's identity.
        <PartySlot key={index} slot={slot} getActions={getActions} reserveTierLine={reserveTierLine} />
      ))}
    </ul>
  );
}

// A formation of one or more parties with its numbers: a party per row, the numbers in a panel on the right once the
// card itself is wide enough (460px) and under the parties before that, and the actions at the bottom right.
export function RaidPartyCard({
  heading,
  parties,
  stats,
  tierBadge,
  actions,
  getStudentActions,
  className,
}: {
  heading: ReactNode;
  parties: PartySlotView[][];
  stats: RaidPartyCardStat[];
  // The fixed slot after the heading, such as the badge of a formation the Sensei can clear.
  tierBadge?: ReactNode;
  actions?: ReactNode;
  getStudentActions?: (slot: PartySlotView) => RaidPartyStudentAction[];
  className?: string;
}) {
  const text = messages[useSiteLanguage()];
  return (
    <article className={cn("@container flex min-w-0 flex-col gap-3 rounded-lg bg-v2-surface p-v2-block-p", className)}>
      <div className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1">
        <h3 className="text-sm font-semibold text-v2-fg tabular-nums">{heading}</h3>
        {tierBadge}
      </div>
      <div className="flex flex-col gap-3 @min-[28.75rem]:grid @min-[28.75rem]:grid-cols-[minmax(0,1fr)_9.25rem] @min-[28.75rem]:items-start @min-[28.75rem]:gap-3.5">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {parties.map((slots, index) =>
            parties.length > 1 ? (
              // A formation of several parties numbers each row on its left.
              // biome-ignore lint/suspicious/noArrayIndexKey: Parties keep their recorded order.
              <div key={index} className="grid grid-cols-[0.75rem_minmax(0,1fr)] items-center gap-1.5">
                <span aria-hidden="true" className="text-xs font-semibold text-v2-fg-tertiary tabular-nums">
                  {index + 1}
                </span>
                <RaidPartySlots
                  slots={slots}
                  label={text.party({ number: index + 1 })}
                  getActions={getStudentActions}
                />
              </div>
            ) : (
              <RaidPartySlots
                // biome-ignore lint/suspicious/noArrayIndexKey: Parties keep their recorded order.
                key={index}
                slots={slots}
                label={text.party({ number: index + 1 })}
                getActions={getStudentActions}
              />
            ),
          )}
        </div>
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(5.75rem,1fr))] gap-x-3.5 gap-y-2 rounded-lg bg-v2-inset px-3 py-2.5 @min-[28.75rem]:grid-cols-1 @min-[28.75rem]:gap-y-2.5">
          {stats.map((stat) => (
            <div key={stat.label} className="min-w-0">
              <dt className="text-xs font-medium text-v2-fg-tertiary">{stat.label}</dt>
              <dd className="mt-px text-sm font-semibold whitespace-nowrap text-v2-fg tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {actions ? <div className="flex flex-wrap items-center justify-end gap-2">{actions}</div> : null}
    </article>
  );
}
