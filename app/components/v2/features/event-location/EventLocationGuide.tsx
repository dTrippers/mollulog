import type { ReactNode } from "react";
import { ArrowRightIcon } from "@heroicons/react/16/solid";
import { HeartIcon, UserIcon } from "@heroicons/react/20/solid";
import { eventLocationLocale } from "~/locales/ko";
import { type EventLocationGuideFacts, eventLocationQuantityLabel } from "./event-location-labels";
import { EventLocationResourceThumb } from "./EventLocationResource";
import { EventLocationSection } from "./EventLocationSection";

// A visiting student. The data names no students, so the diagram draws a plain person rather than a made-up one.
function Student() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-9 w-8 shrink-0 items-center justify-center rounded-md bg-v2-inset text-v2-fg-tertiary"
    >
      <UserIcon className="size-5" />
    </span>
  );
}

function Arrow() {
  return <ArrowRightIcon aria-hidden="true" className="size-4 shrink-0 text-v2-fg-tertiary" />;
}

// The arrows that chase each other: the visiting student changes.
function Cycle({ runs }: { runs: number }) {
  return (
    <span
      role="img"
      aria-label={eventLocationLocale.guide.visitorCycle(runs)}
      className="relative inline-grid size-14 shrink-0 place-items-center text-v2-accent"
    >
      <svg
        viewBox="0 0 56 56"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="absolute inset-0 size-full"
      >
        <path d="M8 24a20.5 20.5 0 0 1 37-9M48 32a20.5 20.5 0 0 1-37 9" />
        <path d="M46 6v9.5h-9.5M10 50v-9.5h9.5" />
      </svg>
      <b className="text-[0.8125rem] font-semibold text-v2-fg tabular-nums">{eventLocationLocale.guide.runs(runs)}</b>
    </span>
  );
}

function Step({ diagram, note }: { diagram: ReactNode; note: string }) {
  return (
    <div className="min-w-0">
      <div className="mb-2.5 flex min-h-14 flex-wrap items-center gap-x-1.5 gap-y-2 @[47.5rem]/guide:min-h-[5.75rem]">
        {diagram}
      </div>
      <p className="text-sm leading-[1.6] text-v2-fg-secondary">{note}</p>
    </div>
  );
}

// S1: how the minigame works, in three diagrams with one sentence each.
export function EventLocationGuide({ facts }: { facts: EventLocationGuideFacts }) {
  const { guide } = eventLocationLocale;
  return (
    <EventLocationSection title={guide.title}>
      <div className="@container/guide">
        <div className="grid grid-cols-1 gap-5 @[47.5rem]/guide:grid-cols-[minmax(0,8fr)_minmax(0,11fr)_minmax(0,9fr)] @[47.5rem]/guide:gap-7">
          <Step
            diagram={
              <>
                <EventLocationResourceThumb
                  resource={facts.runCost}
                  quantity={facts.runCost.quantity}
                  label={eventLocationQuantityLabel(facts.runCost.quantity)}
                />
                <Arrow />
                <b className="font-semibold whitespace-nowrap text-v2-fg">{guide.selectPlace}</b>
                <Arrow />
                <b className="font-semibold whitespace-nowrap text-v2-fg">{guide.runDone}</b>
              </>
            }
            note={guide.repeatNote}
          />
          <Step
            diagram={
              <>
                {facts.sureRewards.map((resource) => (
                  <EventLocationResourceThumb
                    key={`${resource.resourceType}:${resource.resourceUid}`}
                    resource={resource}
                  />
                ))}
                <Student />
                {facts.relationshipExp == null ? null : (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <HeartIcon aria-label={guide.relationship} role="img" className="size-5 text-v2-relationship" />
                    <b className="font-semibold text-v2-fg">{guide.exp(facts.relationshipExp)}</b>
                  </span>
                )}
              </>
            }
            note={guide.rewardNote(facts.elephChance)}
          />
          <Step
            diagram={
              <>
                <Student />
                <Student />
                <Cycle runs={facts.runsPerVisitorChange} />
                <Student />
                <Student />
              </>
            }
            note={guide.visitorNote(facts.runsPerVisitorChange)}
          />
        </div>
      </div>
    </EventLocationSection>
  );
}
