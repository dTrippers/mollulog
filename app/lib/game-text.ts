import type { Language } from "~/graphql/graphql";
import { isTranslatedLanguage, type SiteLanguage, type TranslatedLanguage } from "~/lib/site-language";

/** The languages game data can have a text in. */
export type GameTextLanguage = "ko" | "en" | "ja";

/** The languages a translated page reads a localized field of BAQL in, the most wanted first. */
export const GAME_TEXT_LANGUAGES: Readonly<Record<TranslatedLanguage, Language[]>> = {
  en: ["en" as Language, "ja" as Language],
  ja: ["ja" as Language],
};

/** The variables of a query that reads the Korean fields for the Korean page and the localized ones for the others. */
export function localizedFieldVariables(language: SiteLanguage): { translated: boolean; languages: Language[] } {
  return isTranslatedLanguage(language)
    ? { translated: true, languages: GAME_TEXT_LANGUAGES[language] }
    : { translated: false, languages: [] };
}

/**
 * A text of the game data on a screen. A plain string is in the language of the page. A text that is shown in another
 * language because the page's own is missing carries that language, so the screen can mark it with `lang`.
 */
export type GameText = string | { value: string; language: GameTextLanguage };

/** Reads a localized field of BAQL for a page. A text that is missing in every requested language is null. */
export function toGameText(
  text: { value: string; language: GameTextLanguage } | null | undefined,
  pageLanguage: SiteLanguage,
): GameText | null {
  const value = text?.value.trim();
  if (!text || !value) return null;
  return text.language === pageLanguage ? value : { value, language: text.language };
}

export function gameTextValue(text: GameText): string;
export function gameTextValue(text: GameText | null): string | null;
export function gameTextValue(text: GameText | null): string | null {
  return text === null || typeof text === "string" ? text : text.value;
}

/** The `lang` attribute of a text, or undefined for a text in the language of the page. */
export function gameTextLang(text: GameText | null | undefined): GameTextLanguage | undefined {
  return text && typeof text !== "string" ? text.language : undefined;
}
