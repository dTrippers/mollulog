import { BookOpenIcon, DocumentTextIcon, UserGroupIcon } from "@heroicons/react/16/solid";
import type { MetaArgs, MetaDescriptor } from "react-router";
import type { ScreenTabItem } from "~/components/v2/layout/ScreenTabs";
import { STORY_SCREEN_PATHS, type StoryScreen } from "~/domain/story";
import { localizedPageLinks, metaSiteLanguage, socialMeta } from "~/lib/seo";
import type { SiteLanguage } from "~/lib/site-language";
import { messages as storyMessages } from "~/messages/story/story";

const STORY_SCREENS = [
  { key: "main", Icon: BookOpenIcon },
  { key: "mini", Icon: DocumentTextIcon },
  { key: "group", Icon: UserGroupIcon },
] as const satisfies readonly { key: StoryScreen; Icon: ScreenTabItem["Icon"] }[];

/** The story screens as navigation items, the same names in the Aside and in the stacked tabs. */
export function getStoryScreenItems(current: StoryScreen, language: SiteLanguage): ScreenTabItem[] {
  return STORY_SCREENS.map((screen) => ({
    key: screen.key,
    text: storyMessages[language][screen.key].title,
    Icon: screen.Icon,
    link: STORY_SCREEN_PATHS[screen.key],
    active: screen.key === current,
  }));
}

/** A story screen's page meta, with its own canonical path. */
export function storyScreenMeta(screen: StoryScreen, args: Pick<MetaArgs, "location" | "matches">): MetaDescriptor[] {
  const language = metaSiteLanguage(args.matches);
  const { title: name, documentTitle, description } = storyMessages[language][screen];
  const pathname = STORY_SCREEN_PATHS[screen];
  return [
    { title: documentTitle },
    { name: "description", content: description },
    ...socialMeta({ title: name, description, pathname, language }),
    ...localizedPageLinks(pathname, language),
  ];
}
