import type { SiteLanguage } from "./site-language";

const pluralRules: Partial<Record<SiteLanguage, Intl.PluralRules>> = {};

/** The plural form a number takes in a language: "one" or "other" in English, always "other" in Korean and Japanese. */
export function pluralForm(language: SiteLanguage, value: number): Intl.LDMLPluralRule {
  pluralRules[language] ??= new Intl.PluralRules(language);
  return pluralRules[language].select(value);
}

/** A number with thousands separators, which every site language writes the same way. */
export function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}
