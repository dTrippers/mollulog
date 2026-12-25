import { Outlet, useLocation } from "react-router";
import { PageAside } from "~/components/v2/layout/PageAside";
import { PageHeader } from "~/components/v2/layout/PageHeader";
import { PageMain } from "~/components/v2/layout/PageMain";
import { ScreenNavigation, ScreenNavigationToolbar } from "~/components/v2/layout/ScreenNavigation";
import { ScreenNavigationFocusScope } from "~/components/v2/layout/screen-navigation-focus";
import { V2Page } from "~/components/v2/layout/V2Page";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { getStoryScreen } from "~/domain/story";
import { storyMessages } from "./story._components/story-messages";
import { getStoryScreenItems } from "./story._components/story-screens";

/**
 * The shared shell of the story screens: the header names the chosen screen, and the screens are chosen in the Aside
 * (stacked tabs on narrow layouts). The navigation stays mounted across the screens, so only the content changes.
 */
export default function StoryLayout() {
  const { pathname } = useLocation();
  const screen = getStoryScreen(pathname) ?? "main";
  const language = useSiteLanguage();
  const header = storyMessages[language][screen];
  const items = getStoryScreenItems(screen, language);
  return (
    <V2Page width="reading">
      <PageHeader title={header.title} description={header.description} />
      <ScreenNavigationFocusScope>
        <ScreenNavigationToolbar items={items} />
        <PageAside>
          <ScreenNavigation items={items} />
        </PageAside>
      </ScreenNavigationFocusScope>
      <PageMain>
        <Outlet />
      </PageMain>
    </V2Page>
  );
}
