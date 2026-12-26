import type { SiteLanguage } from "~/lib/site-language";
import { messages as futuresMessages } from "~/messages/futures/futures";
import type { EventType, RaidType } from "~/models/content.d";

export type FilterChipOption = {
  label: string;
  types: (EventType | RaidType)[];
};

// Event chips toggle a group of types together, as in the 1.x filter panel.
export function eventFilterOptions(language: SiteLanguage): FilterChipOption[] {
  const t = futuresMessages[language];
  return [
    { label: t.mainEvents, types: ["event", "immortal_event", "fes", "collab"] },
    { label: t.miniEvents, types: ["mini_event"] },
    { label: t.stories, types: ["main_story", "mini_story", "ko_voice"] },
    { label: t.campaigns, types: ["campaign"] },
    { label: t.jointFiringDrill, types: ["joint_firing_drill"] },
    { label: t.pickupRecruitment, types: ["pickup"] },
    { label: t.livestreams, types: ["live"] },
  ];
}

export function raidFilterOptions(language: SiteLanguage): FilterChipOption[] {
  const t = futuresMessages[language];
  return [
    { label: t.totalAssault, types: ["total_assault"] },
    { label: t.grandAssault, types: ["elimination"] },
    { label: t.finalRestriction, types: ["unlimit"] },
    { label: t.alliedOperation, types: ["allied"] },
  ];
}
