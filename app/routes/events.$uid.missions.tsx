import { type LoaderFunctionArgs, type MetaFunction, redirect, useLoaderData } from "react-router";
import { captureServerError, getLogger } from "~/lib/observability.server";
import { parseSiteAddress } from "~/lib/site-language";
import { messages } from "~/messages/event-detail/event-screens";
import { getEventMetadata } from "~/models/event-content";
import { getEventMissionContent } from "~/models/event-missions";
import { EventMissionsScreen } from "./events.$uid._components/EventMissionsScreen";
import { eventScreenMeta } from "./events.$uid._components/event-screen-meta";

export const loader = async ({ params, context, request }: LoaderFunctionArgs) => {
  const { uid } = params;
  if (!uid) throw new Response("Not Found", { status: 404 });

  const { env, ctx } = context.cloudflare;
  const url = new URL(request.url);
  const metadata = await getEventMetadata(env, uid, ctx);
  if (!metadata) throw new Response("Not Found", { status: 404 });
  if (metadata.contentType === "live") return redirect(`/lives/${uid}${url.search}`, { status: 301 });

  try {
    const content = await getEventMissionContent(env, metadata, parseSiteAddress(url.pathname).language);
    return { status: "ready" as const, eventName: metadata.name, content };
  } catch (error) {
    const errorContext = { route: "events.$uid.missions.loader", contentUid: uid };
    getLogger(env, ctx, errorContext).error("Failed to load event missions", error, errorContext);
    captureServerError(error, errorContext);
    return { status: "unavailable" as const, eventName: metadata.name };
  }
};

export const meta: MetaFunction<typeof loader> = ({ loaderData, location, matches }) =>
  eventScreenMeta({
    matches,
    pathname: location.pathname,
    koreanEventName: loaderData?.eventName,
    titles: { ko: messages.ko.missions, en: messages.en.missions, ja: messages.ja.missions },
    descriptions: {
      ko: messages.ko.missionsDescription,
      en: messages.en.missionsDescription,
      ja: messages.ja.missionsDescription,
    },
  });

export default function EventMissionsRoute() {
  const loaderData = useLoaderData<typeof loader>();
  return <EventMissionsScreen content={loaderData.status === "ready" ? loaderData.content : "unavailable"} />;
}
