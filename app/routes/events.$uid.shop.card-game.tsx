import {
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  type ShouldRevalidateFunction,
  useLoaderData,
} from "react-router";
import { cardGameFixtureView, CARD_GAME_FIXTURE_PLANS } from "~/domain/event-shop/card-game-fixture";
import { isEventShopStateSubmission } from "~/lib/revalidation";
import { socialMeta } from "~/lib/seo";
import { cardGameLocale } from "~/locales/ko";
import { getEventMetadata } from "~/models/event-content";
import CardGameScreen from "./events.$uid._components/CardGameScreen";

// Stage B1: the screen reads the rerun fixture. The minigame-type check, the BAQL data, the shop calculation and the
// saved plan arrive with the wiring step, which replaces the fixture below.
export const loader = async ({ params, context, request }: LoaderFunctionArgs) => {
  const eventUid = params.uid;
  if (!eventUid) throw new Response("Not Found", { status: 404 });
  const { env, ctx } = context.cloudflare;
  const metadata = await getEventMetadata(env, eventUid, ctx);
  if (metadata?.contentType === "live")
    return redirect(`/lives/${eventUid}${new URL(request.url).search}`, { status: 301 });
  if (!metadata) throw new Response("Not Found", { status: 404 });
  return { eventUid, eventName: metadata.name };
};

// Shop state submissions never change the event metadata this loader reads.
export const shouldRevalidate: ShouldRevalidateFunction = (args) =>
  !isEventShopStateSubmission(args) && args.defaultShouldRevalidate;

export const meta: MetaFunction<typeof loader> = ({ data, location }) => {
  const title = `${data?.eventName ?? "이벤트"} - ${cardGameLocale.pageTitle}`;
  return [{ title: `${title} | 몰루로그` }, ...socialMeta({ title, pathname: location.pathname })];
};

export default function EventCardGameRoute() {
  const { eventUid } = useLoaderData<typeof loader>();
  return (
    <CardGameScreen
      state={{ status: "ready", view: cardGameFixtureView() }}
      initialPlan={CARD_GAME_FIXTURE_PLANS.A}
      shopLink={`/events/${eventUid}/shop`}
    />
  );
}
