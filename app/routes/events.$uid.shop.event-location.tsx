import { useMemo } from "react";
import {
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  type ShouldRevalidateFunction,
  useOutletContext,
} from "react-router";
import { deriveEventLocationModel } from "~/domain/event-shop/event-location";
import type { EventShopPlanContext } from "~/lib/event-shop/plan-context";
import { isEventLocationPlanSaveSubmission, isEventShopStateSubmission } from "~/lib/revalidation";
import { socialMeta } from "~/lib/seo";
import { eventLocationLocale } from "~/locales/ko";
import { getEventMetadata, getEventMinigameType } from "~/models/event-content";
import EventLocationScreen, { type EventLocationScreenState } from "./events.$uid._components/EventLocationScreen";

// The shop calculator route above this one loads the event location data, the shop plan and the saved plan, and shows its
// own "no shop information" screen first. This loader only decides whether the event has an event location.
export const loader = async ({ params, context, request }: LoaderFunctionArgs) => {
  const eventUid = params.uid;
  if (!eventUid) throw new Response("Not Found", { status: 404 });
  const { env, ctx } = context.cloudflare;
  const metadata = await getEventMetadata(env, eventUid, ctx);
  if (metadata?.contentType === "live")
    return redirect(`/lives/${eventUid}${new URL(request.url).search}`, { status: 301 });
  if (!metadata || (await getEventMinigameType(env, metadata)) !== "event_location")
    throw new Response("Not Found", { status: 404 });
  return { eventUid, eventName: metadata.name };
};

// Shop state submissions and plan saves never change the event metadata this loader reads.
export const shouldRevalidate: ShouldRevalidateFunction = (args) =>
  !isEventShopStateSubmission(args) && !isEventLocationPlanSaveSubmission(args) && args.defaultShouldRevalidate;

export const meta: MetaFunction<typeof loader> = ({ data, location }) => {
  const title = `${data?.eventName ?? "이벤트"} - ${eventLocationLocale.pageTitle}`;
  return [{ title: `${title} | 몰루로그` }, ...socialMeta({ title, pathname: location.pathname })];
};

export default function EventLocationRoute() {
  const plan = useOutletContext<EventShopPlanContext>();
  const eventLocation =
    plan.minigameConfig?.minigameType === "event_location" ? plan.minigameConfig.eventLocation : undefined;
  const state = useMemo<EventLocationScreenState>(() => {
    if (eventLocation?.status === "available") {
      const model = deriveEventLocationModel(eventLocation.config);
      return model ? { status: "ready", model } : { status: "invalid" };
    }
    // BAQL has no event location detail for the event yet, or the detail misses a value the screen needs.
    return { status: eventLocation?.status === "invalid" ? "invalid" : "unavailable" };
  }, [eventLocation]);
  return (
    <EventLocationScreen
      state={state}
      plan={plan.eventLocationPlan}
      onPlanChange={plan.setEventLocationPlan}
      ap={plan.eventLocationAp}
    />
  );
}
