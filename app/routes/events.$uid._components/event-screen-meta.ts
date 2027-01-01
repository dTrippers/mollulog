import type { MetaDescriptor } from "react-router";
import { contentNameForMeta } from "~/domain/content-name";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { isTranslatedLanguage, type SiteLanguage } from "~/lib/site-language";
import type { TranslatedEventLayout } from "~/views/event-detail-translation";

type Matches = readonly ({ id: string; loaderData?: unknown } | undefined)[];

/**
 * The meta of an event's shop and minigame screens, titled "event - screen". The English name of the event is the one
 * the event layout read; a name that only exists in Korean is left out of the title.
 */
export function eventScreenMeta({
  matches,
  pathname,
  koreanEventName,
  titles,
  descriptions,
}: {
  matches: Matches;
  pathname: string;
  koreanEventName: string | undefined;
  titles: Record<SiteLanguage, string>;
  descriptions?: Record<SiteLanguage, string>;
}): MetaDescriptor[] {
  const language = metaSiteLanguage(matches);
  const layout = matches.find((match) => match?.id === "routes/events.$uid")?.loaderData as
    | { translation?: TranslatedEventLayout }
    | undefined;
  const eventName =
    isTranslatedLanguage(language)
      ? layout?.translation && contentNameForMeta(layout.translation.nameSegments)
      : (koreanEventName ?? "이벤트");
  const title = eventName ? `${eventName} - ${titles[language]}` : titles[language];
  const description = descriptions?.[language];
  return [
    { title: `${title} | ${SITE_NAMES[language]}` },
    ...(description ? [{ name: "description", content: description }] : []),
    ...socialMeta({ title, description, pathname, language }),
    ...localizedPageLinks(pathname, language),
  ];
}
