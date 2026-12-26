import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { difficultyLabel } from "~/domain/raid-season-detail";
import { cn } from "~/lib/utils";

// Each raid difficulty keeps one color on every season screen: the dot beside its name, its bars in the distribution
// and its share in the ratio bar. Difficulties without their own color share the neutral one.
const DIFFICULTY_COLORS: Record<string, string> = {
  lunatic: "var(--v2-attr-purple)",
  torment: "var(--v2-attr-blue)",
  insane: "var(--v2-attr-yellow)",
  extreme: "var(--v2-attr-green)",
};

const FALLBACK_DIFFICULTY_COLOR = "var(--v2-attr-grey)";

export function difficultyColor(difficulty: string | null | undefined): string {
  return (difficulty && DIFFICULTY_COLORS[difficulty]) || FALLBACK_DIFFICULTY_COLOR;
}

export function DifficultyDot({
  difficulty,
  className,
}: {
  difficulty: string | null | undefined;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block size-2 shrink-0 rounded-full", className)}
      style={{ backgroundColor: difficultyColor(difficulty) }}
    />
  );
}

// The difficulty's name with its dot.
export function DifficultyName({ difficulty, className }: { difficulty: string; className?: string }) {
  const language = useSiteLanguage();
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <DifficultyDot difficulty={difficulty} />
      {difficultyLabel(difficulty, language)}
    </span>
  );
}
