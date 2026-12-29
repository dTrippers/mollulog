import {
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  type ShouldRevalidateFunction,
  useLoaderData,
} from "react-router";
import { isEventShopStateSubmission } from "~/lib/revalidation";
import { messages as cardFlipMessages } from "~/messages/event-minigames/card-flip";
import { getEventMetadata, getEventMinigameType } from "~/models/event-content";
import CardFlipScreen from "./events.$uid._components/CardFlipScreen";
import { eventScreenMeta } from "./events.$uid._components/event-screen-meta";

export const loader = async ({ params, context, request }: LoaderFunctionArgs) => {
  const eventUid = params.uid;
  if (!eventUid) throw new Response("Not Found", { status: 404 });
  const { env, ctx } = context.cloudflare;
  const metadata = await getEventMetadata(env, eventUid, ctx);
  if (metadata?.contentType === "live")
    return redirect(`/lives/${eventUid}${new URL(request.url).search}`, { status: 301 });
  if (!metadata || (await getEventMinigameType(env, metadata)) !== "card_flip") {
    throw new Response("Not Found", { status: 404 });
  }
  return { eventName: metadata.name };
};

// Shop state submissions never change the event metadata this loader reads.
export const shouldRevalidate: ShouldRevalidateFunction = (args) =>
  !isEventShopStateSubmission(args) && args.defaultShouldRevalidate;

export const meta: MetaFunction<typeof loader> = ({ data, location, matches }) =>
  eventScreenMeta({
    matches,
    pathname: location.pathname,
    koreanEventName: data?.eventName,
    titles: { ko: cardFlipMessages.ko.menuTitle, en: cardFlipMessages.en.menuTitle, ja: cardFlipMessages.ja.menuTitle },
  });

export default function EventCardFlipDetailRoute() {
  useLoaderData<typeof loader>();
  return <CardFlipScreen />;
}
