import { useMatches } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { contentNameText } from "~/domain/content-name";
import type { ShopAvailableEvent } from "~/models/event-content";
import type { TranslatedEventLayout, EventPickerEvent } from "~/views/event-detail-translation";
import { isTranslatedLanguage } from "~/lib/site-language";

type EventRouteData = {
  eventMetadata?: { name: string };
  shopAvailableEvents?: ShopAvailableEvent[];
  translation?: TranslatedEventLayout;
};

/** What the event layout read for its shop screens: the event's name and the selector's events, in the page's language. */
export function useShopEventRoute(): {
  eventName: string;
  events: EventPickerEvent[];
  /** English site only: the shop could not read the student names, so it shows the game data's own. */
  studentNamesUnavailable?: boolean;
} {
  const language = useSiteLanguage();
  const matches = useMatches();
  const data = matches.find((match) => match.id === "routes/events.$uid")?.data as EventRouteData | undefined;
  if (isTranslatedLanguage(language)) {
    const shop = matches.find((match) => match.id === "routes/events.$uid.shop")?.data as
      | { namesUnavailable?: boolean }
      | undefined;
    return {
      eventName: data?.translation ? contentNameText(data.translation.nameSegments) : "",
      events: data?.translation?.events ?? [],
      studentNamesUnavailable: shop?.namesUnavailable,
    };
  }
  return { eventName: data?.eventMetadata?.name ?? "", events: data?.shopAvailableEvents ?? [] };
}
