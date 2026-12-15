import { difficultyLocale } from "~/locales/ko";

export function formatDifficulty(difficulty: string): string {
  return difficultyLocale[difficulty as keyof typeof difficultyLocale] ?? difficulty;
}
