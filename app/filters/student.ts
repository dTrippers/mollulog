import hangul from "hangul-js";
import type { SiteLanguage } from "~/lib/site-language";

const { search } = hangul;

function matches(name: string, keyword: string, language: SiteLanguage): boolean {
  if (language === "ko") return search(name, keyword) >= 0;
  // NFKC makes full-width brackets and half-width katakana equal to their usual forms.
  const normalize = (text: string) => text.normalize("NFKC").toLowerCase();
  return normalize(name).includes(normalize(keyword));
}

export function filterStudentByName<T extends { name: string; altNames?: string[] }>(
  keyword: string,
  students: T[],
  count?: number,
  language: SiteLanguage = "ko",
): T[] {
  let currentCount = 0;
  return students.filter((student) => {
    if (currentCount >= (count ?? Number.POSITIVE_INFINITY)) {
      return false;
    }

    const matched = [student.name, ...(student.altNames ?? [])].some((name) => matches(name, keyword, language));
    if (matched) {
      currentCount++;
    }
    return matched;
  });
}
