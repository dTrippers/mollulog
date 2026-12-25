import { ArrowDownTrayIcon, ArrowUpTrayIcon, CameraIcon, ClockIcon } from "@heroicons/react/16/solid";
import type { ReactNode } from "react";
import { PageAside } from "~/components/v2/layout/PageAside";
import { PageHeader } from "~/components/v2/layout/PageHeader";
import { PageMain } from "~/components/v2/layout/PageMain";
import { ScreenNavigation, ScreenNavigationToolbar } from "~/components/v2/layout/ScreenNavigation";
import type { ScreenTabItem } from "~/components/v2/layout/ScreenTabs";
import { ScreenNavigationFocusScope } from "~/components/v2/layout/screen-navigation-focus";
import { V2Page } from "~/components/v2/layout/V2Page";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";

export type ConnectScreen = "scanner" | "import" | "export" | "history";

const connectScreens = [
  { key: "scanner", link: "/scanner", Icon: CameraIcon },
  { key: "import", link: "/connect/import", Icon: ArrowDownTrayIcon },
  { key: "export", link: "/connect/export", Icon: ArrowUpTrayIcon },
  { key: "history", link: "/data-history", Icon: ClockIcon },
] as const satisfies readonly { key: ConnectScreen; link: string; Icon: ScreenTabItem["Icon"] }[];

const messages = defineMessages({
  ko: {
    aside: {
      scanner: "게임 화면 인식기",
      import: "데이터 가져오기",
      export: "데이터 내보내기",
      history: "데이터 변경 이력",
    },
    tabs: { scanner: "인식기", import: "가져오기", export: "내보내기", history: "변경 이력" },
  },
  en: {
    aside: {
      scanner: "Game Screen Scanner",
      import: "Import Data",
      export: "Export Data",
      history: "Data Change History",
    },
    tabs: { scanner: "Scanner", import: "Import", export: "Export", history: "History" },
  },
});

/**
 * The group's screens as navigation items. The Aside shows the full names, and the stacked tabs show the short ones.
 * The scanner uses the same items beside its own tabs, so every screen of the group shares one navigation.
 */
export function getConnectScreenItems(
  current: ConnectScreen,
  variant: "aside" | "tabs",
  language: SiteLanguage = "ko",
): ScreenTabItem[] {
  return connectScreens.map((screen) => ({
    key: screen.key,
    text: messages[language][variant][screen.key],
    Icon: screen.Icon,
    link: screen.link,
    active: screen.key === current,
  }));
}

type ConnectScreenLayoutProps = {
  current: Exclude<ConnectScreen, "scanner">;
  title: ReactNode;
  description?: string;
  back?: { title: string; to: string };
  meta?: ReactNode;
  children: ReactNode;
  // Extra page-level content after the main column, such as a bar pinned to the bottom of the screen.
  footer?: ReactNode;
};

/**
 * The shared shell of the data connect screens: one header across the full width, with the group navigation in the
 * Aside (stacked tabs on narrow screens) and the screen's content in the main column.
 */
export function ConnectScreenLayout({
  current,
  title,
  description,
  back,
  meta,
  children,
  footer,
}: ConnectScreenLayoutProps) {
  const language = useSiteLanguage();
  return (
    <V2Page width="wide">
      <PageHeader title={title} description={description} back={back} meta={meta} />
      <ScreenNavigationFocusScope>
        <ScreenNavigationToolbar items={getConnectScreenItems(current, "tabs", language)} />
        <PageAside>
          <ScreenNavigation items={getConnectScreenItems(current, "aside", language)} />
        </PageAside>
      </ScreenNavigationFocusScope>
      <PageMain>{children}</PageMain>
      {footer}
    </V2Page>
  );
}
