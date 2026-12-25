import { CalculatorIcon, ListBulletIcon } from "@heroicons/react/16/solid";
import { useOutletContext } from "react-router";
import { PageAside, PageMain, PanelSheet, useV2Page } from "~/components/v2/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { EventShopPlanContext } from "~/lib/event-shop/plan-context";
import { defineMessages } from "~/lib/messages";
import { NamesUnavailableNotice } from "../students.$id._components/NamesUnavailableNotice";
import { ShopMobileResultBar } from "./ShopMobileResultBar";
import { EventShopPicker } from "./shop/EventShopPicker";
import { ShopBalanceSection, ShopFinalRewardsSection } from "./shop/ShopBalanceSection";
import { ShopBonusSection } from "./shop/ShopBonusSection";
import { ShopItemsSection } from "./shop/ShopItemsSection";
import { ShopMinigameSection } from "./shop/ShopMinigameSection";
import { ShopDataNote, ShopResultContents, ShopSignInNote } from "./shop/ShopResultPanel";
import { ShopStagesSection } from "./shop/ShopStagesSection";
import { useShopEventRoute } from "./use-shop-event-route";

const messages = defineMessages({
  ko: { result: "계산 결과", selectEvent: "이벤트 선택" },
  en: { result: "Results", selectEvent: "Select Event" },
});

export { matchesShopEventSearch } from "./shop/EventShopPicker";
export { ShopResultContents } from "./shop/ShopResultPanel";

export default function EventShopCalculator() {
  const plan = useOutletContext<EventShopPlanContext>();
  const t = messages[useSiteLanguage()];
  const { eventName, events, studentNamesUnavailable } = useShopEventRoute();
  const { stacked } = useV2Page();

  return (
    <>
      <PageMain>
        {studentNamesUnavailable ? <NamesUnavailableNotice className="mb-4" /> : null}
        <div className="flex flex-col gap-10">
          <ShopBonusSection plan={plan} />
          <ShopItemsSection plan={plan} />
          <ShopStagesSection plan={plan} />
          <ShopMinigameSection plan={plan} />
          <ShopBalanceSection plan={plan} />
          <ShopFinalRewardsSection plan={plan} />
          {/* The aside is hidden on stacked layouts, so its notes close the page instead. */}
          <div className="v2-stacked-only flex flex-col gap-2">
            {plan.signedIn ? null : <ShopSignInNote />}
            <ShopDataNote plan={plan} eventName={eventName} />
          </div>
        </div>
      </PageMain>
      <PageAside>
        <PanelSheet panelId="result" title={t.result} Icon={CalculatorIcon}>
          <ShopResultContents plan={plan} />
        </PanelSheet>
        {events.length > 1 ? (
          <PanelSheet panelId="events" title={t.selectEvent} Icon={ListBulletIcon} collapsible defaultExpanded={false}>
            <EventShopPicker events={events} currentEventUid={plan.eventUid} stacked={stacked} />
          </PanelSheet>
        ) : null}
        {plan.signedIn ? null : <ShopSignInNote />}
        <ShopDataNote plan={plan} eventName={eventName} />
      </PageAside>
      <ShopMobileResultBar plan={plan} eventPicker={events.length > 1} />
    </>
  );
}
