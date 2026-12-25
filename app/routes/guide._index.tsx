import type { MetaFunction } from "react-router";
import { guideMessages } from "~/components/v2/layout/navigation/navigation-menu";
import { navigationMenuMessages } from "~/components/v2/layout/navigation/navigation-menu-messages";
import { PageHeader } from "~/components/v2/layout/PageHeader";
import { PageMain } from "~/components/v2/layout/PageMain";
import { V2Page } from "~/components/v2/layout/V2Page";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { localizedPageLinks, metaSiteLanguage, socialMeta } from "~/lib/seo";
import { GuideStageSection } from "./guide._components/GuideStageSection";
import { GuideTopicSection } from "./guide._components/GuideTopicSection";
import { getGuideStages } from "./guide._components/guide-content";
import { useGuideContext } from "./guide._components/guide-context";
import { useHashFocus } from "./guide._components/use-hash-focus";

// Search results and share cards show these away from the site, so they name the game; the page's own heading is short.
const messages = defineMessages({
  ko: {
    metaTitle: "블루 아카이브 가이드",
    documentTitle: "블루 아카이브 가이드 | 몰루로그",
    metaDescription:
      "블루 아카이브의 모집 시스템을 이해하고, 미래시와 플래너 등 필요한 몰루로그 기능을 바로 이용해 보세요",
  },
  en: {
    metaTitle: "Blue Archive Guide",
    documentTitle: "Blue Archive Guide | MolluLog",
    metaDescription:
      "Learn how recruitment works in Blue Archive and go straight to MolluLog tools such as Content Forecast and the planners.",
  },
});

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  const t = messages[language];
  return [
    { title: t.documentTitle },
    { name: "description", content: t.metaDescription },
    ...socialMeta({ title: t.metaTitle, description: t.metaDescription, pathname: location.pathname, language }),
    ...localizedPageLinks(location.pathname, language),
  ];
};

export default function GuidePage() {
  const { username } = useGuideContext();
  const { showSignIn } = useSignIn();
  const language = useSiteLanguage();
  const t = guideMessages[language];
  useHashFocus("[data-guide-stage-heading]");
  const stages = getGuideStages(username, language);

  return (
    <V2Page width="wide">
      {/* The description goes in `details` so it can keep Korean words whole on a phone; `details` sits 0.75rem below
          the title, so the paragraph pulls up to the 0.5rem gap of a header description. */}
      <PageHeader
        title={navigationMenuMessages[language].menus.guide.name}
        details={<p className="-mt-1 max-w-prose text-sm break-keep text-v2-fg-secondary">{t.description}</p>}
      />
      <PageMain>
        <div className="pb-12">
          <GuideTopicSection />
          {stages.map((stage) => (
            <GuideStageSection key={stage.id} stage={stage} onSignIn={showSignIn} />
          ))}
        </div>
      </PageMain>
    </V2Page>
  );
}
