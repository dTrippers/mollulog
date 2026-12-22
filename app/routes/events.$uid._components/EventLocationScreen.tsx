import { useMemo } from "react";
import { PageMain } from "~/components/v2/layout";
import { buildEventLocationGuideFacts } from "~/components/v2/features/event-location/event-location-labels";
import { EventLocationGuide } from "~/components/v2/features/event-location/EventLocationGuide";
import { EventLocationPlanPanel } from "~/components/v2/features/event-location/EventLocationPlanPanel";
import { EventLocationResultPanel } from "~/components/v2/features/event-location/EventLocationResultPanel";
import { EventLocationTotalRewards } from "~/components/v2/features/event-location/EventLocationTotalRewards";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import {
  type EventLocationModel,
  type EventLocationPlan,
  evaluateEventLocationPlan,
} from "~/domain/event-shop/event-location";
import type { EventLocationApState } from "~/lib/event-shop/plan-context";
import { eventLocationLocale } from "~/locales/ko";

// What the screen shows: the model, or why there is none. No data is a neutral notice; a configuration that misses a
// required value is a danger notice.
export type EventLocationScreenState =
  | { status: "ready"; model: EventLocationModel }
  | { status: "unavailable" }
  | { status: "invalid" };

export default function EventLocationScreen({
  state,
  plan,
  onPlanChange,
  ap,
}: {
  state: EventLocationScreenState;
  plan: EventLocationPlan;
  onPlanChange: (plan: EventLocationPlan) => void;
  ap: EventLocationApState | null;
}) {
  if (state.status === "unavailable") {
    return (
      <PageMain>
        <StatusNotice tone="neutral">{eventLocationLocale.unavailable}</StatusNotice>
      </PageMain>
    );
  }
  if (state.status === "invalid") {
    return (
      <PageMain>
        <StatusNotice tone="danger">{eventLocationLocale.invalid}</StatusNotice>
      </PageMain>
    );
  }
  return <ReadyEventLocationScreen model={state.model} plan={plan} onPlanChange={onPlanChange} ap={ap} />;
}

function ReadyEventLocationScreen({
  model,
  plan,
  onPlanChange,
  ap,
}: {
  model: EventLocationModel;
  plan: EventLocationPlan;
  onPlanChange: (plan: EventLocationPlan) => void;
  ap: EventLocationApState | null;
}) {
  const evaluation = useMemo(() => evaluateEventLocationPlan(model, plan), [model, plan]);
  const facts = useMemo(() => buildEventLocationGuideFacts(model), [model]);
  return (
    <PageMain>
      <div className="flex flex-col gap-10">
        <EventLocationGuide facts={facts} />
        <div className="@container/plan">
          <div className="grid grid-cols-1 gap-8 @[47.5rem]/plan:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] @[47.5rem]/plan:items-start @[47.5rem]/plan:gap-6">
            <EventLocationPlanPanel model={model} plan={plan} onPlanChange={onPlanChange} />
            <EventLocationResultPanel model={model} evaluation={evaluation} ap={ap} />
          </div>
        </div>
        <EventLocationTotalRewards rewards={model.config.totalRewards} points={evaluation.pointsTotal} />
      </div>
    </PageMain>
  );
}
