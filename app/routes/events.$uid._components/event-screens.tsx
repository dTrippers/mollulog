import {
  InformationCircleIcon,
  MapIcon,
  RectangleStackIcon,
  ShoppingCartIcon,
  SparklesIcon,
  Squares2X2Icon,
} from "@heroicons/react/24/outline";
import type { ScreenTabItem } from "~/components/v2/layout";
import { calendarDayDifference, entryPointLabels } from "~/domain/home-portal";
import { formatInstant, isInstantAfter, nowUtcIso, type UtcIsoString } from "~/lib/date-time";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";
import { cardFlipLocale, cardGameLocale, jankenLocale, roadPuzzleLocale, treasureHuntLocale } from "~/locales/ko";
import type { PageSimulationAvailability } from "~/models/recruitment-pages.server";
import type { EventPickerEvent } from "~/views/event-detail-english";
import type { EventShopAvailability } from "./event-shop-availability";

export type EventDetailTabKey =
  | "overview"
  | "shop"
  | "simulator"
  | "card-flip"
  | "card-game"
  | "treasure-hunt"
  | "road-puzzle"
  | "janken";

// A screen of the event detail. The other tabs show it as a tab; the overview lists it in its aside with the description.
export type EventScreen = ScreenTabItem & { key: EventDetailTabKey; description?: string };

const messages = defineMessages({
  ko: {
    overview: "개요",
    shop: "상점 계산기",
    shopDescription: "아이템 구매에 필요한 AP 계산",
    simulator: "모집 시뮬레이션",
    simulatorDescription: "픽업 모집 결과 미리 확인",
    cardFlip: cardFlipLocale.menuTitle,
    cardGame: cardGameLocale.menuTitle,
    janken: jankenLocale.menuTitle,
    treasureHunt: treasureHuntLocale.simulatorTitle,
    roadPuzzle: roadPuzzleLocale.menuTitle,
    minigameDescription: "미니게임 정보 확인과 결과 시뮬레이션",
    unavailable: "정보를 불러오지 못했어요",
    noPickup: "모집 시뮬레이션은 픽업이 있는 이벤트에서만 쓸 수 있어요.",
    unresolvedStudents: "아직 정보가 없는 픽업 학생이 있어요. 정보가 들어오면 바로 열려요.",
    noShopData: "이 이벤트에는 상점 정보가 아직 없어요. 정보가 들어오면 바로 열려요.",
    rerun: "복각",
    permanent: "상설",
    since: (date: string) => `${date}부터`,
    ended: "종료",
    startsIn: (days: number) => `${days}일 후 시작`,
    daysLeft: (days: number) => `${days}일 남음`,
    ongoing: "진행 중",
  },
  en: {
    overview: "Overview",
    shop: entryPointLabels.en.shop,
    shopDescription: "AP needed to buy event items",
    simulator: entryPointLabels.en.simulator,
    simulatorDescription: "Preview Pick-Up Recruitment results",
    cardFlip: entryPointLabels.en["card-flip"],
    cardGame: entryPointLabels.en["card-game"],
    janken: entryPointLabels.en.janken,
    treasureHunt: entryPointLabels.en["treasure-hunt"],
    roadPuzzle: entryPointLabels.en["road-puzzle"],
    minigameDescription: "Minigame details and result simulation",
    unavailable: "Couldn't load the information.",
    noPickup: "The recruitment simulator is only available for events with a Pick-Up.",
    unresolvedStudents: "Some Pick-Up students have no details yet. The simulator opens as soon as they're in.",
    noShopData: "This event has no shop data yet. The calculator opens as soon as the data is in.",
    rerun: "Rerun",
    permanent: "Recap",
    since: (date: string) => `From ${date}`,
    ended: "Ended",
    startsIn: (days: number) => `Starts in ${days} ${days === 1 ? "day" : "days"}`,
    daysLeft: (days: number) => `${days} ${days === 1 ? "day" : "days"} left`,
    ongoing: "Ongoing",
  },
});

export function getActiveEventDetailTab(pathname: string, uid: string): EventDetailTabKey | null {
  if (pathname === `/events/${uid}`) return "overview";
  if (pathname === `/events/${uid}/shop`) return "shop";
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
  activeTab,
  linkState,
  language = "ko",
}: {
  uid: string;
  simulatorAvailability: EventSimulatorAvailability;
  minigameType: string | null;
  shopAvailability: EventShopAvailability;
  activeTab: EventDetailTabKey | null;
  linkState: unknown;
  language?: SiteLanguage;
}): EventScreen[] {
  const text = messages[language];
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
      text: text.shop,
      description: text.shopDescription,
      Icon: ShoppingCartIcon,
      link: `/events/${uid}/shop`,
      disabled: shopDisabled,
      disabledReason: shopDisabledReason,
    },
    {
      key: "simulator",
      text: text.simulator,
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
      text: text.cardFlip,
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
      text: text.cardGame,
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
      text: text.janken,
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
      text: text.roadPuzzle,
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
    : labels.since(since);
  const runType = event.runType === "rerun" ? labels.rerun : event.runType === "permanent" ? labels.permanent : null;
  if (event.until && !isInstantAfter(event.until, now)) {
    return { runType, period, status: { kind: "ended", text: labels.ended } };
  }
  if (isInstantAfter(event.since, now)) {
    const days = Math.max(1, calendarDayDifference(now, event.since, timeZone));
    return { runType, period, status: { kind: "upcoming", text: labels.startsIn(days) } };
  }
  const text = event.until
    ? labels.daysLeft(Math.max(1, calendarDayDifference(now, event.until, timeZone)))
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
