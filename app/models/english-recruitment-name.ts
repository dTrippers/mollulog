import { NAME_UNAVAILABLE } from "~/domain/english-content-name";
import { type GameText, gameTextLang, gameTextValue } from "~/lib/game-text";

/**
 * The name of a recruited student on the English site. A student the English directory does not have, including one
 * named only by name, keeps a Japanese name it already carries and is otherwise unnamed, never shown by the Korean one.
 */
export function englishStudentName(
  studentUid: string | null | undefined,
  koreanName: string,
  names: ReadonlyMap<string, GameText | null>,
): { studentName: string; studentNameLanguage?: "ko" | "en" | "ja" } {
  const name = studentUid ? names.get(studentUid) : null;
  if (name) {
    const studentNameLanguage = gameTextLang(name);
    return { studentName: gameTextValue(name), ...(studentNameLanguage ? { studentNameLanguage } : {}) };
  }
  return /[぀-ヿ]/.test(koreanName)
    ? { studentName: koreanName, studentNameLanguage: "ja" }
    : { studentName: NAME_UNAVAILABLE };
}
