import type { ElementType, ReactNode } from "react";
import { useOutletContext } from "react-router";
import type { MobileActionBarProps, ScreenTabItem } from "~/components/v2/layout";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { messages as navigationMenuMessages } from "~/messages/layout/navigation-menu";
import { messages as userLayoutMessages } from "~/messages/profile/user-layout";
import type { ProfileVisibility } from "~/models/sensei";

export type UserScreen = "profile" | "students" | "pickups" | "futures" | "raids";

// What a child of the `/@username` layout can read. The layout loader owns it, so a child never has to reload it.
export type UserLayoutContext = {
  username: string;
  // The signed-in account owns this profile.
  isOwner: boolean;
  signedIn: boolean;
  profileVisibility: ProfileVisibility;
  // Whether other people can see the student growth state. Only the owner sees the value of a private profile.
  growthVisibility: boolean;
  // `null` means the count could not be loaded, which is not the same as zero.
  recruitedStudentCount: number | null;
  pickupCount: number | null;
  raidRecordCount: number | null;
  // Collapse the Aside (desktop) while a screen edits a wide table. The layout restores it when the child unmounts
  // or calls this with `false`.
  setAsideCollapsed: (collapsed: boolean) => void;
  // A screen that needs panels or links of its own in the Aside replaces the default links under the screen menu with
  // its own content, and releases it by passing `null`, including when it unmounts. The first
  // server render has the default links, because the screen sets its content after it mounts.
  setAsideContent: (content: ReactNode) => void;
  // The same for the owner's bottom action bar on stacked layouts. A panel entry needs its PanelSheet in `setAsideContent`.
  setMobileActions: (actions: MobileActionBarProps | null) => void;
  // Transitional: the 1.x screens that are not migrated yet still call these. They do nothing.
  setPanels: (panels: unknown[]) => void;
  setLinks: (links: unknown) => void;
};

export function useUserLayout(): UserLayoutContext {
  return useOutletContext<UserLayoutContext>();
}

export function getUserScreen(pathname: string, username: string): UserScreen | null {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  const root = `/@${username}`;
  // The friends list belongs to the profile, so the profile stays selected there.
  if (normalized === root || normalized === `${root}/friends` || normalized.startsWith(`${root}/friends/`)) {
    return "profile";
  }
  if (normalized === `${root}/students` || normalized.startsWith(`${root}/students/`)) return "students";
  if (normalized === `${root}/pickups` || normalized.startsWith(`${root}/pickups/`)) return "pickups";
  if (normalized === `${root}/futures`) return "futures";
  if (normalized === `${root}/raids` || normalized.startsWith(`${root}/raids/`)) return "raids";
  return null;
}

export function formatUserCount(count: number | null, language: SiteLanguage = "ko"): string | undefined {
  return count === null ? undefined : count.toLocaleString(NUMBER_LOCALES[language]);
}

export type UserScreenIcons = {
  profile: ElementType;
  students: ElementType;
  pickups: ElementType;
  futures: ElementType;
  raids: ElementType;
};

// One list feeds the Aside menu on desktop and the tabs under the header on mobile.
export function buildUserScreenItems({
  username,
  pathname,
  recruitedStudentCount,
  pickupCount,
  raidRecordCount,
  icons,
  language = "ko",
}: {
  username: string;
  pathname: string;
  recruitedStudentCount: number | null;
  pickupCount: number | null;
  raidRecordCount: number | null;
  icons: UserScreenIcons;
  language?: SiteLanguage;
}): ScreenTabItem[] {
  const { tabs } = userLayoutMessages[language];
  const { menus } = navigationMenuMessages[language];
  const screen = getUserScreen(pathname, username);
  return [
    {
      key: "profile",
      text: menus.profile.name,
      Icon: icons.profile,
      link: `/@${username}`,
      active: screen === "profile",
    },
    {
      key: "students",
      text: menus.myStudents.name,
      label: formatUserCount(recruitedStudentCount, language),
      Icon: icons.students,
      link: `/@${username}/students`,
      active: screen === "students",
    },
    {
      key: "pickups",
      text: menus.pickupHistory.name,
      label: formatUserCount(pickupCount, language),
      Icon: icons.pickups,
      link: `/@${username}/pickups`,
      active: screen === "pickups",
    },
    {
      key: "futures",
      text: tabs.futures,
      Icon: icons.futures,
      link: `/@${username}/futures`,
      active: screen === "futures",
    },
    {
      key: "raids",
      text: menus.raidRecords.name,
      label: formatUserCount(raidRecordCount, language),
      Icon: icons.raids,
      link: `/@${username}/raids`,
      active: screen === "raids",
    },
  ];
}
