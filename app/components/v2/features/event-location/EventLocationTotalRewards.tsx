import { useId, useMemo, useState } from "react";
import { ProgressBar } from "~/components/v2/primitives/ProgressBar";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { type EventLocationTotalReward, mainEventLocationTotalRewards } from "~/domain/event-shop/event-location";
import { cn } from "~/lib/utils";
import { eventLocationLocale } from "~/locales/ko";
import { eventLocationQuantityLabel } from "./event-location-labels";
import { EventLocationResourceThumb } from "./EventLocationResource";
import { EventLocationSection } from "./EventLocationSection";

// S4: the rewards the event points collected give. The main ones show first and all of them on demand; the points of the
// plan (the target runs times what a run costs) mark how far the plan reaches.
export function EventLocationTotalRewards({
  rewards,
  points,
}: {
  rewards: EventLocationTotalReward[];
  points: number;
}) {
  const t = eventLocationLocale.total;
  const [all, setAll] = useState(false);
  const listId = useId();
  const main = useMemo(() => mainEventLocationTotalRewards(rewards), [rewards]);
  if (rewards.length === 0) return null;
  const max = rewards.reduce((largest, { requiredAmount }) => Math.max(largest, requiredAmount), 0);
  const shown = all ? rewards : main;
  return (
    <EventLocationSection
      title={t.title}
      trailing={<span className="text-[0.8125rem] text-v2-fg-tertiary tabular-nums">{t.progress(points, max)}</span>}
    >
      <ProgressBar
        value={points}
        max={max}
        label={t.progress(points, max)}
        className="mb-[1.125rem] h-2 [&::-webkit-progress-value]:bg-v2-accent [&::-moz-progress-bar]:bg-v2-accent"
      />
      <div className="@container/total">
        <ul id={listId} className="grid grid-cols-5 gap-x-2 gap-y-3.5 @[47.5rem]/total:grid-cols-10">
          {shown.map(({ requiredAmount, items }) => {
            const reached = points >= requiredAmount;
            return (
              <li
                key={requiredAmount}
                className={cn(
                  "flex min-w-0 flex-col items-center gap-1 text-xs text-v2-fg-tertiary tabular-nums",
                  reached && "text-v2-fg",
                )}
              >
                <span className={cn("flex flex-col items-center gap-1", !reached && "opacity-40")}>
                  {items.map((item) => (
                    <EventLocationResourceThumb
                      key={`${item.resourceType}:${item.resourceUid}`}
                      resource={item}
                      quantity={item.quantity}
                      label={eventLocationQuantityLabel(item.quantity)}
                    />
                  ))}
                </span>
                <span aria-hidden="true">{requiredAmount.toLocaleString("ko-KR")}</span>
                <span className="sr-only">{t.reachedLabel(requiredAmount, reached)}</span>
              </li>
            );
          })}
        </ul>
      </div>
      {main.length < rewards.length ? (
        <button
          type="button"
          aria-expanded={all}
          aria-controls={listId}
          onClick={() => setAll((value) => !value)}
          className={cn(
            "mx-auto mt-4 flex min-h-8 cursor-pointer items-center rounded-full border border-v2-divider bg-v2-surface px-3.5 text-[0.8125rem] text-v2-fg-secondary hover:bg-v2-filled-hover v2-interaction-transition",
            v2FocusRing,
          )}
        >
          {all ? t.collapse : t.showAll(rewards.length)}
        </button>
      ) : null}
    </EventLocationSection>
  );
}
