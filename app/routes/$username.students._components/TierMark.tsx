import { StarIcon } from "@heroicons/react/16/solid";
import { tierMeaning } from "~/components/v2/features/students/TierFace";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { cn } from "~/lib/utils";

// A current tier: a star and the number up to ★5, the exclusive weapon icon and its level after.
export function TierMark({ tier, className }: { tier: number; className?: string }) {
  const language = useSiteLanguage();
  return (
    <span className={cn("inline-flex items-center gap-0.5 font-semibold tabular-nums", className)}>
      {tier <= 5 ? (
        <StarIcon className="size-3.5 shrink-0 text-v2-star" aria-hidden="true" />
      ) : (
        <img src="/icons/exclusive_weapon.png" alt="" className="size-3.5 shrink-0" />
      )}
      <span aria-hidden="true">{tier <= 5 ? tier : tier - 5}</span>
      <span className="sr-only">{tierMeaning(tier, language)}</span>
    </span>
  );
}
