import { formatThousands } from "~/domain/futures/futures-view-model";
import type { RecruitDistributionEntry, RecruitDistributionKey } from "~/domain/recruit-recommendation";
import { cn } from "~/lib/utils";
import { TierLegend } from "../raids/TierStack";

// The verdicts from the strongest down, in the steps of their chips: 최우선 and 우선 in the solid accent, 특정 보스 특화 in
// the accent, then two neutral steps. The newbie groups use the first three.
const segmentClassName: Record<RecruitDistributionKey, string> = {
  top: "bg-v2-accent-solid",
  special: "bg-v2-accent",
  optional: "bg-v2-fg-disabled",
  niche: "bg-v2-fg-disabled/50",
  limited_support: "bg-v2-accent-solid",
  limited: "bg-v2-accent",
  usual: "bg-v2-fg-disabled",
};

// The top of the timeline: how many students the goal recommends across the coming pickups, and how they split by
// verdict, then the colors of the growth bars every card uses.
export function RecruitSummary({ total, entries }: { total: number; entries: RecruitDistributionEntry[] }) {
  return (
    <div className="@container/summary mb-v2-group-gap flex flex-col gap-2.5">
      <section
        aria-labelledby="recruit-summary-total"
        className="flex flex-col gap-3 rounded-lg bg-v2-surface p-v2-block-p @min-[36rem]/summary:flex-row @min-[36rem]/summary:items-center @min-[36rem]/summary:gap-8"
      >
        <p id="recruit-summary-total" className="shrink-0 text-xl font-bold text-v2-fg tabular-nums">
          총 {formatThousands(total)}명 추천
        </p>
        <div className="min-w-0 flex-1">
          <h2 className="text-xs font-semibold text-v2-fg-tertiary">추천 학생 분포</h2>
          <span aria-hidden="true" className="mt-1.5 flex h-2.5 gap-0.5 overflow-hidden rounded-sm">
            {entries.map((entry) => (
              <span
                key={entry.key}
                className={cn("h-full", segmentClassName[entry.key])}
                style={{ flexGrow: entry.count, flexBasis: 0 }}
              />
            ))}
          </span>
          <ul className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-v2-fg-secondary">
            {entries.map((entry) => (
              <li key={entry.key} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span aria-hidden="true" className={cn("size-2 rounded-full", segmentClassName[entry.key])} />
                {entry.label}
                <span className="font-semibold text-v2-fg tabular-nums">{formatThousands(entry.count)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="text-xs font-semibold text-v2-fg-tertiary">육성 수준</span>
        <TierLegend showOwn={false} />
      </div>
    </div>
  );
}
