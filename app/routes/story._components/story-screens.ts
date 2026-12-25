import { BookOpenIcon, DocumentTextIcon, UserGroupIcon } from "@heroicons/react/16/solid";
import type { MetaArgs, MetaDescriptor } from "react-router";
import type { ScreenTabItem } from "~/components/v2/layout/ScreenTabs";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { STORY_SCREEN_PATHS, type StoryScreen } from "~/domain/story";
import { canonicalLink, socialMeta } from "~/lib/seo";

const STORY_SCREENS = [
  { key: "main", text: "메인 스토리", Icon: BookOpenIcon },
  { key: "mini", text: "미니 스토리", Icon: DocumentTextIcon },
  { key: "group", text: "그룹 스토리", Icon: UserGroupIcon },
] as const satisfies readonly { key: StoryScreen; text: string; Icon: ScreenTabItem["Icon"] }[];

/** Each screen's header: its name as the title, and what it lists. */
export const STORY_SCREEN_HEADERS: Record<StoryScreen, { title: string; description: string }> = {
  main: { title: "메인 스토리", description: "블루 아카이브 메인 스토리 목록과 글로벌 서버 공개 일정" },
  mini: { title: "미니 스토리", description: "블루 아카이브 미니 스토리 목록과 글로벌 서버 공개 일정" },
  group: { title: "그룹 스토리", description: "블루 아카이브 그룹 스토리 목록과 글로벌 서버 공개 일정" },
};

/** The story screens as navigation items, the same names in the Aside and in the stacked tabs. */
export function getStoryScreenItems(current: StoryScreen): ScreenTabItem[] {
  return STORY_SCREENS.map((screen) => ({
    key: screen.key,
    text: screen.text,
    Icon: screen.Icon,
    link: STORY_SCREEN_PATHS[screen.key],
    active: screen.key === current,
  }));
}

/** A story screen's page meta, with its own canonical path. */
export function storyScreenMeta(
  screen: StoryScreen,
  args: Pick<MetaArgs, "location" | "matches">,
): MetaDescriptor[] {
  const { title: name, description } = STORY_SCREEN_HEADERS[screen];
  const pathname = STORY_SCREEN_PATHS[screen];
  return [
    { title: pageDocumentTitle(`${name} | 몰루로그`, args) },
    { name: "description", content: description },
    ...socialMeta({ title: name, description, pathname }),
    canonicalLink(pathname),
  ];
}
