import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { RoadPuzzleViewerPage } from "~/components/features/events/road-puzzle/RoadPuzzleViewerPage";
import { parseSiteAddress } from "~/lib/site-language";
import { messages as roadPuzzleMessages } from "~/messages/event-minigames/road-puzzle";
import { getEventMetadata, getEventMinigameType, getEventShopContentForMetadata } from "~/models/event-content";
import { eventScreenMeta } from "./events.$uid._components/event-screen-meta";

export const loader = async ({ params, context, request }: LoaderFunctionArgs) => {
  const timelineUid = params.uid;
  if (!timelineUid) {
    throw new Response("Not Found", { status: 404 });
  }

  const { env, ctx } = context.cloudflare;
  const metadata = await getEventMetadata(env, timelineUid, ctx);
  if (!metadata) {
    throw new Response("Not Found", { status: 404 });
  }

  const minigameType = await getEventMinigameType(env, metadata);
  if (minigameType !== "road_puzzle") {
    throw new Response("Not Found", { status: 404 });
  }

  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const eventContent = await getEventShopContentForMetadata(env, metadata, false, language);
  const minigameConfig = eventContent?.minigameConfig;
  const config = minigameConfig?.minigameType === "road_puzzle" ? (minigameConfig.roadPuzzle ?? null) : null;
  const payment = minigameConfig?.minigameType === "road_puzzle" ? minigameConfig.payment : null;

  return { eventName: metadata.name, config, payment };
};

export const meta: MetaFunction<typeof loader> = ({ loaderData, location, matches }) =>
  eventScreenMeta({
    matches,
    pathname: location.pathname,
    koreanEventName: loaderData?.eventName,
    titles: { ko: roadPuzzleMessages.ko.title, en: roadPuzzleMessages.en.title, ja: roadPuzzleMessages.ja.title },
    descriptions: { ko: roadPuzzleMessages.ko.menuDescription, en: roadPuzzleMessages.en.menuDescription, ja: roadPuzzleMessages.ja.menuDescription },
  });

export default function EventRoadPuzzleRoute() {
  const { config, payment } = useLoaderData<typeof loader>();
  return <RoadPuzzleViewerPage config={config} payment={payment} />;
}
