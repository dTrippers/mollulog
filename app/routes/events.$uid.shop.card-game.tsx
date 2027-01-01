import { useMemo } from "react";
import {
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  type ShouldRevalidateFunction,
  useLoaderData,
  useOutletContext,
} from "react-router";
import { buildCardGameView } from "~/domain/event-shop/card-game";
import type { EventShopPlanContext } from "~/lib/event-shop/plan-context";
import { isCardGamePlanSaveSubmission, isEventShopStateSubmission } from "~/lib/revalidation";
import { cardGameMessages } from "~/locales/event-shop-messages";
import { getEventMetadata, getEventMinigameType } from "~/models/event-content";
import CardGameScreen, { type CardGameScreenState } from "./events.$uid._components/CardGameScreen";
import { eventScreenMeta } from "./events.$uid._components/event-screen-meta";

// The shop calculator route above this one loads the card game data, the shop plan and the saved card game plan, and
// shows its own "no shop information" screen first. This loader only decides whether the event has a card game.
export const loader = async ({ params, context, request }: LoaderFunctionArgs) => {
  const eventUid = params.uid;
  if (!eventUid) throw new Response("Not Found", { status: 404 });
  const { env, ctx } = context.cloudflare;
  const metadata = await getEventMetadata(env, eventUid, ctx);
  if (metadata?.contentType === "live")
    return redirect(`/lives/${eventUid}${new URL(request.url).search}`, { status: 301 });
  if (!metadata || (await getEventMinigameType(env, metadata)) !== "card_game")
    throw new Response("Not Found", { status: 404 });
  return { eventUid, eventName: metadata.name };
};

// Shop state submissions and plan saves never change the event metadata this loader reads.
export const shouldRevalidate: ShouldRevalidateFunction = (args) =>
  !isEventShopStateSubmission(args) && !isCardGamePlanSaveSubmission(args) && args.defaultShouldRevalidate;

export const meta: MetaFunction<typeof loader> = ({ data, location, matches }) =>
  eventScreenMeta({
    matches,
    pathname: location.pathname,
    koreanEventName: data?.eventName,
    titles: { ko: cardGameMessages.ko.pageTitle, en: cardGameMessages.en.pageTitle, ja: cardGameMessages.ja.pageTitle },
  });

export default function EventCardGameRoute() {
  const { eventUid } = useLoaderData<typeof loader>();
  const plan = useOutletContext<EventShopPlanContext>();
  const cardGame = plan.minigameConfig?.minigameType === "card_game" ? plan.minigameConfig.cardGame : undefined;
  const { shopResources, cardGameShop } = plan;
  const state = useMemo<CardGameScreenState>(() => {
    if (cardGame?.status === "available") {
      const shopPaymentUids = shopResources.flatMap(({ paymentResource, purchaseTiers }) => [
        paymentResource.uid,
        ...purchaseTiers.map((tier) => tier.paymentResource.uid),
      ]);
      return {
        status: "ready",
        view: buildCardGameView(
          cardGame.config,
          shopPaymentUids,
          cardGameShop ? { required: cardGameShop.required, held: cardGameShop.held } : null,
        ),
      };
    }
    // BAQL has no card game detail for the event yet, or the detail misses a value the screen needs.
    return { status: cardGame?.status === "invalid" ? "invalid" : "unavailable" };
  }, [cardGame, cardGameShop, shopResources]);
  return (
    <CardGameScreen
      state={state}
      plan={plan.cardGamePlan}
      onPlanChange={plan.setCardGamePlan}
      shopLink={`/events/${eventUid}/shop`}
    />
  );
}
