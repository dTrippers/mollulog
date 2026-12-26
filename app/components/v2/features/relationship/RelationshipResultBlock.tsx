import { CheckCircleIcon } from "@heroicons/react/16/solid";
import { HeartIcon } from "@heroicons/react/24/solid";
import { useEffect, useState } from "react";
import type { RelationshipRequiredGift, RelationshipShortfallSummary } from "~/domain/relationship-gifts";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { messages } from "~/messages/relationship/relationship-result-block";
import { Button } from "../../primitives/Button";
import { ProgressBar } from "../../primitives/ProgressBar";
import { Skeleton } from "../../primitives/Skeleton";
import { ResourceThumb } from "../resources/ResourceThumb";
import { giftReactionImageUrl } from "./RelationshipGiftTile";

const formatNumber = (value: number) => value.toLocaleString("en-US");

const CAFE_ICON_URL = "https://assets.mollulog.net/assets/images/ui/menu-cafe.webp";
const SCHEDULE_ICON_URL = "https://assets.mollulog.net/assets/images/ui/menu-schedule.webp";

function requiredGiftImageUrl(gift: RelationshipRequiredGift): string {
  if (gift.favoriteLevel != null) return giftReactionImageUrl(gift.favoriteLevel);
  return gift.type === "schedule" ? SCHEDULE_ICON_URL : CAFE_ICON_URL;
}

// The eight fixed ways to fill EXP are named in Korean in the game constants, which also key the cells.
function requiredGiftName(gift: RelationshipRequiredGift, language: SiteLanguage): string {
  if (language === "ko") return gift.name;
  if (gift.type === "cafe") return "Cafe";
  if (gift.type === "schedule") return "Lessons";
  return gift.rarity === 4 ? "3★ Gift" : "2★ Gift";
}

export type RelationshipResultState = "loading" | "error" | "ready";

// The result of the calculation: the rank the gifts reach, the EXP still missing for the target, and how many of each
// kind of gift fill that EXP. Every number rests on the EXP missing after the gifts already entered or owned.
export function RelationshipResultBlock({
  state,
  result,
  targetLevel,
  requiredGifts,
  holdMessage,
  onRetry,
}: {
  state: RelationshipResultState;
  // Null holds the calculation, such as while a rank is not entered.
  result: RelationshipShortfallSummary | null;
  targetLevel: number | null;
  requiredGifts: RelationshipRequiredGift[];
  holdMessage: string;
  onRetry: () => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const summary = result
    ? result.reached
      ? t.reachedSummary({
          rank: result.expectedLevel,
          target: targetLevel ?? 0,
          excess: formatNumber(result.excessExp),
        })
      : t.shortSummary({
          rank: result.expectedLevel,
          next:
            result.nextRankExp == null ? t.highestRank : t.nextRankSummary({ exp: formatNumber(result.nextRankExp) }),
          target: targetLevel ?? 0,
          remaining: formatNumber(result.remainingExp),
        })
    : "";
  const [liveSummary, setLiveSummary] = useState("");
  useEffect(() => {
    if (!summary) {
      setLiveSummary("");
      return;
    }
    const timer = setTimeout(() => setLiveSummary(summary), 500);
    return () => clearTimeout(timer);
  }, [summary]);

  if (state === "loading") {
    return (
      <section aria-label={t.loading} className="space-y-4 rounded-lg bg-v2-surface p-v2-block-p">
        <div className="grid grid-cols-2 gap-3">
          {[0, 1].map((column) => (
            <div key={column} className="space-y-3">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-8 w-full max-w-32" />
              <Skeleton className="h-4 w-full max-w-28" />
            </div>
          ))}
        </div>
        <Skeleton className="h-2 w-full" />
        <div className="grid grid-cols-4 gap-x-1.5 gap-y-3 @min-[40rem]:grid-cols-8">
          {Array.from({ length: 8 }, (_, slot) => `slot-${slot}`).map((key) => (
            <Skeleton key={key} className="h-16 w-full" />
          ))}
        </div>
      </section>
    );
  }

  if (state === "error") {
    return (
      <section aria-label={t.result} className="@container rounded-lg bg-v2-surface p-v2-block-p">
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-v2-fg">{t.failed}</p>
          <Button onClick={onRetry}>{t.retry}</Button>
        </div>
      </section>
    );
  }

  // A flex column, not `space-y`: the screen-reader summary at the end is out of flow, and `space-y` would still give the
  // cells above it a bottom margin, so the card would end with more space than the others.
  return (
    <section
      aria-label={t.result}
      className="@container flex flex-col gap-v2-group-gap rounded-lg bg-v2-surface p-v2-block-p"
    >
      {result ? (
        <>
          <div className="grid min-w-0 grid-cols-2 gap-3">
            <div className="min-w-0">
              <p className="text-sm text-v2-fg-secondary">{t.reachedRank}</p>
              <p className="mt-1 flex items-center gap-2 text-3xl leading-none font-bold tabular-nums text-v2-fg">
                <span role="img" aria-label={t.heart} className="inline-flex">
                  <HeartIcon aria-hidden="true" className="size-7 shrink-0 text-v2-relationship" />
                </span>
                {result.expectedLevel}
              </p>
              <p className="mt-2 text-sm tabular-nums text-v2-fg-secondary">
                {result.nextRankExp == null ? (
                  t.highestRank
                ) : (
                  <>
                    {t.beforeNextRankExp}
                    <span className="whitespace-nowrap">{formatNumber(result.nextRankExp)} EXP</span>
                    {t.afterNextRankExp}
                  </>
                )}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-sm text-v2-fg-secondary">
                {t.toTarget({ target: targetLevel === null ? "-" : String(targetLevel) })}
              </p>
              {result.reached ? (
                <>
                  <p className="mt-1 flex items-center gap-1.5 text-2xl leading-none font-semibold text-v2-success">
                    <CheckCircleIcon aria-hidden="true" className="size-6 shrink-0" />
                    {t.reached}
                  </p>
                  <p className="mt-2 text-sm tabular-nums text-v2-fg-secondary">
                    {t.excess({ exp: formatNumber(result.excessExp) })}
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-1 text-3xl leading-none font-bold tabular-nums text-v2-fg">
                    {formatNumber(result.remainingExp)}
                  </p>
                  <p className="mt-2 text-sm text-v2-fg-secondary">{t.expLeft}</p>
                </>
              )}
            </div>
          </div>
          <ProgressBar
            value={result.reached ? 1 : result.coveredExp}
            max={result.reached ? 1 : result.totalExp}
            label={t.coveredLabel}
            tone="relationship"
            className="h-2"
          />
        </>
      ) : (
        <p className="py-1 text-sm text-v2-fg-secondary">{holdMessage}</p>
      )}
      <div>
        <h2 className="text-sm font-semibold text-v2-fg">{t.requiredGifts}</h2>
        {/* The gifts do not fill the target while the calculation holds, so the cells keep a dash instead of a count. */}
        <ul
          aria-label={result ? undefined : t.onHold}
          className="mt-3 grid grid-cols-4 gap-x-1.5 gap-y-3 @min-[40rem]:grid-cols-8"
        >
          {requiredGifts.map((gift) => (
            <li
              key={gift.key}
              className={cn("grid min-w-0 justify-items-center gap-1 text-center", !result && "opacity-45")}
            >
              <ResourceThumb
                itemUid={gift.key}
                imageUrl={requiredGiftImageUrl(gift)}
                rarity={gift.rarity ?? 1}
                size="md"
              />
              <span className="text-xs text-v2-fg-secondary">
                {requiredGiftName(gift, language)}
                {gift.favoriteLevel != null ? (
                  <span className="sr-only">{t.preferenceLevel({ level: gift.favoriteLevel })}</span>
                ) : null}
              </span>
              <span className="text-sm font-semibold tabular-nums text-v2-fg">
                {result ? (
                  (gift.type === "item" ? t.giftCount : t.visitCount)({
                    count: formatNumber(result.reached ? 0 : gift.quantity),
                  })
                ) : (
                  <span aria-hidden="true">-</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {liveSummary}
      </p>
    </section>
  );
}
