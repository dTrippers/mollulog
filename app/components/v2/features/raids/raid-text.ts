import type { SiteLanguage } from "~/lib/site-language";

const HANGUL = /[가-힣]/;

/**
 * The `lang` of a text that a screen shows as it was written, such as a video's title: Korean on an English page when it
 * holds Hangul, and otherwise unmarked.
 */
export function writtenTextLang(text: string | null | undefined, pageLanguage: SiteLanguage): "ko" | undefined {
  return pageLanguage !== "ko" && text && HANGUL.test(text) ? "ko" : undefined;
}
