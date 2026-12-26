import { type GameText, gameTextLang, gameTextValue } from "~/lib/game-text";
import { gameTerms } from "~/locales";
import { pickupGroupTypeLocale } from "~/locales/ko";

/** A content title on the English site: runs of text, each marked with its own language when that is not English. */
export type ContentNameSegments = GameText[];

export type EnglishContentNameRow = {
  contentType: string;
  contentUid: string | null;
  nameI18n: { ko?: string | null; ja?: string | null; en?: string | null };
  /** The boss of a raid row. */
  raidBossUid?: string | null;
};

export type EnglishContentNameSources = {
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

export const NAME_UNAVAILABLE = "Name unavailable";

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
  return korean || text === NAME_UNAVAILABLE ? null : text.replace(/\s+/g, " ");
}

/** The pickup rows without a recruitment group carry one of these fixed Korean labels. */
function pickupLabel(koreanName: string | null | undefined): string | null {
  if (koreanName === "Premium Dash 모집") return "Premium Dash Recruitment";
  const type = Object.entries(pickupGroupTypeLocale).find(([, label]) => label === koreanName)?.[0];
  return type ? gameTerms.en.pickupGroupType[type] : null;
}

function campaignName(campaign: { category: string[]; multiplier: number }): string | null {
  const categories = campaign.category.map((category) => gameTerms.en.campaignCategory[category]);
  // A category without a label is left unnamed rather than shown by its code.
  if (categories.length === 0 || categories.some((category) => !category)) return null;
  return `${categories.join(" / ")}: ${campaign.multiplier}x Rewards`;
}

// A drill announced without its season number in the game data is numbered in the name of its row.
function drillName(drill: { season: number | null; drillType: string }, koreanName: string | null | undefined) {
  const season = drill.season ?? Number(/^(\d+)차/.exec(koreanName ?? "")?.[1] ?? Number.NaN);
  const type = gameTerms.en.drillType[drill.drillType];
  if (!type) return null;
  return Number.isNaN(season) ? `${type} Drill` : `#${season}: ${type} Drill`;
}

/** A source of game data names, read and cached on its own. */
export type EnglishContentNameSource = "timeline" | "mainStories" | "raids";

/** The source a row's English title comes from, or null for a row named without game data (`gameDataName`). */
export function englishContentNameSource(row: EnglishContentNameRow): EnglishContentNameSource | null {
  if (row.nameI18n.en?.trim()) return null;
  if (row.contentType === "raid") return "raids";
  if (!row.contentUid) return null;
  return row.contentType === "main_story" ? "mainStories" : "timeline";
}

function gameDataName(row: EnglishContentNameRow, sources: EnglishContentNameSources): ContentNameSegments | null {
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
    const name = campaign ? campaignName(campaign) : null;
    return name ? [name] : null;
  }
  if (contentType === "joint_firing_drill") {
    const drill = sources.drills.get(contentUid);
    const name = drill ? drillName(drill, row.nameI18n.ko) : null;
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
 * The title of a content row on the English site. A row of game content takes the game data's English name, else its
 * Japanese one. A row an operator typed (a broadcast, a voice-over update) keeps its Korean text, marked as Korean.
 */
export function composeEnglishContentName(
  row: EnglishContentNameRow,
  sources: EnglishContentNameSources,
): ContentNameSegments {
  const operatorEnglish = row.nameI18n.en?.trim();
  if (operatorEnglish) return [operatorEnglish];

  const fromGameData = gameDataName(row, sources);
  if (fromGameData) return fromGameData;

  if (row.contentType === "pickup") {
    const label = pickupLabel(row.nameI18n.ko);
    if (label) return [label];
  }

  const operatorEntry = row.contentType !== "raid" && !row.contentUid;
  if (operatorEntry && row.nameI18n.ko) return [{ value: row.nameI18n.ko, language: "ko" }];

  return row.nameI18n.ja ? [{ value: row.nameI18n.ja, language: "ja" }] : [NAME_UNAVAILABLE];
}
