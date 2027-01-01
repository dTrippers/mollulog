import { ExclamationTriangleIcon, PlayIcon, StarIcon } from "@heroicons/react/16/solid";
import { UserIcon } from "@heroicons/react/24/outline";
import {
  extractionTimelineStep,
  formatVideoTime,
  groupCastsByParty,
  type TimelineCastEntry,
  type TimelineExtractionCast,
  type TimelineExtractionParty,
} from "~/domain/timeline-extraction";
import { isWalkthroughStrikerSlot, type WalkthroughParty } from "~/domain/walkthrough-timeline";
import { cn } from "~/lib/utils";
import { PartySlotGroups, partySlotWidthClassName } from "../raid-records/PartySlotGroups";
import { WalkthroughPartyDetailCard, WalkthroughTimelineHeading } from "../walkthroughs/WalkthroughPartyDetail";
import {
  type TimelineStepRow,
  type WalkthroughStudentsByUid,
  WalkthroughTimelineSteps,
} from "../walkthroughs/walkthrough-parts";

const PARTY_SIZE = 6;

export function extractionCastAnchorId(index: number): string {
  return `extraction-cast-${index}`;
}

// Under one column the video stays on top of the page and the navigation bar under it, so a row brought into view (by the
// strip, a warning or the keyboard) stops between the two.
const rowScrollClassName =
  "scroll-mt-[calc(var(--mobile-header-height,0px)+100cqw*9/16+1rem)] scroll-mb-[calc(var(--mobile-nav-height)+0.5rem)] lg:scroll-mt-[calc(100cqw*9/16+1rem)] lg:scroll-mb-2 @min-[56rem]/extraction:scroll-mt-4";

const cardClassName = "flex min-w-0 flex-col gap-4 rounded-lg bg-v2-surface p-v2-block-p";

// A slot whose student is not there: still to be read, or read and not identified.
function UnreadSlot({ reading }: { reading: boolean }) {
  return (
    <li className={cn("shrink-0", partySlotWidthClassName)}>
      <span
        aria-hidden="true"
        className="flex aspect-[5/6] w-full items-center justify-center rounded-md bg-v2-inset text-v2-fg-tertiary"
      >
        {reading ? (
          <UserIcon className="v2-scan-shimmer size-5 sm:size-6" />
        ) : (
          <span className="text-lg font-bold text-v2-warning">?</span>
        )}
      </span>
      <span className="sr-only">{reading ? "읽는 중" : "읽지 못한 학생"}</span>
    </li>
  );
}

// The party card before anything of a party is read.
function PlaceholderPartyCard() {
  const slots = Array.from({ length: PARTY_SIZE }, (_, slot) => slot);
  const render = (slot: number) => <UnreadSlot key={slot} reading />;
  return (
    <div className={cardClassName}>
      <PartySlotGroups
        strikers={slots.filter((slot) => isWalkthroughStrikerSlot(slot, PARTY_SIZE)).map(render)}
        specials={slots.filter((slot) => !isWalkthroughStrikerSlot(slot, PARTY_SIZE)).map(render)}
      />
    </div>
  );
}

// The casts as timeline steps, with what each step's row adds: its moment in the video, and playing it once the video is
// read.
function timelineRows(
  casts: readonly TimelineCastEntry[],
  {
    reading,
    selectedIndex,
    onPlayCast,
  }: {
    reading: boolean;
    selectedIndex: number | null;
    onPlayCast: (index: number) => void;
  },
) {
  const steps = casts.map(({ cast, index }, order) =>
    extractionTimelineStep(cast, extractionCastAnchorId(index), order),
  );
  const byStepUid = new Map(casts.map((entry) => [extractionCastAnchorId(entry.index), entry]));
  const stepRow = (step: { uid: string }): TimelineStepRow | undefined => {
    const entry = byStepUid.get(step.uid);
    if (!entry) return undefined;
    const { cast, index } = entry;
    const selected = !reading && selectedIndex === index;
    return {
      anchorId: step.uid,
      className: cn(rowScrollClassName, reading && "v2-scan-pop"),
      marks: [{ studentUnread: cast.studentUid === null, targetMissing: !reading && cast.targetMissing }],
      selected,
      onSelect: reading ? undefined : () => onPlayCast(index),
      trailing: (
        <span
          className={cn(
            "inline-flex items-center gap-1 text-xs tabular-nums",
            selected ? "text-v2-fg" : "text-v2-fg-tertiary",
          )}
        >
          {reading ? null : <PlayIcon className="size-3 shrink-0" aria-hidden="true" />}
          {formatVideoTime(cast.videoSec)}
          {reading ? null : <span className="sr-only">부터 재생</span>}
        </span>
      ),
    };
  };
  return { steps, stepRow };
}

// The parties and their timelines as far as they are read. Until the parties are known, the casts are one list with the
// newest on top, and no party has a number.
export function TimelineExtractionParties({
  casts,
  parties,
  studentsByUid,
  reading,
  tierRead,
  selectedIndex,
  onPlayCast,
}: {
  casts: readonly TimelineExtractionCast[];
  parties: readonly TimelineExtractionParty[];
  studentsByUid: WalkthroughStudentsByUid;
  // The video is still waited for or read.
  reading: boolean;
  // The star tiers have been looked for, so a missing one could not be read.
  tierRead: boolean;
  selectedIndex: number | null;
  onPlayCast: (index: number) => void;
}) {
  const groups = groupCastsByParty(casts, parties);
  const rowOptions = { reading, selectedIndex, onPlayCast };

  if (!groups) {
    if (casts.length === 0) return reading ? <PlaceholderPartyCard /> : null;
    const { steps, stepRow } = timelineRows(
      casts.map((cast, index) => ({ cast, index })),
      rowOptions,
    );
    return (
      <div className={cardClassName}>
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex items-center gap-2">
            <WalkthroughTimelineHeading stepCount={steps.length} />
          </div>
          <WalkthroughTimelineSteps
            steps={steps}
            studentsByUid={studentsByUid}
            label="타임라인"
            stepRow={stepRow}
            newestFirst
          />
        </div>
      </div>
    );
  }

  return groups.map(({ party, partyIndex, casts: partyCasts }) => {
    const { steps, stepRow } = timelineRows(partyCasts, rowOptions);
    const walkthroughParty: WalkthroughParty = {
      uid: `extraction-party-${partyIndex + 1}`,
      order: partyIndex,
      startingSkillStudentUids: party.startingSkillStudentUids,
      units: party.units.map((unit, slot) => ({
        slot,
        studentUid: unit.studentUid,
        snapshot: unit.tier === null ? undefined : { tier: unit.tier },
      })),
      steps,
    };
    return (
      <WalkthroughPartyDetailCard
        key={walkthroughParty.uid}
        party={walkthroughParty}
        partyIndex={partyIndex}
        partySize={PARTY_SIZE}
        studentsByUid={studentsByUid}
        defaultTimelineExpanded
        collapsible={false}
        thumbProps={{
          emptySlot: (slot) => <UnreadSlot key={slot} reading={reading} />,
          unitBand: (unit) =>
            tierRead && unit.snapshot?.tier === undefined
              ? {
                  label: (
                    <span className="inline-flex items-center gap-0.5 text-v2-warning">
                      <StarIcon className="size-3 shrink-0" aria-hidden="true" />?
                    </span>
                  ),
                  ariaLabel: "성급을 읽지 못했어요",
                }
              : undefined,
          itemClassName: reading ? "v2-scan-pop" : undefined,
        }}
        stepProps={{ stepRow }}
        emptyTimeline={
          reading ? null : (
            <p className="inline-flex items-center gap-1 text-sm font-medium text-v2-warning">
              <ExclamationTriangleIcon className="size-4 shrink-0" aria-hidden="true" />
              EX 사용을 찾지 못했어요
            </p>
          )
        }
      />
    );
  });
}
