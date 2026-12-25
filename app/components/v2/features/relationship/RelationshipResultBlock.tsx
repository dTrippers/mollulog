import { CheckCircleIcon } from "@heroicons/react/16/solid";
import { HeartIcon } from "@heroicons/react/24/solid";
import { useEffect, useState } from "react";
import type { RelationshipRequiredGift, RelationshipShortfallSummary } from "~/domain/relationship-gifts";
import { cn } from "~/lib/utils";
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
  const summary = result
    ? result.reached
      ? `도달 랭크 ${result.expectedLevel}, 목표 ${targetLevel}랭크 도달 완료, ${formatNumber(result.excessExp)} EXP 초과`
      : `도달 랭크 ${result.expectedLevel}, ${
          result.nextRankExp == null ? "최고 랭크" : `다음 랭크까지 ${formatNumber(result.nextRankExp)} EXP`
        }, 목표 ${targetLevel}랭크까지 ${formatNumber(result.remainingExp)} EXP 남음`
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
      <section aria-label="계산 결과 불러오는 중" className="space-y-4 rounded-lg bg-v2-surface p-v2-block-p">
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
      <section aria-label="계산 결과" className="@container rounded-lg bg-v2-surface p-v2-block-p">
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-v2-fg">선물 정보를 불러오지 못해 계산할 수 없어요.</p>
          <Button onClick={onRetry}>다시 시도</Button>
        </div>
      </section>
    );
  }

  // A flex column, not `space-y`: the screen-reader summary at the end is out of flow, and `space-y` would still give the
  // cells above it a bottom margin, so the card would end with more space than the others.
  return (
    <section
      aria-label="계산 결과"
      className="@container flex flex-col gap-v2-group-gap rounded-lg bg-v2-surface p-v2-block-p"
    >
      {result ? (
        <>
          <div className="grid min-w-0 grid-cols-2 gap-3">
            <div className="min-w-0">
              <p className="text-sm text-v2-fg-secondary">도달 랭크</p>
              <p className="mt-1 flex items-center gap-2 text-3xl leading-none font-bold tabular-nums text-v2-fg">
                <span role="img" aria-label="인연 하트" className="inline-flex">
                  <HeartIcon aria-hidden="true" className="size-7 shrink-0 text-v2-relationship" />
                </span>
                {result.expectedLevel}
              </p>
              <p className="mt-2 text-sm tabular-nums text-v2-fg-secondary">
                {result.nextRankExp == null ? (
                  "최고 랭크"
                ) : (
                  <>
                    다음 랭크까지 <span className="whitespace-nowrap">{formatNumber(result.nextRankExp)} EXP</span>
                  </>
                )}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-sm text-v2-fg-secondary">목표 {targetLevel}랭크까지</p>
              {result.reached ? (
                <>
                  <p className="mt-1 flex items-center gap-1.5 text-2xl leading-none font-semibold text-v2-success">
                    <CheckCircleIcon aria-hidden="true" className="size-6 shrink-0" />
                    도달 완료
                  </p>
                  <p className="mt-2 text-sm tabular-nums text-v2-fg-secondary">
                    {formatNumber(result.excessExp)} EXP 초과
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-1 text-3xl leading-none font-bold tabular-nums text-v2-fg">
                    {formatNumber(result.remainingExp)}
                  </p>
                  <p className="mt-2 text-sm text-v2-fg-secondary">EXP 남음</p>
                </>
              )}
            </div>
          </div>
          <ProgressBar
            value={result.reached ? 1 : result.coveredExp}
            max={result.reached ? 1 : result.totalExp}
            label="선물로 채운 EXP"
            tone="relationship"
            className="h-2"
          />
        </>
      ) : (
        <p className="py-1 text-sm text-v2-fg-secondary">{holdMessage}</p>
      )}
      <div>
        <h2 className="text-sm font-semibold text-v2-fg">필요 선물</h2>
        {/* The gifts do not fill the target while the calculation holds, so the cells keep a dash instead of a count. */}
        <ul
          aria-label={result ? undefined : "계산 보류"}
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
                {gift.name}
                {gift.favoriteLevel != null ? <span className="sr-only"> 선호 {gift.favoriteLevel}단계</span> : null}
              </span>
              <span className="text-sm font-semibold tabular-nums text-v2-fg">
                {result ? (
                  `${formatNumber(result.reached ? 0 : gift.quantity)}${gift.type === "item" ? "개" : "번"}`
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
