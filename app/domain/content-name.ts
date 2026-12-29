import { type GameText, gameTextLang, gameTextValue } from "~/lib/game-text";
import type { SiteLanguage, TranslatedLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";
import { pickupGroupTypeLocale } from "~/locales/ko";

/** A content title on a translated site: runs of text, each marked with its own language when that is not the page's. */
export type ContentNameSegments = GameText[];

export type ContentNameRow = {
  contentType: string;
  contentUid: string | null;
  nameI18n: { ko?: string | null; ja?: string | null; en?: string | null };
  /** The boss of a raid row. */
  raidBossUid?: string | null;
};

export type ContentNameSources = {
  events: ReadonlyMap<string, GameText | null>;
  miniEvents: ReadonlyMap<string, GameText | null>;
  miniStories: ReadonlyMap<string, GameText | null>;
  mainStoryParts: ReadonlyMap<string, ContentNameSegments>;
  campaigns: ReadonlyMap<string, { category: string[]; multiplier: number }>;
  drills: ReadonlyMap<string, { season: number | null; drillType: string }>;
  raidBosses: ReadonlyMap<string, GameText | null>;
  /** The boss uid of every raid schedule, by schedule uid. */
  raidScheduleBosses: ReadonlyMap<string, string>;
};

/** Stands in for a name no source has. A Korean page reads its names with the data itself, so it never shows its own. */
export const NAME_UNAVAILABLE: Record<SiteLanguage, string> = {
  ko: "이름을 확인할 수 없음",
  en: "Name unavailable",
  ja: "名称不明",
};

export function isNameUnavailable(name: string): boolean {
  return Object.values(NAME_UNAVAILABLE).includes(name);
}

export function contentNameText(segments: ContentNameSegments): string {
  return segments.map((segment) => gameTextValue(segment)).join("");
}

/**
 * The name for a page's title and description, which cannot mark a language: null for a name that is Korean or could
 * not be read, so the page is titled without it.
 */
export function contentNameForMeta(segments: ContentNameSegments): string | null {
  const text = contentNameText(segments);
  const korean = segments.some((segment) => gameTextLang(segment) === "ko");
  return korean || isNameUnavailable(text) ? null : text.replace(/\s+/g, " ");
}

/** The pickup rows without a recruitment group carry one of these fixed Korean labels. */
function pickupLabel(koreanName: string | null | undefined, language: TranslatedLanguage): string | null {
  if (koreanName === "Premium Dash 모집") {
    return { en: "Premium Dash Recruitment", ja: "プレミアムダッシュ募集" }[language];
  }
  const type = Object.entries(pickupGroupTypeLocale).find(([, label]) => label === koreanName)?.[0];
  return type ? gameTerms[language].pickupGroupType[type] : null;
}

function campaignName(
  campaign: { category: string[]; multiplier: number },
  language: TranslatedLanguage,
): string | null {
  const categories = campaign.category.map((category) => gameTerms[language].campaignCategory[category]);
  // A category without a label is left unnamed rather than shown by its code.
  if (categories.length === 0 || categories.some((category) => !category)) return null;
  return {
    en: `${categories.join(" / ")}: ${campaign.multiplier}x Rewards`,
    ja: `${categories.join("・")} 報酬${campaign.multiplier}倍`,
  }[language];
}

// A drill announced without its season number in the game data is numbered in the name of its row.
function drillName(
  drill: { season: number | null; drillType: string },
  koreanName: string | null | undefined,
  language: TranslatedLanguage,
) {
  const season = drill.season ?? Number(/^(\d+)차/.exec(koreanName ?? "")?.[1] ?? Number.NaN);
  const type = gameTerms[language].drillType[drill.drillType];
  if (!type) return null;
  if (language === "ja") return Number.isNaN(season) ? `${type}演習` : `第${season}回 ${type}演習`;
  return Number.isNaN(season) ? `${type} Drill` : `#${season}: ${type} Drill`;
}

/** A source of game data names, read and cached on its own. */
export type ContentNameSource = "timeline" | "mainStories" | "raids";

/** The source a row's title comes from, or null for a row named without game data (`gameDataName`). */
export function contentNameSource(row: ContentNameRow, language: TranslatedLanguage): ContentNameSource | null {
  if (language === "en" && row.nameI18n.en?.trim()) return null;
  if (row.contentType === "raid") return "raids";
  if (!row.contentUid) return null;
  return row.contentType === "main_story" ? "mainStories" : "timeline";
}

function gameDataName(
  row: ContentNameRow,
  sources: ContentNameSources,
  language: TranslatedLanguage,
): ContentNameSegments | null {
  const { contentType, contentUid } = row;
  if (contentType === "raid") {
    // A row whose season the Korean server has not listed yet points to the Japanese server's schedule.
    const bossUid = row.raidBossUid ?? (contentUid ? sources.raidScheduleBosses.get(contentUid) : undefined);
    const boss = bossUid ? sources.raidBosses.get(bossUid) : null;
    return boss ? [boss] : null;
  }
  if (!contentUid) return null;
  if (contentType === "main_story") return sources.mainStoryParts.get(contentUid) ?? null;
  if (contentType === "campaign") {
    const campaign = sources.campaigns.get(contentUid);
    const name = campaign ? campaignName(campaign, language) : null;
    return name ? [name] : null;
  }
  if (contentType === "joint_firing_drill") {
    const drill = sources.drills.get(contentUid);
    const name = drill ? drillName(drill, row.nameI18n.ko, language) : null;
    return name ? [name] : null;
  }
  const names =
    contentType === "mini_event"
      ? sources.miniEvents
      : contentType === "mini_story"
        ? sources.miniStories
        : sources.events;
  const name = names.get(contentUid);
  return name ? [name] : null;
}

/**
 * The title of a content row on a translated site. A row of game content takes the game data's name, which is in
 * Japanese where the English one is missing; the English title an operator wrote goes before it. A row an operator
 * typed (a broadcast, a voice-over update) keeps its Korean text, marked as Korean.
 */
export function composeContentName(
  row: ContentNameRow,
  sources: ContentNameSources,
  language: TranslatedLanguage,
): ContentNameSegments {
  const operatorEnglish = language === "en" ? row.nameI18n.en?.trim() : null;
  if (operatorEnglish) return [operatorEnglish];

  const fromGameData = gameDataName(row, sources, language);
  if (fromGameData) return fromGameData;

  if (row.contentType === "pickup") {
    const label = pickupLabel(row.nameI18n.ko, language);
    if (label) return [label];
  }

  if (language === "ja" && row.nameI18n.ja) return [row.nameI18n.ja];

  const operatorEntry = row.contentType !== "raid" && !row.contentUid;
  if (operatorEntry && row.nameI18n.ko) return [{ value: row.nameI18n.ko, language: "ko" }];

  return row.nameI18n.ja ? [{ value: row.nameI18n.ja, language: "ja" }] : [NAME_UNAVAILABLE[language]];
}
