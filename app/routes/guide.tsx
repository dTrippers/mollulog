import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { GUIDE_DESCRIPTION, GUIDE_TITLE } from "~/components/v2/layout/navigation/navigation-menu";
import { PageHeader } from "~/components/v2/layout/PageHeader";
import { PageMain } from "~/components/v2/layout/PageMain";
import { V2Page } from "~/components/v2/layout/V2Page";
import { useSignIn } from "~/contexts/SignInProvider";
import { canonicalLink, socialMeta } from "~/lib/seo";
import { GuideFlowMap } from "./guide._components/GuideFlowMap";
import { GuideStageSection } from "./guide._components/GuideStageSection";
import { getGuideStages } from "./guide._components/guide-content";

export const meta: MetaFunction = ({ location }) => {
  const title = "활용 가이드 | 몰루로그";
  return [
    { title },
    { name: "description", content: GUIDE_DESCRIPTION },
    ...socialMeta({ title, description: GUIDE_DESCRIPTION, pathname: location.pathname }),
    canonicalLink(location.pathname),
  ];
};

// The guide is public. The signed-in Sensei only changes where the record cards lead and drops the sign-in marks.
export const loader = async ({ request, context }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  return { username: sensei?.username ?? null };
};

export default function GuidePage() {
  const { username } = useLoaderData<typeof loader>();
  const { showSignIn } = useSignIn();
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
          <GuideFlowMap stages={stages} />
          {stages.map((stage) => (
            <GuideStageSection key={stage.id} stage={stage} onSignIn={showSignIn} />
          ))}
        </div>
      </PageMain>
    </V2Page>
  );
}
