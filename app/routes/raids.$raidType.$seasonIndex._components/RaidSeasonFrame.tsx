import { createContext, type ReactNode, useContext } from "react";
import {
  MobileActionBar,
  type MobileActionLink,
  type MobileActionPanel,
  PageAside,
  PageMain,
  useV2Page,
} from "~/components/v2/layout";

export type RaidSeasonFrameValue = {
  // The season picker and the defense type switcher. The Aside shows them beside the page; stacked, Main shows them.
  seasonControls: ReactNode;
  navigation: ReactNode;
  guideLinks: ReactNode;
  hero: ReactNode;
  mobileLinks: MobileActionLink[];
};

export const RaidSeasonFrameContext = createContext<RaidSeasonFrameValue | null>(null);

// The columns every season screen shares: the season picker, the screen list, the screen's own filter panel and the
// guide links in the Aside, and the boss header above the screen in Main.
export function RaidSeasonFrame({
  filterPanel,
  mobilePanels = [],
  children,
}: {
  filterPanel?: ReactNode;
  mobilePanels?: MobileActionPanel[];
  children: ReactNode;
}) {
  const frame = useContext(RaidSeasonFrameContext);
  const { stacked } = useV2Page();
  if (!frame) {
    throw new Error("RaidSeasonFrame must render inside the raid season layout.");
  }
  return (
    <>
      <PageAside>
        {frame.seasonControls}
        {frame.navigation}
        {filterPanel}
        {frame.guideLinks}
      </PageAside>
      <PageMain>
        <div className="flex flex-col gap-v2-section-gap">
          {stacked ? frame.seasonControls : null}
          {frame.hero}
          {children}
        </div>
      </PageMain>
      <MobileActionBar links={frame.mobileLinks} panels={mobilePanels} />
    </>
  );
}
