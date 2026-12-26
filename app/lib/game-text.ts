import type { SiteLanguage } from "~/lib/site-language";

/** The languages game data can have a text in. */
export type GameTextLanguage = "ko" | "en" | "ja";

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
