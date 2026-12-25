import type { MetaFunction } from "react-router";
import { PageHeader } from "~/components/v2/layout/PageHeader";
import { PageMain } from "~/components/v2/layout/PageMain";
import { V2Page } from "~/components/v2/layout/V2Page";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { localizedPageLinks, metaSiteLanguage, socialMeta } from "~/lib/seo";
import { messages as guideMessages } from "~/messages/layout/guide";
import { messages as navigationMenuMessages } from "~/messages/layout/navigation-menu";
import { messages } from "~/messages/guide/page";
import { GuideStageSection } from "./guide._components/GuideStageSection";
import { GuideTopicSection } from "./guide._components/GuideTopicSection";
import { getGuideStages } from "./guide._components/guide-content";
import { useGuideContext } from "./guide._components/guide-context";
import { useHashFocus } from "./guide._components/use-hash-focus";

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
