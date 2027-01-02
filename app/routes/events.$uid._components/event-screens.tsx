import {
  GiftIcon,
  InformationCircleIcon,
  MapIcon,
  RectangleStackIcon,
  ShoppingCartIcon,
  SparklesIcon,
  Squares2X2Icon,
} from "@heroicons/react/24/outline";
import type { ScreenTabItem } from "~/components/v2/layout";
import { calendarDayDifference } from "~/domain/home-portal";
import { formatInstant, isInstantAfter, nowUtcIso, type UtcIsoString } from "~/lib/date-time";
import type { SiteLanguage } from "~/lib/site-language";
import { messages as entryPointLabels } from "~/messages/home/entry-point-labels";
import { messages } from "~/messages/event-detail/event-screens";
import type { EventMissionAvailability } from "~/models/event-missions";
import type { PageSimulationAvailability } from "~/models/recruitment-pages.server";
import type { EventPickerEvent } from "~/views/event-detail-translation";
import type { EventShopAvailability } from "./event-shop-availability";

export type EventDetailTabKey =
  | "overview"
  | "shop"
  | "missions"
  | "simulator"
  | "card-flip"
  | "card-game"
  | "treasure-hunt"
  | "road-puzzle"
  | "janken";

// A screen of the event detail. The other tabs show it as a tab; the overview lists it in its aside with the description.
export type EventScreen = ScreenTabItem & { key: EventDetailTabKey; description?: string };

export function getActiveEventDetailTab(pathname: string, uid: string): EventDetailTabKey | null {
  if (pathname === `/events/${uid}`) return "overview";
  if (pathname === `/events/${uid}/shop`) return "shop";
  if (pathname === `/events/${uid}/missions`) return "missions";
  if (pathname === `/events/${uid}/recruitment-simulator`) return "simulator";
  if (pathname === `/events/${uid}/shop/card-flip`) return "card-flip";
  if (pathname === `/events/${uid}/shop/card-game`) return "card-game";
  if (pathname === `/events/${uid}/treasure-hunt`) return "treasure-hunt";
  if (pathname === `/events/${uid}/road-puzzle`) return "road-puzzle";
  if (pathname === `/events/${uid}/shop/janken`) return "janken";
  return null;
}

/** Whether the simulator runs on the page (`PageSimulationAvailability`), or that it could not be read. */
export type EventSimulatorAvailability = PageSimulationAvailability | "unavailable";

export function buildEventScreens({
  uid,
  simulatorAvailability,
  minigameType,
  shopAvailability,
  missionAvailability,
  activeTab,
  linkState,
  language = "ko",
}: {
  uid: string;
  simulatorAvailability: EventSimulatorAvailability;
  minigameType: string | null;
  shopAvailability: EventShopAvailability;
  missionAvailability: EventMissionAvailability;
  activeTab: EventDetailTabKey | null;
  linkState: unknown;
  language?: SiteLanguage;
}): EventScreen[] {
  const text = messages[language];
  const entryPoints = entryPointLabels[language];
  const shopDisabled = shopAvailability === "no-data" || shopAvailability === "unavailable";
  const shopDisabledReason = shopAvailability === "unavailable" ? text.unavailable : text.noShopData;
  const simulatorDisabledReasons: Record<Exclude<EventSimulatorAvailability, "available">, string> = {
    none: text.noPickup,
    "unresolved-students": text.unresolvedStudents,
    unavailable: text.unavailable,
  };
  const screens: EventScreen[] = [
    {
      key: "overview",
      text: text.overview,
      Icon: InformationCircleIcon,
      link: `/events/${uid}`,
    },
    {
      key: "shop",
      text: entryPoints.shop,
      description: text.shopDescription,
      Icon: ShoppingCartIcon,
      link: `/events/${uid}/shop`,
      disabled: shopDisabled,
      disabledReason: shopDisabledReason,
    },
    {
      key: "missions",
      text: text.missions,
      description: text.missionsDescription,
      Icon: GiftIcon,
      link: `/events/${uid}/missions`,
      disabled: missionAvailability !== "available",
      disabledReason: missionAvailability === "unavailable" ? text.unavailable : text.noMissionData,
    },
    {
      key: "simulator",
      text: entryPoints.simulator,
      description: text.simulatorDescription,
      Icon: SparklesIcon,
      link: `/events/${uid}/recruitment-simulator`,
      disabled: simulatorAvailability !== "available",
      disabledReason:
        simulatorAvailability === "available" ? undefined : simulatorDisabledReasons[simulatorAvailability],
    },
  ];
  if (minigameType === "card_flip") {
    screens.push({
      key: "card-flip",
      text: entryPoints["card-flip"],
      description: text.minigameDescription,
      Icon: RectangleStackIcon,
      link: `/events/${uid}/shop/card-flip`,
      disabled: shopDisabled,
      disabledReason: shopDisabledReason,
    });
  }
  if (minigameType === "card_game") {
    screens.push({
      key: "card-game",
      text: entryPoints["card-game"],
      description: text.minigameDescription,
      Icon: RectangleStackIcon,
      link: `/events/${uid}/shop/card-game`,
      disabled: shopDisabled,
      disabledReason: shopDisabledReason,
    });
  }
  if (minigameType === "janken") {
    screens.push({
      key: "janken",
      text: entryPoints.janken,
      description: text.minigameDescription,
      Icon: RectangleStackIcon,
      link: `/events/${uid}/shop/janken`,
      disabled: shopDisabled,
      disabledReason: shopDisabledReason,
    });
  }
  if (minigameType === "treasure_hunt") {
    screens.push({
      key: "treasure-hunt",
      text: text.treasureHunt,
      description: text.minigameDescription,
      Icon: Squares2X2Icon,
      link: `/events/${uid}/treasure-hunt`,
    });
  }
  if (minigameType === "road_puzzle") {
    screens.push({
      key: "road-puzzle",
      text: entryPoints["road-puzzle"],
      description: text.minigameDescription,
      Icon: MapIcon,
      link: `/events/${uid}/road-puzzle`,
    });
  }
  return screens.map((screen) => ({ ...screen, active: activeTab === screen.key, linkState }));
}

export type EventPeriod = {
  runType: string | null;
  period: string;
  status: { kind: "ended" | "upcoming" | "ongoing"; text: string };
};

// The run type, the period, and the status the header and the overview artwork show for an event.
export function describeEventPeriod(
  event: { runType: string; since: UtcIsoString; until: UtcIsoString | null },
  timeZone: string,
  language: SiteLanguage = "ko",
): EventPeriod {
  const labels = messages[language];
  const now = nowUtcIso();
  const since = formatInstant(event.since, { timeZone, format: "MM/DD" });
  const period = event.until
    ? `${since} ~ ${formatInstant(event.until, { timeZone, format: "MM/DD" })}`
    : labels.since({ date: since });
  const runType = event.runType === "rerun" ? labels.rerun : event.runType === "permanent" ? labels.permanent : null;
  if (event.until && !isInstantAfter(event.until, now)) {
    return { runType, period, status: { kind: "ended", text: labels.ended } };
  }
  if (isInstantAfter(event.since, now)) {
    const days = Math.max(1, calendarDayDifference(now, event.since, timeZone));
    return { runType, period, status: { kind: "upcoming", text: labels.startsIn({ days }) } };
  }
  const text = event.until
    ? labels.daysLeft({ days: Math.max(1, calendarDayDifference(now, event.until, timeZone)) })
    : labels.ongoing;
  return { runType, period, status: { kind: "ongoing", text } };
}

// What the event layout hands its overview: the other screens for the aside menu, the events for the selector, and the
// period the artwork shows in place of the hidden header.
export type EventLayoutContext = {
  screens: EventScreen[];
  events: EventPickerEvent[];
  period: EventPeriod;
};
