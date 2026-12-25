import type { MetaFunction } from "react-router";
import { GUIDE_DESCRIPTION, GUIDE_TITLE } from "~/components/v2/layout/navigation/navigation-menu";
import { PageHeader } from "~/components/v2/layout/PageHeader";
import { PageMain } from "~/components/v2/layout/PageMain";
import { V2Page } from "~/components/v2/layout/V2Page";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { useSignIn } from "~/contexts/SignInProvider";
import { canonicalLink, socialMeta } from "~/lib/seo";
import { GuideStageSection } from "./guide._components/GuideStageSection";
import { GuideTopicSection } from "./guide._components/GuideTopicSection";
import { getGuideStages } from "./guide._components/guide-content";
import { useGuideContext } from "./guide._components/guide-context";
import { useHashFocus } from "./guide._components/use-hash-focus";

// Search results and share cards show these away from the site, so they name the game; the page's own heading is short.
const META_TITLE = "블루 아카이브 가이드";
const META_DESCRIPTION =
  "블루 아카이브의 모집 시스템을 이해하고, 미래시와 플래너 등 필요한 몰루로그 기능을 바로 이용해 보세요";

export const meta: MetaFunction = ({ location, matches }) => {
  return [
    { title: pageDocumentTitle(`${META_TITLE} | 몰루로그`, { location, matches }) },
    { name: "description", content: META_DESCRIPTION },
    ...socialMeta({ title: META_TITLE, description: META_DESCRIPTION, pathname: location.pathname }),
    canonicalLink(location.pathname),
  ];
};

export default function GuidePage() {
  const { username } = useGuideContext();
  const { showSignIn } = useSignIn();
  useHashFocus("[data-guide-stage-heading]");
  const stages = getGuideStages(username);

  return (
    <V2Page width="wide">
      {/* The description goes in `details` so it can keep Korean words whole on a phone; `details` sits 0.75rem below
          the title, so the paragraph pulls up to the 0.5rem gap of a header description. */}
      <PageHeader
        title={GUIDE_TITLE}
        details={<p className="-mt-1 max-w-prose text-sm break-keep text-v2-fg-secondary">{GUIDE_DESCRIPTION}</p>}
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
