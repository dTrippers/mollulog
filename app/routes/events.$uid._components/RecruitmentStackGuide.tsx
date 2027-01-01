import { ArrowRightIcon, ChevronDownIcon } from "@heroicons/react/16/solid";
import { type ReactNode, useId, useState } from "react";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { RangeSlider } from "~/components/v2/primitives/RangeSlider";
import { Switch } from "~/components/v2/primitives/Switch";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { RECRUITMENT_STACK_GUIDE_ANCHOR } from "~/domain/recruitment-notice";
import { cn } from "~/lib/utils";
import { messages } from "~/messages/event-detail/recruitment-stack-guide";

// The copy follows the official notices for this event only. See RECRUITMENT_STACK_GUIDE_EVENT_UID.

const FREE_PULLS = 200;
const FREE_PULL_STEP = 10; // Free pulls can only be spent as 10-pulls.
const STAR3_PULL = 100;
const PICKUP_PULL = 200;
const DEFAULT_USED = 150;

// The example starts from 0 stacks. Without the stack-100 pickup it assumes no pickup until the guaranteed stack 200.
function stackAfter(used: number, pickedAtStar3: boolean): number {
  if (pickedAtStar3 && used >= STAR3_PULL) return used - STAR3_PULL;
  return used >= PICKUP_PULL ? 0 : used;
}

export function RecruitmentStackGuide() {
  const text = messages[useSiteLanguage()];
  const faq = [
    { question: text.carryQuestion, answer: text.carryAnswer },
    { question: text.endQuestion, answer: text.endAnswer },
    { question: text.scheduleQuestion, answer: text.scheduleAnswer },
  ];
  const [open, setOpen] = useState(true);
  const [used, setUsed] = useState(DEFAULT_USED);
  const [pickedAtStar3, setPickedAtStar3] = useState(false);
  const bodyId = useId();
  const switchId = useId();
  const freeLeft = FREE_PULLS - used;
  const stack = stackAfter(used, pickedAtStar3);
  const reachedStar3 = used >= STAR3_PULL;
  const resetAtStar3 = pickedAtStar3 && reachedStar3;
  // After a stack-100 pickup the stack restarts, so it cannot reach 200 within the free pulls.
  const reachedPickup = used >= PICKUP_PULL && !pickedAtStar3;

  return (
    <section
      id={RECRUITMENT_STACK_GUIDE_ANCHOR}
      data-region="recruit-stack-guide"
      aria-labelledby="stack-guide-toggle"
      className="mt-2 flex w-full scroll-mt-20 flex-col rounded-lg bg-v2-inset break-keep"
    >
      <h3>
        <button
          id="stack-guide-toggle"
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((current) => !current)}
          className={cn(
            "flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-3 text-left text-sm font-semibold text-v2-fg hover:bg-v2-hover",
            v2FocusRing,
          )}
        >
          {text.title}
          <ChevronDownIcon
            className={cn(
              "size-4 shrink-0 text-v2-fg-tertiary motion-safe:transition-transform duration-v2-base ease-v2-standard",
              open && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>
      </h3>

      {open ? (
        <div id={bodyId} className="grid gap-6 px-3 pt-1 pb-4 md:grid-cols-2 md:gap-8">
          <div className="flex min-w-0 flex-col">
            <p className="text-[0.9375rem] leading-snug font-bold tracking-[-0.2px] text-v2-fg">
              {text.headline}
              <br />
              <span className="text-v2-accent">{text.headlineAccent}</span>
            </p>

            <RangeSlider
              label={text.sliderLabel}
              value={used}
              min={0}
              max={FREE_PULLS}
              step={FREE_PULL_STEP}
              valueSuffix={text.pullUnit}
              layout="stacked"
              className="[--v2-range-track:var(--v2-switch-off)]"
              onChange={setUsed}
            />
            <div className="mt-2">
              <Switch
                id={switchId}
                layout="inline"
                checked={pickedAtStar3}
                onCheckedChange={setPickedAtStar3}
                label={text.pickedAtStar3}
              />
            </div>

            <p className="sr-only" aria-live="polite">
              {text.summary({ freeLeft, stack })}
            </p>
            <div aria-hidden="true" className="mt-3 grid grid-cols-2">
              <PeriodHeader title={text.uniquePickup} detail={text.uniquePickupUntil} />
              <PeriodHeader title={text.fes} detail={text.fesFrom} className="pl-4" />

              <RowCaption>{text.freeLeft}</RowCaption>
              <Band tone="danger">
                <Amount value={freeLeft} unit={text.pullUnit} tone="neutral" />
                <Amount value={0} unit={text.pullUnit} note={text.disappears} tone="danger" />
              </Band>

              <RowCaption>{text.uniqueStack}</RowCaption>
              <Band tone="accent">
                <Amount value={stack} tone="accent" />
                <Amount value={stack} note={text.carriesOver} tone="accent" />
              </Band>
              <p className="col-span-2 min-h-4.5 px-2 pt-1 text-[0.6875rem] text-v2-fg-tertiary tabular-nums">
                {reachedPickup ? text.resetAtPickup : resetAtStar3 ? text.resetAtStar3 : text.resetNote}
              </p>
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            <div>
              <h4 className="text-xs font-semibold text-v2-fg-secondary">{text.rulesTitle}</h4>
              <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 text-xs text-v2-fg-secondary">
                <Rule label="+1">{text.rulePerPull}</Rule>
                <Rule label="0">{text.rulePickup}</Rule>
                <Rule label="100" reached={reachedStar3}>
                  {text.ruleStar3}
                </Rule>
                <Rule label="200" reached={reachedPickup}>
                  {text.ruleGuaranteed}
                </Rule>
              </dl>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-v2-fg-secondary">{text.faqTitle}</h4>
              <div className="mt-1 -mx-2 flex flex-col">
                {faq.map(({ question, answer }) => (
                  <details key={question} className="group">
                    <summary
                      className={cn(
                        "flex cursor-pointer list-none items-center justify-between gap-3 rounded-md px-2 py-2 text-[0.8125rem] font-medium text-v2-fg hover:bg-v2-hover [&::-webkit-details-marker]:hidden",
                        v2FocusRing,
                      )}
                    >
                      {question}
                      <ChevronDownIcon
                        className="size-4 shrink-0 text-v2-fg-tertiary motion-safe:transition-transform duration-v2-base ease-v2-standard group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <p className="px-2 pt-0.5 pb-2.5 text-[0.8125rem] leading-relaxed text-v2-fg-secondary">{answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function PeriodHeader({ title, detail, className }: { title: string; detail: string; className?: string }) {
  return (
    <span className={cn("flex flex-col px-2 pb-2 text-[0.78125rem] leading-tight font-semibold text-v2-fg", className)}>
      {title}
      <span className="mt-0.5 text-[0.6875rem] font-normal text-v2-fg-tertiary tabular-nums">{detail}</span>
    </span>
  );
}

function RowCaption({ children }: { children: string }) {
  return <span className="col-span-2 px-2 pt-2.5 pb-1 text-xs font-semibold text-v2-fg-secondary">{children}</span>;
}

// One band across both periods, so the row reads as the same value before and after 11/17.
function Band({ tone, children }: { tone: "accent" | "danger"; children: [ReactNode, ReactNode] }) {
  return (
    <div
      className={cn(
        "relative col-span-2 grid grid-cols-2 rounded-lg",
        tone === "accent" ? "bg-v2-accent-subtle" : "bg-v2-surface",
      )}
    >
      <div className="flex min-h-12 items-center p-2">{children[0]}</div>
      <div
        className={cn(
          "flex min-h-12 items-center rounded-r-lg py-2 pr-2 pl-4",
          // Only the after-11/17 side is red: the count is lost there, not before.
          tone === "danger" && "bg-v2-danger/10",
        )}
      >
        {children[1]}
      </div>
      <span
        className={cn(
          "absolute top-1/2 left-1/2 flex size-4.5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-v2-surface",
          tone === "accent" ? "text-v2-accent" : "text-v2-fg-tertiary",
        )}
      >
        <ArrowRightIcon className="size-2.5" />
      </span>
    </div>
  );
}

function Amount({
  value,
  unit,
  note,
  tone,
}: {
  value: number;
  unit?: string;
  note?: string;
  tone: "accent" | "danger" | "neutral";
}) {
  return (
    <span
      className={cn(
        "flex items-baseline gap-1.5 text-xl leading-none font-bold tabular-nums",
        tone === "accent" ? "text-v2-accent" : tone === "danger" ? "text-v2-danger/80" : "text-v2-fg",
      )}
    >
      <span>
        {value}
        {unit ? <span className="ml-0.5 text-xs font-semibold">{unit}</span> : null}
      </span>
      {note ? <span className="text-xs font-semibold">{note}</span> : null}
    </span>
  );
}

// Milestone rules stay dimmed until the slider reaches them.
function Rule({ label, reached = true, children }: { label: string; reached?: boolean; children: string }) {
  return (
    <>
      <dt
        className={cn(
          "rounded bg-v2-surface px-1.5 py-px text-center text-[0.71875rem] font-bold text-v2-fg tabular-nums transition-opacity",
          !reached && "opacity-40",
        )}
      >
        {label}
      </dt>
      <dd className={cn("transition-opacity", !reached && "opacity-40")}>{children}</dd>
    </>
  );
}
