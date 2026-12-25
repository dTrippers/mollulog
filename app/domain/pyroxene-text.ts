// The pyroxene plan's own words in the language of the screen. Saved records and the calculated timeline keep their
// Korean text, which the planner also compares; a screen translates that text where it shows it.
import type { PyroxenePickupChance, TimelineSourceType } from "~/domain/pyroxene-planner";
import { PYROXENE_SOURCE_DEFINITIONS } from "~/domain/pyroxene-sources";
import type { SiteLanguage } from "~/lib/site-language";

const ENGLISH_SOURCE_LABELS: Record<TimelineSourceType, string> = {
  event: "Recruitment Cost",
  event_reward: "Event/Story Rewards",
  raid: "Total/Grand Assault Rewards",
  buy: "Pyroxene Purchase",
  package_onetime: "Package (First Payout)",
  package_daily: "Package (Daily)",
  package_ap: "2-Week AP Pack",
  daily_mission: "Daily Tasks",
  weekly_mission: "Weekly Tasks",
  ap_charge: "AP Refill",
  tactical: "Tactical Challenge Rewards",
  attendance: "Attendance",
  other: "Other",
};

const KOREAN_SOURCE_LABELS = new Map<string, string>(
  PYROXENE_SOURCE_DEFINITIONS.map(({ type, label }) => [type, label]),
);

export function pyroxeneSourceLabelText(type: TimelineSourceType, language: SiteLanguage = "ko"): string {
  if (language === "en") return ENGLISH_SOURCE_LABELS[type] ?? type;
  return KOREAN_SOURCE_LABELS.get(type) ?? type;
}

const ENGLISH_PACKAGE_NAMES: Record<string, string> = {
  "하프 패키지": "Half Monthly Pyroxene Pack",
  "청휘석 패키지": "Monthly Pyroxene Pack",
  "AP 패키지": "2-Week AP Pack",
};

/** A package's name as records store it, without the suffix of the payout. */
export function pyroxenePackageNameText(name: string, language: SiteLanguage = "ko"): string {
  return language === "en" ? (ENGLISH_PACKAGE_NAMES[name] ?? name) : name;
}

const PACKAGE_DESCRIPTION = /^(.*) \((초회|일간)\)$/;
const PACKAGE_PAYOUTS: Record<string, string> = { 초회: "First Payout", 일간: "Daily" };

/**
 * A timeline entry's description. Only the text the planner writes itself is translated: an event name arrives in the
 * language of the page, and what the user typed stays as typed.
 */
export function pyroxeneDescriptionText(
  type: TimelineSourceType,
  description: string,
  language: SiteLanguage = "ko",
): string {
  if (language === "ko") return description;
  switch (type) {
    case "raid": {
      if (description === "대결전 10회 모집 티켓 만료") return "Grand Assault 10-Recruitment Ticket expires";
      const raid = /^(총력전|대결전) (.*)$/.exec(description);
      return raid ? `${raid[1] === "총력전" ? "Total Assault" : "Grand Assault"}: ${raid[2]}` : description;
    }
    case "daily_mission":
    case "weekly_mission":
      return description === "일일 임무" ? "Daily Tasks" : description === "주간 임무" ? "Weekly Tasks" : description;
    case "tactical":
      return description === "전술대회" ? "Tactical Challenge" : description;
    case "ap_charge":
      return description === "AP 충전" ? "AP Refill" : description;
    case "buy":
      return description === "청휘석 구매" ? "Pyroxene Purchase" : description;
    case "package_onetime":
    case "package_daily":
    case "package_ap": {
      const stored = PACKAGE_DESCRIPTION.exec(description);
      if (!stored) return pyroxenePackageNameText(description, language);
      return `${pyroxenePackageNameText(stored[1], language)} (${PACKAGE_PAYOUTS[stored[2]]})`;
    }
    case "attendance": {
      const day = /^출석 (\d+)일차$/.exec(description)?.[1];
      return day ? `Attendance Day ${day}` : description;
    }
    default:
      return description;
  }
}

export const PYROXENE_PICKUP_CHANCE_ENGLISH: Record<PyroxenePickupChance, { label: string; description: string }> = {
  average: {
    label: "Average (No Pity)",
    description: "Counts the average number of pulls at the Pick-Up rate.",
  },
  average_pity: {
    label: "Average",
    description: "Counts the average number of pulls, with the Pick-Up guaranteed at pity.",
  },
  ceil: {
    label: "Pity",
    description: "Assumes every Pick-Up student takes until pity.",
  },
};

/** The Korean server's store price, written in won. */
export function pyroxeneBuyPriceText(price: string, language: SiteLanguage = "ko"): string {
  return language === "en" ? `₩${price.replace(/원$/, "")}` : price;
}
