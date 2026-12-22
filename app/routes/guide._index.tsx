import type { MetaFunction } from "react-router";
import { GUIDE_DESCRIPTION, GUIDE_TITLE } from "~/components/v2/layout/navigation/navigation-menu";
import { PageHeader } from "~/components/v2/layout/PageHeader";
import { PageMain } from "~/components/v2/layout/PageMain";
import { V2Page } from "~/components/v2/layout/V2Page";
import { useSignIn } from "~/contexts/SignInProvider";
import { canonicalLink, socialMeta } from "~/lib/seo";
import { GuideFlowMap } from "./guide._components/GuideFlowMap";
import { GuideStageSection } from "./guide._components/GuideStageSection";
import { getGuideStages } from "./guide._components/guide-content";
import { useGuideContext } from "./guide._components/guide-context";
import { useHashFocus } from "./guide._components/use-hash-focus";
import { RecruitmentTopicCard } from "./guide._components/RecruitmentTopicCard";

export const meta: MetaFunction = ({ location }) => {
  const title = `${GUIDE_TITLE} | 몰루로그`;
  return [
    { title },
    { name: "description", content: GUIDE_DESCRIPTION },
    ...socialMeta({ title, description: GUIDE_DESCRIPTION, pathname: location.pathname }),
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
          <RecruitmentTopicCard />
          <h2 className="mt-12 text-lg leading-snug font-semibold text-v2-fg">몰루로그 기능 둘러보기</h2>
          <GuideFlowMap stages={stages} />
          {stages.map((stage) => (
            <GuideStageSection key={stage.id} stage={stage} onSignIn={showSignIn} />
          ))}
        </div>
      </PageMain>
    </V2Page>
  );
}
