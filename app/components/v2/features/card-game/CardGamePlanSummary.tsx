import { CheckIcon, PencilSquareIcon } from "@heroicons/react/16/solid";
import { Button } from "~/components/v2/primitives/Button";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  type CardGameFloor,
  type CardGamePlan,
  cardGameTotalProgress,
  firstFullClearIndex,
  isAfterFullClear,
} from "~/domain/event-shop/card-game";
import { sweepsDoneOf } from "~/domain/event-shop/card-game-plan";
import { cn } from "~/lib/utils";
import { cardGameMessages } from "~/locales/event-shop-messages";
import { CardGameProgressBar } from "./CardGameProgressBar";
import { CardGameSection } from "./CardGameSection";
import { cardGameProgressLabel } from "./card-game-labels";

// S2: the plan as a read-only summary. The inputs open in the plan sheet.
export function CardGamePlanSummary({
  floors,
  plan,
  onEdit,
  editButtonRef,
}: {
  floors: readonly CardGameFloor[];
  plan: CardGamePlan;
  onEdit: () => void;
  editButtonRef?: React.Ref<HTMLButtonElement>;
}) {
  const language = useSiteLanguage();
  const t = cardGameMessages[language].plan;
  const total = cardGameTotalProgress(floors);
  const full = firstFullClearIndex(plan.games, total) >= 0;
  return (
    <CardGameSection
      title={t.title}
      trailing={
        <Button ref={editButtonRef} size="sm" onClick={onEdit}>
          <PencilSquareIcon className="size-4" aria-hidden="true" />
          {t.edit}
        </Button>
      }
    >
      <div className="@container grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3.5">
        {plan.games.map((game, index) => {
          const after = isAfterFullClear(plan.games, total, index);
          const label = t.game(index + 1);
          const valueText = after ? t.afterFullClear : cardGameProgressLabel(floors, total, game.progress, language);
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: a game has no identity beyond its place in the plan
            <div key={index} className="col-span-full grid grid-cols-subgrid items-center">
              <span className="text-[0.8125rem] whitespace-nowrap text-v2-fg-secondary">{label}</span>
              <div className="min-w-0">
                <CardGameProgressBar
                  floors={floors}
                  progress={game.progress}
                  label={label}
                  valueText={valueText}
                  tone={game.done ? "done" : after ? "after" : "default"}
                />
              </div>
              <span
                className={cn(
                  "inline-flex items-center justify-end gap-1.5 text-[0.8125rem] whitespace-nowrap",
                  // The longer English status takes more lines in its column, so the bar keeps its width.
                  language === "en" &&
                    "@max-[26rem]:max-w-20 @max-[26rem]:flex-col @max-[26rem]:items-end @max-[26rem]:gap-0.5 @max-[26rem]:text-right @max-[26rem]:text-xs @max-[26rem]:leading-tight @max-[26rem]:whitespace-normal",
                )}
              >
                {game.done ? (
                  <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-v2-success">
                    <CheckIcon className="size-3" aria-hidden="true" />
                    {t.settled}
                  </span>
                ) : null}
                <span className={cn(after ? "text-v2-fg-tertiary" : game.progress >= total ? "text-v2-fg" : undefined)}>
                  {valueText}
                </span>
              </span>
            </div>
          );
        })}
        <div className="col-span-full h-px bg-v2-divider opacity-60" aria-hidden="true" />
        <div className="col-span-full grid grid-cols-subgrid items-center">
          <span className="text-[0.8125rem] whitespace-nowrap text-v2-fg-secondary">{t.sweep}</span>
          {full ? (
            <span className="col-span-2 text-[0.9375rem] font-semibold tabular-nums">
              {t.sweepCount(plan.sweeps)}
              {sweepsDoneOf(plan) > 0 ? (
                <span className="text-[0.78125rem] font-normal text-v2-fg-tertiary">
                  {" · "}
                  {t.sweepsDone(sweepsDoneOf(plan))}
                </span>
              ) : null}
            </span>
          ) : (
            <span className="col-span-2 text-[0.8125rem] text-v2-fg-tertiary">{t.sweepLocked}</span>
          )}
        </div>
      </div>
    </CardGameSection>
  );
}
