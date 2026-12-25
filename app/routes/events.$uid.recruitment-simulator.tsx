import { SparklesIcon } from "@heroicons/react/24/outline";
import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type LoaderFunctionArgs, type MetaFunction, redirect, useLoaderData } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import {
  type PlannerStacksState,
  StacksBlock,
  TargetsBlock,
} from "~/components/v2/features/recruitment-simulator/InputSections";
import { OddsSection, PositionSection } from "~/components/v2/features/recruitment-simulator/OddsSections";
import { ResultsSection } from "~/components/v2/features/recruitment-simulator/ResultsSection";
import {
  type PickupChoice,
  RecruitControls,
  type RecruitControlsProps,
  SimulatorActionBar,
} from "~/components/v2/features/recruitment-simulator/SimulatorActionBar";
import { formatCount } from "~/components/v2/features/recruitment-simulator/simulator-format";
import {
  useFillViewportHeight,
  useMediaQuery,
  useStickyTop,
} from "~/components/v2/features/recruitment-simulator/simulator-hooks";
import { simulatorMessages } from "~/components/v2/features/recruitment-simulator/simulator-messages";
import { useRecruitmentSimulator } from "~/components/v2/features/recruitment-simulator/use-recruitment-simulator";
import { PageMain } from "~/components/v2/layout";
import { Button } from "~/components/v2/primitives/Button";
import { Dialog } from "~/components/v2/primitives/Dialog";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { EMPTY_RECRUITMENT_STACKS, normalizeRecruitmentStacks } from "~/domain/pyroxene-recruitment-goal";
import {
  CALL_CHARGE_ANCHOR_TIMELINE_UID,
  getRecruitmentChargeScope,
  getRecruitmentRuleSet,
  type RecruitmentChargeScope,
  type RecruitmentRuleSet,
} from "~/domain/recruitment-cost";
import { hasUnresolvedFeaturedRecruitment } from "~/domain/recruitment-identity";
import { getTaggedFreeRecruitmentPulls } from "~/domain/recruitment-notice";
import { calculateRecruitmentSpending, getPickupStackScope } from "~/domain/recruitment-simulation";
import { canRunUntilTargets } from "~/domain/recruitment-simulation-session";
import { buildRecruitmentPoolSnapshotFromBaql, type RecruitmentPoolSnapshot } from "~/domain/recruitment-simulator";
import { defineMessages } from "~/lib/messages";
import { getLogger } from "~/lib/observability.server";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { getKoreanRecruitmentPoolStudents } from "~/models/forecast-release-dates.server";
import { getLatestPyroxeneOwnedResource } from "~/models/pyroxene-planner";
import { getAllHistoricalRecruitmentGroupsOrThrow } from "~/models/recruitment";
import { pageSimulationGroup, pageSimulationPeriod, readPageRecruitments } from "~/models/recruitment-pages.server";
import { getTimelineContent } from "~/models/timeline-dates.server";
import { readEnglishSimulator } from "~/views/event-detail-english";

const metaMessages = defineMessages({
  ko: {
    title: "모집 시뮬레이션",
    eventTitle: (name: string) => `${name} - 모집 시뮬레이션`,
    description: "블루 아카이브 모집 결과를 저장 없이 시뮬레이션해보세요.",
  },
  en: {
    title: "Recruitment Simulator",
    eventTitle: (name: string) => `${name} - Recruitment Simulator`,
    description: "Simulate Blue Archive recruitment results without saving anything.",
  },
});

// The planner's stacks are what the signed-in user last entered there. A signed-out user has none, and a read that
// failed is its own state, so the screen never shows it as stacks of 0.
async function readPlannerStacks(env: Env, request: Request, ctx: ExecutionContext): Promise<PlannerStacksState> {
  try {
    const sensei = await getActiveSensei(env, request, ctx);
    if (!sensei) return { kind: "none" };
    const resource = await getLatestPyroxeneOwnedResource(env, sensei.id, { ctx });
    if (resource?.recruitmentStacks === undefined) return { kind: "none" };
    const stacks = normalizeRecruitmentStacks(resource.recruitmentStacks);
    if (!stacks) throw new Error("the planner's recruitment stacks are not a valid pair of stacks");
    return { kind: "stacks", stacks };
  } catch (error) {
    getLogger(env, ctx, { route: "events.$uid.recruitment-simulator" }).error(
      "Failed to read the planner stacks",
      error,
      {
        operation: "read-planner-stacks",
      },
    );
    return { kind: "failed" };
  }
}

export const loader = async ({ params, context, request }: LoaderFunctionArgs) => {
  const timelineUid = params.uid;
  if (!timelineUid) throw new Response("Not Found", { status: 404 });

  const { env, ctx } = context.cloudflare;
  const content = await getTimelineContent(env, timelineUid, { ctx });
  if (content?.contentType === "live")
    return redirect(`/lives/${timelineUid}${new URL(request.url).search}`, { status: 301 });
  if (!content) throw new Response("Not Found", { status: 404 });
  const plannerStacksRead = readPlannerStacks(env, request, ctx);

  const [confirmedGroup, students, callChargeAnchor] = await Promise.all([
    // A failed read rejects, so it is an error and not a page that does not exist.
    content.recruitmentGroupUid
      ? getAllHistoricalRecruitmentGroupsOrThrow(env).then(
          (groups) => groups.find(({ uid }) => uid === content.recruitmentGroupUid) ?? null,
        )
      : null,
    getKoreanRecruitmentPoolStudents(env),
    getTimelineContent(env, CALL_CHARGE_ANCHOR_TIMELINE_UID, { ctx }),
  ]);
  if (content.recruitmentGroupUid && !confirmedGroup) throw new Response("Not Found", { status: 404 });
  const pages = await readPageRecruitments(
    env,
    [content],
    new Map(confirmedGroup ? [[confirmedGroup.uid, confirmedGroup]] : []),
    {
      ctx,
    },
  );
  // The page's first recruitment period: its BAQL group, else its first forecast period, when it has a type.
  const period = pageSimulationPeriod(pages.get(timelineUid));
  if (!period) throw new Response("Not Found", { status: 404 });
  const recruitmentGroup = pageSimulationGroup(period);
  // A featured student named only by name would be left out of the pickups, so the period is not simulated.
  if (hasUnresolvedFeaturedRecruitment(recruitmentGroup.recruitments)) throw new Response("Not Found", { status: 404 });
  if (!callChargeAnchor) {
    throw new Error(`call-charge anchor timeline is missing: ${CALL_CHARGE_ANCHOR_TIMELINE_UID}`);
  }

  const snapshot = buildRecruitmentPoolSnapshotFromBaql({ recruitmentGroup, students });
  const ruleSet = getRecruitmentRuleSet(snapshot.startAt, callChargeAnchor.startAt);
  if (ruleSet === "call_charge_v1") {
    const unscoped = snapshot.pickupStudents.find((student) => !getRecruitmentChargeScope(student.recruitmentType));
    if (unscoped) {
      throw new Error(`pickup ${unscoped.uid} has no call-charge scope for type ${unscoped.recruitmentType}`);
    }
  }

  const english =
    parseSiteAddress(new URL(request.url).pathname).language === "en"
      ? await readEnglishSimulator(env, content, snapshot, ctx)
      : null;

  return {
    eventName: english ? english.eventName : content.name,
    snapshot: english?.snapshot ?? snapshot,
    ruleSet,
    // The free recruits the event grants, which the cost of a run does not count.
    freePulls: getTaggedFreeRecruitmentPulls(content.tags),
    plannerStacks: await plannerStacksRead,
  };
};

export const meta: MetaFunction<typeof loader> = ({ loaderData, location, matches }) => {
  const language = metaSiteLanguage(matches);
  const text = metaMessages[language];
  const name = loaderData?.eventName;
  const title = name ? text.eventTitle(name) : text.title;
  const { description } = text;
  return [
    { title: `${title} | ${SITE_NAMES[language]}` },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname, language }),
    ...localizedPageLinks(location.pathname, language),
  ];
};

// From this width the screen has two columns: the odds and the position on the left, the targets and the results on the
// right. The sections keep their reading order in the page: one column goes targets, odds, results, position; two columns
// go left column, then right column.
const TWO_COLUMNS_QUERY = "(min-width: 1200px)";

// Where the buttons that begin a run are in the results card: a wide screen on which that card is in view from the start. Under
// 1360px the stacks go below the targets and push the card down, so it takes a taller window. A lower window keeps the floating
// bar from the start.
const SHOWN_IN_CARD = "min-[1360px]:[@media(min-height:640px)]:block min-[1200px]:[@media(min-height:800px)]:block";
const HIDDEN_BY_CARD = "min-[1360px]:[@media(min-height:640px)]:hidden min-[1200px]:[@media(min-height:800px)]:hidden";

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Moves the bar from where the card's buttons were (`from`) to its own place, its buttons starting right on theirs. */
function moveBarFromStart(bar: HTMLElement, buttons: DOMRect, from: DOMRect) {
  bar.style.setProperty("--v2-move-x", `${from.left + from.width / 2 - (buttons.left + buttons.width / 2)}px`);
  bar.style.setProperty("--v2-move-y", `${from.top - buttons.top}px`);
  bar.classList.add("v2-move-in");
  bar.addEventListener("animationend", () => bar.classList.remove("v2-move-in"), { once: true });
}

// `wide` is for the section that sticks (the bar): from two columns it must be a direct child of its column, because a sticky
// box moves only inside its parent.
function Section({ order, wide, children }: { order: string; wide?: boolean; children: ReactNode }) {
  // The classes are whole string literals so that Tailwind finds them.
  const widened = wide ? "min-[1200px]:contents" : "";
  return <div className={[order, "min-[1200px]:order-0", widened].join(" ")}>{children}</div>;
}

export default function EventRecruitmentSimulator() {
  const t = simulatorMessages[useSiteLanguage()];
  const { snapshot, ruleSet, freePulls, plannerStacks } = useLoaderData<typeof loader>();
  if (snapshot.pickupStudents.length === 0) {
    return (
      <PageMain>
        <div className="w-full max-w-3xl">
          <div className="rounded-lg bg-v2-surface p-v2-block-p text-center">
            <SparklesIcon className="mx-auto size-8 text-v2-fg-tertiary" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-v2-fg">{t.noPickupStudents}</h2>
          </div>
        </div>
      </PageMain>
    );
  }
  // The screen's state (targets, results, stacks) belongs to one recruitment, so another event's page starts afresh.
  return (
    <RecruitmentSimulatorScreen
      key={snapshot.recruitmentGroupUid}
      {...{ snapshot, ruleSet, freePulls, plannerStacks }}
    />
  );
}

function RecruitmentSimulatorScreen({
  snapshot,
  ruleSet,
  freePulls,
  plannerStacks,
}: {
  snapshot: RecruitmentPoolSnapshot;
  ruleSet: RecruitmentRuleSet;
  freePulls: number;
  plannerStacks: PlannerStacksState;
}) {
  const t = simulatorMessages[useSiteLanguage()];
  const callCharge = ruleSet === "call_charge_v1";
  const simulator = useRecruitmentSimulator({
    snapshot,
    ruleSet,
    initialStacks: plannerStacks.kind === "stacks" ? plannerStacks.stacks : EMPTY_RECRUITMENT_STACKS,
  });
  const { session } = simulator;
  const { run, targets, startStacks, status, activeUid } = session;
  const [cursor, setCursor] = useState<number | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const twoColumns = useMediaQuery(TWO_COLUMNS_QUERY, true);
  const leftColumnRef = useRef<HTMLDivElement>(null);
  const stickyTop = useStickyTop(leftColumnRef, twoColumns);
  const rowsRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const columnRef = useRef<HTMLDivElement>(null);
  const columnMinHeight = useFillViewportHeight(columnRef, barRef);

  const scopes = useMemo<RecruitmentChargeScope[]>(
    () =>
      callCharge
        ? (["regular", "limited"] as const).filter((scope) =>
            snapshot.pickupStudents.some((student) => getPickupStackScope(snapshot, student.uid) === scope),
          )
        : [],
    [callCharge, snapshot],
  );
  const pickupChoices = useMemo<PickupChoice[]>(
    () =>
      snapshot.pickupStudents.map((student) => {
        const scope = callCharge ? getPickupStackScope(snapshot, student.uid) : null;
        const order = targets.indexOf(student.uid);
        return {
          uid: student.uid,
          name: student.name,
          nameLanguage: student.nameLanguage,
          stack: scope ? { label: t.stacks[scope], value: run.stacks[scope] } : null,
          targetOrder: order >= 0 ? order + 1 : null,
        };
      }),
    [callCharge, run.stacks, snapshot, t, targets],
  );

  // After every pull the newest results come back into view above the floating bar, unless a help is open to be read.
  const { pullSignal } = simulator;
  // The effect runs for a new pull only, not when the help opens or closes, so it reads the help from a ref.
  const helpOpenRef = useRef(helpOpen);
  helpOpenRef.current = helpOpen;
  useLayoutEffect(() => {
    if (pullSignal === 0 || helpOpenRef.current) return;
    const newest = rowsRef.current?.lastElementChild;
    if (!(newest instanceof HTMLElement)) return;
    const bar = barRef.current;
    // From its size and its resting place, not from where it is now: it may still be on its way down from the card.
    const barCover = bar ? bar.offsetHeight + (Number.parseFloat(getComputedStyle(bar).bottom) || 0) : 0;
    newest.style.scrollMarginBottom = `${barCover + 12}px`;
    newest.scrollIntoView({ block: "end", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [pullSignal]);

  // On a wide screen the buttons sit in the empty results card until the first pull, and then in the floating bar. The bar
  // sets out from where the card's buttons were and moves down to its place, so the eye follows it there. The button that
  // was pressed is gone by then, so its focus goes to the same button of the bar.
  const pulled = run.total > 0;
  const startRef = useRef<HTMLDivElement>(null);
  const leftStartRef = useRef<{ place: DOMRect; focusedButton: number } | null>(null);
  const fromStart = (action: () => void) => () => {
    const start = startRef.current;
    if (start) {
      const buttons = Array.from(start.querySelectorAll("button"));
      leftStartRef.current = {
        place: start.getBoundingClientRect(),
        focusedButton: buttons.findIndex((button) => button === document.activeElement),
      };
    }
    action();
  };
  useLayoutEffect(() => {
    const left = leftStartRef.current;
    leftStartRef.current = null;
    const bar = barRef.current;
    const buttons = bar?.querySelector<HTMLElement>("[data-recruit-buttons]");
    if (!pulled || !left || !bar || !buttons) return;
    buttons.querySelectorAll("button")[left.focusedButton]?.focus({ preventScroll: true });
    moveBarFromStart(bar, buttons.getBoundingClientRect(), left.place);
  }, [pulled]);

  const spending = calculateRecruitmentSpending({ ruleSet, pulls: run.total, freePulls });
  const completed = simulator.completionPulls !== null;

  const targetsAndStacks = (
    <section className="rounded-lg bg-v2-surface p-v2-block-p">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 min-[1360px]:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] min-[1360px]:gap-x-6">
        <TargetsBlock
          snapshot={snapshot}
          targets={targets}
          run={run}
          mixedScopes={scopes.length > 1}
          onToggle={simulator.toggleTarget}
        />
        <StacksBlock
          legacy={!callCharge}
          scopes={scopes}
          startStacks={startStacks}
          stacks={run.stacks}
          pulled={run.total > 0}
          planner={plannerStacks}
          helpOpen={helpOpen}
          onHelpOpenChange={setHelpOpen}
          onStartChange={simulator.setStartStack}
        />
      </div>
    </section>
  );
  const odds = (
    <OddsSection
      odds={simulator.odds}
      stale={simulator.oddsStale}
      ruleSet={ruleSet}
      freePulls={freePulls}
      cursor={cursor}
      pullsMade={run.total}
      onCursorChange={setCursor}
    />
  );
  const controls: RecruitControlsProps = {
    status,
    canRunUntilTargets: canRunUntilTargets(session),
    pickups: pickupChoices,
    activeUid,
    onPullTen: simulator.pullTen,
    onPullHundred: simulator.pullHundred,
    onRunUntilTargets: simulator.runUntilTargets,
    onStop: simulator.stop,
    onChoosePickup: simulator.choosePickup,
  };
  const results = (
    <ResultsSection
      snapshot={snapshot}
      run={run}
      targetHits={simulator.targetHits}
      hiddenRowIds={simulator.hiddenRowIds}
      skipEffects={simulator.skipEffects}
      onSkipEffectsChange={simulator.setSkipEffects}
      expanded={simulator.historyExpanded}
      onExpand={simulator.expandHistory}
      onChooseExchange={simulator.chooseExchange}
      rowsRef={rowsRef}
      start={
        <div ref={startRef} className={cn("mx-auto mt-4 hidden max-w-[35rem]", SHOWN_IN_CARD)}>
          <RecruitControls
            {...controls}
            onPullTen={fromStart(simulator.pullTen)}
            onPullHundred={fromStart(simulator.pullHundred)}
            onRunUntilTargets={fromStart(simulator.runUntilTargets)}
          />
        </div>
      }
    />
  );
  const position = (
    <PositionSection
      odds={simulator.odds}
      stale={simulator.oddsStale}
      pullsMade={run.total}
      completionPulls={simulator.completionPulls}
    />
  );
  const bar = (
    <SimulatorActionBar
      ref={barRef}
      total={run.total}
      tier3={run.tier3}
      spending={spending}
      completed={completed}
      onReset={simulator.requestReset}
      // Hidden by width in CSS, not by script, so the page looks the same before it is hydrated.
      className={pulled ? undefined : HIDDEN_BY_CARD}
      {...controls}
    />
  );

  return (
    <PageMain>
      <div className="w-full max-w-3xl min-[1200px]:max-w-none">
        {twoColumns ? (
          // Without script the page is already in this order, and the order classes below lay it out as one column.
          <div className="flex flex-col gap-v2-section-gap min-[1200px]:grid min-[1200px]:grid-cols-[23.75rem_minmax(0,1fr)] min-[1200px]:items-start min-[1200px]:gap-x-6 min-[1360px]:grid-cols-[26.25rem_minmax(0,1fr)] min-[1360px]:gap-x-8 min-[1920px]:grid-cols-[28.75rem_minmax(0,1fr)]">
            <div
              ref={leftColumnRef}
              style={{ top: stickyTop }}
              className="contents min-[1200px]:sticky min-[1200px]:flex min-[1200px]:min-w-0 min-[1200px]:flex-col min-[1200px]:gap-4"
            >
              <Section order="order-2">{odds}</Section>
              <Section order="order-4">{position}</Section>
            </div>
            <div
              ref={columnRef}
              style={{ minHeight: columnMinHeight }}
              className="contents min-[1200px]:flex min-[1200px]:min-w-0 min-[1200px]:flex-col min-[1200px]:gap-6"
            >
              <Section order="order-1">{targetsAndStacks}</Section>
              <Section order="order-3">{results}</Section>
              <Section order="order-5" wide>
                {bar}
              </Section>
            </div>
          </div>
        ) : (
          <div ref={columnRef} style={{ minHeight: columnMinHeight }} className="flex flex-col gap-v2-section-gap">
            {targetsAndStacks}
            {odds}
            {results}
            {position}
            {bar}
          </div>
        )}
      </div>

      <Dialog open={simulator.resetDialogOpen} onClose={simulator.cancelReset} title={t.resetTitle} size="sm">
        <p className="text-sm text-v2-fg-secondary tabular-nums">{t.resetBody(formatCount(run.total))}</p>
        <div className="flex justify-end gap-2">
          <Button onClick={simulator.cancelReset}>{t.cancel}</Button>
          <Button variant="danger" onClick={simulator.confirmReset}>
            {t.reset}
          </Button>
        </div>
      </Dialog>
    </PageMain>
  );
}
