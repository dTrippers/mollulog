import { useMemo, useState } from "react";
import { CardGameGuide } from "~/components/v2/features/card-game/CardGameGuide";
import { CardGamePerkTree } from "~/components/v2/features/card-game/CardGamePerkTree";
import { CardGamePlanSheet } from "~/components/v2/features/card-game/CardGamePlanSheet";
import { CardGamePlanSummary } from "~/components/v2/features/card-game/CardGamePlanSummary";
import { CardGameResultPanel } from "~/components/v2/features/card-game/CardGameResultPanel";
import { CardGameStageTable } from "~/components/v2/features/card-game/CardGameStageTable";
import { buildCardGameGuideFacts, buildPerkMissionSummary } from "~/components/v2/features/card-game/card-game-labels";
import { PageMain } from "~/components/v2/layout";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { type CardGamePlan, type CardGameView, evaluateCardGamePlan } from "~/domain/event-shop/card-game";
import { cardGameMessages } from "~/locales/event-shop-messages";

// What the screen shows: the data, or why there is none. No data is a neutral notice; a configuration that misses a
// required value is a danger notice.
export type CardGameScreenState =
  | { status: "ready"; view: CardGameView }
  | { status: "unavailable" }
  | { status: "invalid" };

export default function CardGameScreen({
  state,
  plan,
  onPlanChange,
  shopLink,
  shopUnsettled,
}: {
  state: CardGameScreenState;
  plan: CardGamePlan;
  onPlanChange: (plan: CardGamePlan) => void;
  shopLink: string;
  shopUnsettled?: "pending" | "failed";
}) {
  const t = cardGameMessages[useSiteLanguage()];
  if (state.status === "unavailable") {
    return (
      <PageMain>
        <StatusNotice tone="neutral">{t.unavailable}</StatusNotice>
      </PageMain>
    );
  }
  if (state.status === "invalid") {
    return (
      <PageMain>
        <StatusNotice tone="danger">{t.invalid}</StatusNotice>
      </PageMain>
    );
  }
  return (
    <ReadyCardGameScreen
      view={state.view}
      plan={plan}
      onPlanChange={onPlanChange}
      shopLink={shopLink}
      shopUnsettled={shopUnsettled}
    />
  );
}

function ReadyCardGameScreen({
  view,
  plan,
  onPlanChange,
  shopLink,
  shopUnsettled,
}: {
  view: CardGameView;
  plan: CardGamePlan;
  onPlanChange: (plan: CardGamePlan) => void;
  shopLink: string;
  shopUnsettled?: "pending" | "failed";
}) {
  const language = useSiteLanguage();
  const [sheetOpen, setSheetOpen] = useState(false);
  const evaluation = useMemo(() => evaluateCardGamePlan(view, plan), [view, plan]);
  const facts = useMemo(() => buildCardGameGuideFacts(view), [view]);
  const { config } = view;

  if (!facts) {
    return (
      <PageMain>
        <StatusNotice tone="danger">{cardGameMessages[language].invalid}</StatusNotice>
      </PageMain>
    );
  }
  const entryResource = (({ quantity: _quantity, ...resource }) => resource)(config.entryCost);

  return (
    <PageMain>
      <div className="flex flex-col gap-10">
        <CardGameGuide facts={facts} entryResource={entryResource} perkResource={config.perkCostResource} />
        <div className="@container/plan">
          <div className="grid grid-cols-1 gap-8 @[47.5rem]/plan:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] @[47.5rem]/plan:items-start @[47.5rem]/plan:gap-6">
            <CardGamePlanSummary floors={config.floors} plan={plan} onEdit={() => setSheetOpen(true)} />
            <CardGameResultPanel
              view={view}
              evaluation={evaluation}
              entryResource={entryResource}
              shopLink={shopLink}
              shopUnsettled={shopUnsettled}
            />
          </div>
        </div>
        <div className="@container/rewards">
          <div className="grid grid-cols-1 gap-10 @[47.5rem]/rewards:grid-cols-2 @[47.5rem]/rewards:items-start @[47.5rem]/rewards:gap-6">
            <CardGameStageTable config={config} display={view.display} />
            <CardGamePerkTree
              perks={config.perks}
              perkCurrency={config.perkCostResource}
              missionSummary={buildPerkMissionSummary(config.missions, language)}
            />
          </div>
        </div>
      </div>
      <CardGamePlanSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        floors={config.floors}
        plan={plan}
        onPlanChange={onPlanChange}
        evaluation={evaluation}
        entryResource={entryResource}
        shopCurrency={view.shop?.currency ?? null}
      />
    </PageMain>
  );
}
