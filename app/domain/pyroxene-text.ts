// The pyroxene plan's own words in the language of the screen. Saved records and the calculated timeline keep their
// Korean text, which the planner also compares; a screen translates that text where it shows it.
import type { PyroxenePickupChance, TimelineSourceType } from "~/domain/pyroxene-planner";
import { PYROXENE_SOURCE_DEFINITIONS } from "~/domain/pyroxene-sources";
import { isTranslatedLanguage, type SiteLanguage, type TranslatedLanguage } from "~/lib/site-language";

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

const JAPANESE_SOURCE_LABELS: Record<TimelineSourceType, string> = {
  event: "募集での消費",
  event_reward: "イベント・ストーリー報酬",
  raid: "総力戦・大決戦報酬",
  buy: "青輝石の購入",
  package_onetime: "パッケージ（初回）",
  package_daily: "パッケージ（毎日）",
  package_ap: "2weeksスタミナパッケージ",
  daily_mission: "デイリーミッション",
  weekly_mission: "ウィークリーミッション",
  ap_charge: "AP回復",
  tactical: "戦術対抗戦報酬",
  attendance: "出席",
  other: "その他",
};

const TRANSLATED_SOURCE_LABELS = { en: ENGLISH_SOURCE_LABELS, ja: JAPANESE_SOURCE_LABELS };

const KOREAN_SOURCE_LABELS = new Map<string, string>(
  PYROXENE_SOURCE_DEFINITIONS.map(({ type, label }) => [type, label]),
);

export function pyroxeneSourceLabelText(type: TimelineSourceType, language: SiteLanguage = "ko"): string {
  if (isTranslatedLanguage(language)) return TRANSLATED_SOURCE_LABELS[language][type] ?? type;
  return KOREAN_SOURCE_LABELS.get(type) ?? type;
}

type PackageName = "하프 패키지" | "청휘석 패키지" | "AP 패키지";

/** The words the planner writes into its timeline entries. */
type TimelineWords = {
  packages: Record<PackageName, string>;
  payouts: Record<"초회" | "일간", string>;
  packagePayout: (name: string, payout: string) => string;
  ticketExpiry: string;
  raids: Record<"총력전" | "대결전", string>;
  raid: (raidType: string, boss: string) => string;
  dailyMission: string;
  weeklyMission: string;
  tactical: string;
  apCharge: string;
  buy: string;
  attendanceDay: (day: string) => string;
};

const TIMELINE_WORDS: Record<TranslatedLanguage, TimelineWords> = {
  en: {
    packages: {
      "하프 패키지": "Half Monthly Pyroxene Pack",
      "청휘석 패키지": "Monthly Pyroxene Pack",
      "AP 패키지": "2-Week AP Pack",
    },
    payouts: { 초회: "First Payout", 일간: "Daily" },
    packagePayout: (name, payout) => `${name} (${payout})`,
    ticketExpiry: "Grand Assault 10-Recruitment Ticket expires",
    raids: { 총력전: "Total Assault", 대결전: "Grand Assault" },
    raid: (raidType, boss) => `${raidType}: ${boss}`,
    dailyMission: "Daily Tasks",
    weeklyMission: "Weekly Tasks",
    tactical: "Tactical Challenge",
    apCharge: "AP Refill",
    buy: "Pyroxene Purchase",
    attendanceDay: (day) => `Attendance Day ${day}`,
  },
  ja: {
    packages: {
      "하프 패키지": "マンスリーパッケージ（ハーフ）",
      "청휘석 패키지": "マンスリーパッケージ",
      "AP 패키지": "2weeksスタミナパッケージ",
    },
    payouts: { 초회: "初回", 일간: "毎日" },
    packagePayout: (name, payout) => `${name}・${payout}`,
    ticketExpiry: "大決戦の10回募集チケットの期限切れ",
    raids: { 총력전: "総力戦", 대결전: "大決戦" },
    raid: (raidType, boss) => `${raidType} ${boss}`,
    dailyMission: "デイリーミッション",
    weeklyMission: "ウィークリーミッション",
    tactical: "戦術対抗戦",
    apCharge: "AP回復",
    buy: "青輝石の購入",
    attendanceDay: (day) => `出席${day}日目`,
  },
};

/** A package's name as records store it, without the suffix of the payout. */
export function pyroxenePackageNameText(name: string, language: SiteLanguage = "ko"): string {
  if (!isTranslatedLanguage(language)) return name;
  return (TIMELINE_WORDS[language].packages as Partial<Record<string, string>>)[name] ?? name;
}

const PACKAGE_DESCRIPTION = /^(.*) \((초회|일간)\)$/;

/**
 * A timeline entry's description. Only the text the planner writes itself is translated: an event name arrives in the
 * language of the page, and what the user typed stays as typed.
 */
export function pyroxeneDescriptionText(
  type: TimelineSourceType,
  description: string,
  language: SiteLanguage = "ko",
): string {
  if (!isTranslatedLanguage(language)) return description;
  const words = TIMELINE_WORDS[language];
  switch (type) {
    case "raid": {
      if (description === "대결전 10회 모집 티켓 만료") return words.ticketExpiry;
      const raid = /^(총력전|대결전) (.*)$/.exec(description);
      return raid ? words.raid(words.raids[raid[1] as keyof TimelineWords["raids"]], raid[2]) : description;
    }
    case "daily_mission":
    case "weekly_mission":
      if (description === "일일 임무") return words.dailyMission;
      return description === "주간 임무" ? words.weeklyMission : description;
    case "tactical":
      return description === "전술대회" ? words.tactical : description;
    case "ap_charge":
      return description === "AP 충전" ? words.apCharge : description;
    case "buy":
      return description === "청휘석 구매" ? words.buy : description;
    case "package_onetime":
    case "package_daily":
    case "package_ap": {
      const stored = PACKAGE_DESCRIPTION.exec(description);
      if (!stored) return pyroxenePackageNameText(description, language);
      const payout = words.payouts[stored[2] as keyof TimelineWords["payouts"]];
      return words.packagePayout(pyroxenePackageNameText(stored[1], language), payout);
    }
    case "attendance": {
      const day = /^출석 (\d+)일차$/.exec(description)?.[1];
      return day ? words.attendanceDay(day) : description;
    }
    default:
      return description;
  }
}

export const PYROXENE_PICKUP_CHANCE_TEXT: Record<
  TranslatedLanguage,
  Record<PyroxenePickupChance, { label: string; description: string }>
> = {
  en: {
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
  },
  ja: {
    average: { label: "平均（天井未考慮）", description: "ピックアップ確率での平均募集回数で計算します。" },
    average_pity: {
      label: "平均",
      description: "天井でピックアップ生徒が確定することを含めた平均募集回数で計算します。",
    },
    ceil: { label: "天井", description: "すべてのピックアップ生徒を天井まで募集すると仮定します。" },
  },
};

/** The Global version's store price in Korea, written in won. */
export function pyroxeneBuyPriceText(price: string, language: SiteLanguage = "ko"): string {
  return isTranslatedLanguage(language) ? `₩${price.replace(/원$/, "")}` : price;
}
