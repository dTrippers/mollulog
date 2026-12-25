import { ArrowRightIcon, ChevronDownIcon } from "@heroicons/react/16/solid";
import { type ReactNode, useId, useState } from "react";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { RangeSlider } from "~/components/v2/primitives/RangeSlider";
import { Switch } from "~/components/v2/primitives/Switch";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { RECRUITMENT_STACK_GUIDE_ANCHOR } from "~/domain/recruitment-notice";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";

// The copy follows the official notices for this event only. See RECRUITMENT_STACK_GUIDE_EVENT_UID.

const FREE_PULLS = 200;
const FREE_PULL_STEP = 10; // Free pulls can only be spent as 10-pulls.
const STAR3_PULL = 100;
const PICKUP_PULL = 200;
const DEFAULT_USED = 150;

const messages = defineMessages({
  ko: {
    title: "무료 모집 횟수와 특별 스택 안내",
    headline: "남은 무료 모집 횟수는 사라져도",
    headlineAccent: "특별 스택은 페스 모집으로 이어져요",
    sliderLabel: "사용한 무료 모집 횟수",
    pullUnit: "회",
    pickedAtStar3: "특별 스택 100에서 픽업 학생이 나온 경우",
    summary: (freeLeft: number, stack: number) =>
      `11/17 10:59까지 남은 무료 모집 횟수 ${freeLeft}회, 특별 스택 ${stack}이에요. 11/17 11:00부터 남은 무료 모집 횟수는 사라지고, 특별 스택 ${stack}은 페스 모집으로 이어져요.`,
    uniquePickup: "특별 픽업 모집",
    uniquePickupUntil: "11/17 10:59까지",
    fes: "페스 모집",
    fesFrom: "11/17 11:00부터",
    freeLeft: "남은 무료 모집 횟수",
    disappears: "사라져요",
    uniqueStack: "특별 스택",
    carriesOver: "이어져요",
    resetAtPickup: "특별 스택 200에서 픽업 학생을 뽑아 0이 됐어요.",
    resetAtStar3: "특별 스택 100에서 픽업 학생을 뽑아 0부터 다시 쌓였어요.",
    resetNote: "도중에 픽업 학생을 뽑으면 0부터 다시 쌓여요.",
    rulesTitle: "특별 스택 규칙",
    rulePerPull: "픽업 학생이 나오지 않은 모집 1회마다 1씩 쌓여요.",
    rulePickup: "픽업 학생을 뽑으면 0부터 다시 쌓여요.",
    ruleStar3: "100이 되면 ★3 확정, 그중 픽업 확률 50%예요.",
    ruleGuaranteed: "200이 되면 픽업 학생을 확정으로 뽑아요.",
    faqTitle: "자주 묻는 질문",
    carryQuestion: "무료 모집에서 쌓인 특별 스택도 페스 모집으로 이어지나요?",
    carryAnswer:
      "네. 무료 모집이든 청휘석 모집이든 특별 스택은 똑같이 쌓이고, 11/17 페스 모집으로 이어져요. 11/17 11:00에 사라지는 건 남은 무료 모집 횟수뿐이에요.",
    endQuestion: "특별 스택이 190인데 무료 모집 기간이 끝나면 어떻게 되나요?",
    endAnswer:
      "특별 스택 190은 페스 모집으로 그대로 이어져요. 페스 모집에서 10회 더 모집해 특별 스택이 200이 되면 픽업 학생을 확정으로 뽑아요.",
    scheduleQuestion: "무료 모집 횟수는 언제 얼마나 받나요?",
    scheduleAnswer:
      "11/10에 110회, 11/11~11/13에는 매일 10회, 11/14~11/16에는 매일 20회를 받아 모두 200회예요. 늦게 접속해도 지나간 날 분까지 모두 받아요.",
  },
  en: {
    title: "Free Pulls and Unique Recruitment Charges",
    headline: "Unused free pulls disappear, but",
    headlineAccent: "Unique Recruitment Charges carry over to Fest",
    sliderLabel: "Free pulls used",
    pullUnit: "",
    pickedAtStar3: "If the Pick-Up student appears at 100 Charges",
    summary: (freeLeft: number, stack: number) =>
      `Until 11/17 10:59, free pulls left: ${freeLeft}, Unique Recruitment Charges: ${stack}. From 11/17 11:00, unused free pulls disappear, and Unique Recruitment Charges (${stack}) carry over to Fest Recruitment.`,
    uniquePickup: "Unique Pick-Up Recruitment",
    uniquePickupUntil: "Until 11/17 10:59",
    fes: "Fest Recruitment",
    fesFrom: "From 11/17 11:00",
    freeLeft: "Free Pulls Left",
    disappears: "Gone",
    uniqueStack: "Unique Recruitment Charges",
    carriesOver: "Carried over",
    resetAtPickup: "You got the Pick-Up student at 200 Charges, so the count returned to 0.",
    resetAtStar3: "You got the Pick-Up student at 100 Charges, so the count started again from 0.",
    resetNote: "If you get the Pick-Up student along the way, the count starts again from 0.",
    rulesTitle: "Unique Recruitment Charge Rules",
    rulePerPull: "You gain 1 Charge for each pull without the Pick-Up student.",
    rulePickup: "When you get the Pick-Up student, the count starts again from 0.",
    ruleStar3: "At 100, a ★3 student is guaranteed, with a 50% chance of the Pick-Up student.",
    ruleGuaranteed: "At 200, the Pick-Up student is guaranteed.",
    faqTitle: "FAQ",
    carryQuestion: "Do the Charges from free pulls also carry over to Fest Recruitment?",
    carryAnswer:
      "Yes. Free pulls and Pyroxene pulls add Unique Recruitment Charges the same way, and they carry over to the Fest Recruitment on 11/17. Only the unused free pulls disappear at 11/17 11:00.",
    endQuestion: "What if the free pull period ends while I have 190 Unique Recruitment Charges?",
    endAnswer:
      "All 190 carry over to Fest Recruitment. Make 10 more pulls there to reach 200, and the Pick-Up student is guaranteed.",
    scheduleQuestion: "When do I get the free pulls, and how many?",
    scheduleAnswer:
      "110 on 11/10, 10 a day from 11/11 to 11/13, and 20 a day from 11/14 to 11/16, for 200 in total. If you sign in late, you still receive the pulls from the days you missed.",
  },
});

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
              {text.summary(freeLeft, stack)}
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
