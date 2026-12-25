import { useMatches } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { contentNameText } from "~/domain/english-content-name";
import type { ShopAvailableEvent } from "~/models/event-content";
import type { EnglishEventLayout, EventPickerEvent } from "~/views/event-detail-english";

type EventRouteData = {
  eventMetadata?: { name: string };
  shopAvailableEvents?: ShopAvailableEvent[];
  english?: EnglishEventLayout;
};

/** What the event layout read for its shop screens: the event's name and the selector's events, in the page's language. */
export function useShopEventRoute(): { eventName: string; events: EventPickerEvent[] } {
  const language = useSiteLanguage();
  const data = useMatches().find((match) => match.id === "routes/events.$uid")?.data as EventRouteData | undefined;
  if (language === "en") {
    return {
      eventName: data?.english ? contentNameText(data.english.nameSegments) : "",
      events: data?.english?.events ?? [],
    };
  }
  return { eventName: data?.eventMetadata?.name ?? "", events: data?.shopAvailableEvents ?? [] };
}
