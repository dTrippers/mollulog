import { NAME_UNAVAILABLE } from "~/domain/content-name";
import { type GameText, gameTextLang, gameTextValue } from "~/lib/game-text";
import type { TranslatedLanguage } from "~/lib/site-language";

/**
 * The name of a recruited student on a translated site. A student the directory does not have, including one
 * named only by name, keeps a Japanese name it already carries and is otherwise unnamed, never shown by the Korean one.
 */
export function translatedStudentName(
  studentUid: string | null | undefined,
  koreanName: string,
  names: ReadonlyMap<string, GameText | null>,
  language: TranslatedLanguage,
): { studentName: string; studentNameLanguage?: "ko" | "en" | "ja" } {
  const name = studentUid ? names.get(studentUid) : null;
  if (name) {
    const studentNameLanguage = gameTextLang(name);
    return { studentName: gameTextValue(name), ...(studentNameLanguage ? { studentNameLanguage } : {}) };
  }
  return /[぀-ヿ]/.test(koreanName)
    ? { studentName: koreanName, ...(language === "ja" ? {} : { studentNameLanguage: "ja" }) }
    : { studentName: NAME_UNAVAILABLE[language] };
}
