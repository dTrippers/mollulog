import {
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  type ShouldRevalidateFunction,
  useLoaderData,
} from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { isEventShopStateSubmission } from "~/lib/revalidation";
import { NUMBER_LOCALES, parseSiteAddress } from "~/lib/site-language";
import { messages as jankenMessages } from "~/messages/event-minigames/janken";
import { getEventMetadata, getEventMinigameType } from "~/models/event-content";
import { eventScreenMeta } from "./events.$uid._components/event-screen-meta";
import JankenScreen from "./events.$uid._components/JankenScreen";

export const loader = async ({ params, context, request }: LoaderFunctionArgs) => {
  const eventUid = params.uid;
  if (!eventUid) throw new Response("Not Found", { status: 404 });
  const { env, ctx } = context.cloudflare;
  const metadata = await getEventMetadata(env, eventUid, ctx);
  if (metadata?.contentType === "live")
    return redirect(`/lives/${eventUid}${new URL(request.url).search}`, { status: 301 });
  if (!metadata || (await getEventMinigameType(env, metadata)) !== "janken")
    throw new Response("Not Found", { status: 404 });
  const sensei = await getActiveSensei(env, request, ctx);
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  return {
    eventUid,
    eventName: metadata.name,
    signedIn: Boolean(sensei),
    inventoryDate: new Date().toLocaleDateString(NUMBER_LOCALES[language], {
      timeZone: "Asia/Seoul",
      month: "long",
      day: "numeric",
    }),
  };
};

export const shouldRevalidate: ShouldRevalidateFunction = (args) =>
  !isEventShopStateSubmission(args) && args.defaultShouldRevalidate;

export const meta: MetaFunction<typeof loader> = ({ data, location, matches }) =>
  eventScreenMeta({
    matches,
    pathname: location.pathname,
    koreanEventName: data?.eventName,
    titles: { ko: jankenMessages.ko.pageTitle, en: jankenMessages.en.pageTitle, ja: jankenMessages.ja.pageTitle },
  });

export default function EventJankenRoute() {
  const data = useLoaderData<typeof loader>();
  return <JankenScreen loaderData={data} />;
}
