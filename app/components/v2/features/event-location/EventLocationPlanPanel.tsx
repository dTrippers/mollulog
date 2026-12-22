import { NumberInput } from "~/components/v2/primitives/NumberInput";
import { SegmentedControl } from "~/components/v2/primitives/SegmentedControl";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import {
  type EventLocationModel,
  type EventLocationPlan,
  eventLocationChoiceOf,
  eventLocationShortcuts,
  setDoneRuns,
  setOpartsUid,
  setTargetRuns,
} from "~/domain/event-shop/event-location";
import { eventLocationLocale } from "~/locales/ko";
import { EventLocationSection } from "./EventLocationSection";

// S2: what the Sensei plans. The runs have no upper limit, and the shortcuts only set the target.
export function EventLocationPlanPanel({
  model,
  plan,
  onPlanChange,
}: {
  model: EventLocationModel;
  plan: EventLocationPlan;
  onPlanChange: (plan: EventLocationPlan) => void;
}) {
  const t = eventLocationLocale.plan;
  const shortcuts = eventLocationShortcuts(model);
  const choice = eventLocationChoiceOf(model, plan);
  const chips = [
    ...shortcuts.ranks.map(({ rank, runs }) => ({ key: `rank-${rank}`, label: t.rankShortcut(rank), runs })),
    ...(shortcuts.allRewardsRuns == null ? [] : [{ key: "all", label: t.allRewards, runs: shortcuts.allRewardsRuns }]),
  ];
  return (
    <EventLocationSection title={t.title}>
      <div className="flex flex-col gap-[1.125rem]">
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-3 text-[0.8125rem] text-v2-fg-secondary">
            <span>{t.targetRuns}</span>
            <NumberInput
              grouped
              showMin={false}
              showMax={false}
              aria-label={t.targetRuns}
              min={0}
              value={plan.targetRuns}
              onValueChange={(next) => onPlanChange(setTargetRuns(plan, next))}
              className="w-28"
            />
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {chips.map(({ key, label, runs }) => (
              <ToggleChip
                key={key}
                pressed={plan.targetRuns === runs}
                onPressedChange={() => onPlanChange(setTargetRuns(plan, runs))}
                className="justify-center px-0.5"
              >
                {label}
              </ToggleChip>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 text-[0.8125rem] text-v2-fg-secondary">
          <span>{t.doneRuns}</span>
          <NumberInput
            grouped
            showMin={false}
            showMax={false}
            aria-label={t.doneRuns}
            min={0}
            value={plan.doneRuns}
            onValueChange={(next) => onPlanChange(setDoneRuns(plan, next))}
            className="w-28"
          />
        </div>
        {choice && model.opartsChoices.length > 1 ? (
          <div className="flex flex-col gap-2 text-[0.8125rem] text-v2-fg-secondary">
            <span>{t.oparts}</span>
            <SegmentedControl
              label={t.oparts}
              fullWidth
              wrap
              value={choice.uid}
              options={model.opartsChoices.map(({ uid, name }) => ({ value: uid, label: name }))}
              onChange={(next) => onPlanChange(setOpartsUid(plan, next))}
            />
          </div>
        ) : null}
      </div>
    </EventLocationSection>
  );
}
