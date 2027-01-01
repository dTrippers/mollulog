import { BookOpenIcon, ClockIcon, CodeBracketIcon, KeyIcon, Squares2X2Icon } from "@heroicons/react/24/outline";
import { Outlet, useLocation } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { DeveloperCenterName } from "~/components/v2/features/developers/ApiName";
import {
  AsideLinks,
  MobileActionBar,
  PageAside,
  PageHeader,
  ScreenNavigation,
  ScreenNavigationFocusScope,
  ScreenNavigationToolbar,
  V2Page,
} from "~/components/v2/layout";
import type { ScreenTabItem } from "~/components/v2/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { SiteLanguage } from "~/lib/site-language";
import { messages as developerNavigationMessages } from "~/messages/developers/developer-navigation";
import { getSenseiById } from "~/models/sensei";
import { ApiDocsAsideToc } from "./developers._components/ApiDocsToc";

const developerScreens = (canManageApplications: boolean, language: SiteLanguage) => {
  const t = developerNavigationMessages[language];
  return [
    { key: "intro", text: t.intro, Icon: CodeBracketIcon, path: "/developers" },
    { key: "docs", text: t.docs, Icon: BookOpenIcon, path: "/developers/docs" },
    { key: "keys", text: t.keys, Icon: KeyIcon, path: "/developers/keys" },
    {
      key: "applications",
      text: t.applications,
      Icon: Squares2X2Icon,
      path: "/developers/applications",
      disabled: !canManageApplications,
      label: canManageApplications ? undefined : t.comingSoon,
    },
  ];
};

const historyLinkFor = (language: SiteLanguage) => {
  const t = developerNavigationMessages[language];
  return {
    key: "history",
    title: t.historyTitle,
    shortTitle: t.historyShortTitle,
    description: t.historyDescription,
    Icon: ClockIcon,
    to: "/data-history?filter=api",
  };
};

export default function DevelopersLayout() {
  const location = useLocation();
  const { canManageApplications } = useLoaderData<typeof loader>();
  const language = useSiteLanguage();
  const historyLink = historyLinkFor(language);
  const items: ScreenTabItem[] = developerScreens(canManageApplications, language).map(({ path, ...screen }) => ({
    ...screen,
    active: path === "/developers" ? location.pathname === path : location.pathname.startsWith(path),
    ...(screen.disabled ? {} : { link: path }),
  }));

  return (
    <V2Page width="wide">
      <PageHeader title={<DeveloperCenterName />} />
      <ScreenNavigationFocusScope>
        <ScreenNavigationToolbar items={items} />
        <PageAside>
          <ScreenNavigation items={items} />
          <AsideLinks items={[historyLink]} />
          {location.pathname === "/developers/docs" ? <ApiDocsAsideToc /> : null}
        </PageAside>
      </ScreenNavigationFocusScope>
      <Outlet />
      <MobileActionBar links={[historyLink]} />
    </V2Page>
  );
}

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) return { canManageApplications: false };
  const current = await getSenseiById(env, sensei.id, { ctx });
  return {
    canManageApplications:
      current?.active === true && (current.role === "app_developer" || current.role === "admin"),
  };
}
