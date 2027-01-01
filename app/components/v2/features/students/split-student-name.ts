import type { SiteLanguage } from "~/lib/site-language";
import { parseVisibleNames } from "~/models/student-name";

// The main and sub names come from parseVisibleNames, the one place that knows the 1.x naming rules (for example
// "시로코*테러" reads as 시로코 with 테러). Futures does not split a student name on its own.
export function splitVisibleStudentName(name: string): { name: string; variant: string | null } {
  const [main = "", sub = null] = parseVisibleNames(name);
  return { name: main, variant: sub };
}

/** A name with its variant, in the brackets each language writes: `아루(드레스)`, `Aru (Dress)`, `アル（ドレス）`. */
export function joinStudentName(name: string, variant: string | null, language: SiteLanguage): string {
  if (!variant) return name;
  if (language === "ko") return `${name}(${variant})`;
  return language === "ja" ? `${name}（${variant}）` : `${name} (${variant})`;
}
