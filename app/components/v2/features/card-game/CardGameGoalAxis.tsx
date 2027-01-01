import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  type AxisMarkerPlacement,
  type AxisNumberPlacement,
  type CardGameEvaluation,
  type CardGameResource,
  type CardGameView,
  cardGamePerkTotalCost,
  placeAxisMarkers,
  placeAxisNumbers,
} from "~/domain/event-shop/card-game";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { cardGameMessages } from "~/locales/event-shop-messages";
import { CardGameResourceThumb } from "./CardGameResource";

type MarkerItem = { key: string; resource: CardGameResource; text: string; tip: string; name?: string };
type MarkerGroup = { run: number; items: MarkerItem[] };

const useIsomorphicLayoutEffect = typeof window === "undefined" ? () => {} : useLayoutEffect;

// The goals a plan reaches, by the settlement or sweep that reaches each.
export function cardGameAxisMarkers(
  view: CardGameView,
  evaluation: CardGameEvaluation,
  language: SiteLanguage = "ko",
): MarkerGroup[] {
  const t = cardGameMessages[language].result;
  const fmt = (n: number) => n.toLocaleString(NUMBER_LOCALES[language]);
  const { missionRunCounts, firstFullClearAt, allPerksAt, shopFilledAt } = evaluation.milestones;
  const byRun = new Map<number, MarkerItem[]>();
  const add = (run: number | null, item: MarkerItem) => {
    if (run == null) return;
    byRun.set(run, [...(byRun.get(run) ?? []), item]);
  };
  for (const { count, reward } of missionRunCounts) {
    add(count, { key: `mission-${count}`, resource: reward, text: fmt(reward.quantity), tip: t.markerMission(count, reward.quantity) });
  }
  for (const reward of view.config.missions?.firstFullClear ?? []) {
    if (firstFullClearAt != null) {
      add(firstFullClearAt, {
        key: `first-clear-${reward.resourceUid}`,
        resource: reward,
        text: fmt(reward.quantity),
        tip: t.markerFirstClear(firstFullClearAt, reward.quantity),
      });
    }
  }
  if (allPerksAt != null && view.config.perkCostResource) {
    add(allPerksAt, {
      key: "perks",
      resource: view.config.perkCostResource,
      text: t.markerPerksText,
      tip: t.markerPerks(allPerksAt, view.config.perks.length, cardGamePerkTotalCost(view.config.perks)),
    });
  }
  if (shopFilledAt != null && view.shop) {
    add(shopFilledAt, {
      key: "shop",
      resource: view.shop.currency,
      text: t.markerShopText,
      tip: t.markerShop(shopFilledAt, view.shop.required),
      name: t.shopCurrency,
    });
  }
  return [...byRun.entries()].sort((a, b) => a[0] - b[0]).map(([run, items]) => ({ run, items }));
}

// S3's goal axis: one equal cell per settlement or sweep, with the goals a cell reaches drawn above it. Markers that
// would overlap stack into lanes, and the run numbers under the track move to a second row when they would touch.
export function CardGameGoalAxis({ view, evaluation }: { view: CardGameView; evaluation: CardGameEvaluation }) {
  const language = useSiteLanguage();
  const t = cardGameMessages[language].result;
  const runs = Math.max(1, evaluation.runs);
  const groups = useMemo(() => cardGameAxisMarkers(view, evaluation, language), [view, evaluation, language]);
  const hits = new Set(groups.map(({ run }) => run));
  const rootRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<{
    markers: Map<number, AxisMarkerPlacement>;
    numbers: Map<number, AxisNumberPlacement>;
    laneHeight: number;
    lanes: number;
    numberRows: number;
    width: number;
  } | null>(null);
  const numberRuns = useMemo(() => [...new Set([...groups.map(({ run }) => run), runs])].sort((a, b) => a - b), [groups, runs]);

  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      const width = root.clientWidth;
      if (width === 0) return;
      const cell = width / runs;
      const xOf = (run: number) => (run - 0.5) * cell;
      const markerEls = [...root.querySelectorAll<HTMLElement>("[data-marker-run]")];
      const boxes = markerEls.map((el) => ({
        id: el.dataset.markerRun ?? "",
        x: xOf(Number(el.dataset.markerRun)),
        width: el.offsetWidth,
        height: el.offsetHeight,
      }));
      const placements = placeAxisMarkers(boxes, width);
      const lanes = placements.length ? Math.max(...placements.map(({ lane }) => lane)) + 1 : 0;
      const laneHeight = boxes.length ? Math.max(...boxes.map(({ height }) => height)) + 8 : 0;
      const numberEls = [...root.querySelectorAll<HTMLElement>("[data-number-run]")];
      const numberPlacements = placeAxisNumbers(
        numberEls.map((el) => ({ id: el.dataset.numberRun ?? "", x: xOf(Number(el.dataset.numberRun)), width: el.offsetWidth })),
        width,
      );
      setLayout({
        markers: new Map(placements.map((placement) => [Number(placement.id), placement])),
        numbers: new Map(numberPlacements.map((placement) => [Number(placement.id), placement])),
        laneHeight,
        lanes,
        numberRows: numberPlacements.length ? Math.max(...numberPlacements.map(({ row }) => row)) + 1 : 1,
        width,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [runs, groups]);

  const width = layout?.width ?? 0;
  const cell = width > 0 ? width / runs : 0;
  const marksHeight = layout ? layout.lanes * layout.laneHeight + (layout.lanes ? 6 : 0) : 0;
  return (
    <div>
      {groups.length === 0 ? <p className="mb-2 text-[0.8125rem] text-v2-fg-tertiary">{t.noGoals}</p> : null}
      <div ref={rootRef} className="relative">
        <div className="relative" style={{ height: marksHeight }}>
          {groups.map(({ run, items }) => {
            const placement = layout?.markers.get(run);
            const lane = placement?.lane ?? 0;
            return (
              <div key={run}>
                <div
                  data-marker-run={run}
                  className="absolute z-[1] flex items-end gap-1 rounded bg-v2-surface px-px"
                  style={{
                    left: placement?.left ?? 0,
                    bottom: lane * (layout?.laneHeight ?? 0) + 6,
                    visibility: placement ? "visible" : "hidden",
                  }}
                >
                  {items.map((item) => (
                    <span key={item.key} role="img" aria-label={`${item.tip}`} title={item.tip} className="flex flex-col items-center gap-px">
                      <CardGameResourceThumb resource={item.resource} size="sm" name={item.name} />
                      <span className="text-[0.71875rem] leading-[14px] font-medium whitespace-nowrap text-v2-fg tabular-nums">
                        {item.text}
                      </span>
                    </span>
                  ))}
                </div>
                {placement && cell > 0 ? (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 z-0 w-px bg-v2-fg-tertiary opacity-55"
                    style={{ left: Math.round((run - 0.5) * cell), height: lane * (layout?.laneHeight ?? 0) + 6 }}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
        <div className="flex h-2 gap-px" role="img" aria-label={`${t.axisLabel}, ${t.axisEnd(runs)}`}>
          {Array.from({ length: runs }, (_, index) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: equal cells without identity
              key={index}
              className={`min-w-0 flex-1 first:rounded-l-[3px] last:rounded-r-[3px] ${hits.has(index + 1) ? "bg-v2-accent" : "bg-v2-accent-subtle"}`}
            />
          ))}
        </div>
        <div className="relative mt-1" style={{ height: (layout?.numberRows ?? 1) * 15 + 3 }} aria-hidden="true">
          {numberRuns.map((run) => {
            const placement = layout?.numbers.get(run);
            const end = run === runs;
            return (
              <span
                key={run}
                data-number-run={run}
                className={`absolute text-[0.71875rem] whitespace-nowrap tabular-nums ${end ? "font-semibold text-v2-fg-secondary" : "text-v2-fg-tertiary"}`}
                style={
                  placement
                    ? { left: placement.left, top: placement.row * 15 }
                    : { left: `${((run - 0.5) / runs) * 100}%`, top: 0, transform: "translateX(-50%)" }
                }
              >
                {end ? t.axisEnd(run) : run.toLocaleString(NUMBER_LOCALES[language])}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
