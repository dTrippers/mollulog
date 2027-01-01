import { type LoaderFunctionArgs, type MetaFunction, redirect, useLoaderData } from "react-router";
import { parseSiteAddress } from "~/lib/site-language";
import { messages as treasureHuntMessages } from "~/messages/event-minigames/treasure-hunt";
import { getEventMetadata, getEventShopContentForMetadata } from "~/models/event-content";
import { eventScreenMeta } from "./events.$uid._components/event-screen-meta";
import { TreasureHuntScreen } from "./events.$uid._components/TreasureHuntScreen";

export const loader = async ({ params, context, request }: LoaderFunctionArgs) => {
  const timelineUid = params.uid;
  if (!timelineUid) throw new Response("Not Found", { status: 404 });

  const { env, ctx } = context.cloudflare;
  const metadata = await getEventMetadata(env, timelineUid, ctx);
  if (metadata?.contentType === "live")
    return redirect(`/lives/${timelineUid}${new URL(request.url).search}`, { status: 301 });
  if (!metadata) throw new Response("Not Found", { status: 404 });

  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const eventContent = await getEventShopContentForMetadata(env, metadata, false, language);
  const minigameConfig = eventContent?.minigameConfig;
  if (minigameConfig?.minigameType !== "treasure_hunt") throw new Response("Not Found", { status: 404 });

  return {
    eventName: metadata.name,
    eventUid: timelineUid,
    treasureHunt: minigameConfig.treasureHunt ?? null,
  };
};

export const meta: MetaFunction<typeof loader> = ({ loaderData, location, matches }) =>
  eventScreenMeta({
    matches,
    pathname: location.pathname,
    koreanEventName: loaderData?.eventName,
    titles: { ko: treasureHuntMessages.ko.simulatorTitle, en: treasureHuntMessages.en.simulatorTitle, ja: treasureHuntMessages.ja.simulatorTitle },
    descriptions: {
      ko: treasureHuntMessages.ko.simulatorDescription,
      en: treasureHuntMessages.en.simulatorDescription,
      ja: treasureHuntMessages.ja.simulatorDescription,
    },
  });

export default function EventTreasureHuntSimulatorRoute() {
  const { eventUid, treasureHunt } = useLoaderData<typeof loader>();
  return <TreasureHuntScreen eventUid={eventUid} config={treasureHunt} />;
}
