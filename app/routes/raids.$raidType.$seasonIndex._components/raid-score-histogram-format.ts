import type { SiteLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";

export function formatDifficulty(difficulty: string, language: SiteLanguage = "ko"): string {
  const labels = gameTerms[language].difficulty;
  return labels[difficulty as keyof typeof labels] ?? difficulty;
}
