import { CheckIcon, MinusIcon, PlusIcon, XMarkIcon } from "@heroicons/react/16/solid";
import { Button } from "~/components/v2/primitives/Button";
import { IconButton } from "~/components/v2/primitives/IconButton";
import { NumberInput } from "~/components/v2/primitives/NumberInput";
import { Sheet } from "~/components/v2/primitives/Sheet";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  type CardGameEvaluation,
  type CardGameFloor,
  type CardGamePlan,
  type CardGameResource,
  cardGameTotalProgress,
  isAfterFullClear,
} from "~/domain/event-shop/card-game";
import {
  addGame,
  hasFullClear,
  pressGameProgressCell,
  removeGame,
  setGameProgress,
  setSweeps,
  setSweepsDone,
  sweepsDoneOf,
  toggleGameDone,
} from "~/domain/event-shop/card-game-plan";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { cardGameMessages } from "~/locales/event-shop-messages";
import { CardGameProgressBar } from "./CardGameProgressBar";
import { CardGameResourceThumb } from "./CardGameResource";
import { CardGameShopStatus } from "./CardGameResultPanel";
import { cardGameProgressLabel } from "./card-game-labels";

// The "계획 수정" sheet: every input of the plan, with the result line under it.
export function CardGamePlanSheet({
  open,
  onClose,
  onExited,
  floors,
  plan,
  onPlanChange,
  evaluation,
  entryResource,
  shopCurrency,
}: {
  open: boolean;
  onClose: () => void;
  onExited?: () => void;
  floors: readonly CardGameFloor[];
  plan: CardGamePlan;
  onPlanChange: (plan: CardGamePlan) => void;
  evaluation: CardGameEvaluation;
  entryResource: CardGameResource;
  shopCurrency: CardGameResource | null;
}) {
  const language = useSiteLanguage();
  const messages = cardGameMessages[language];
  const t = messages.sheet;
  const planText = messages.plan;
  const total = cardGameTotalProgress(floors);
  const full = hasFullClear(floors, plan);
  return (
    <Sheet
      open={open}
      title={t.title}
      onClose={onClose}
      onExited={onExited}
      footer={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-v2-divider pt-3 text-sm">
          <span className="tabular-nums">{t.runs(evaluation.runs)}</span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <CardGameResourceThumb resource={entryResource} size="sm" name={messages.result.entryName} />
            {evaluation.entry.quantity.toLocaleString(NUMBER_LOCALES[language])}
          </span>
          {shopCurrency ? (
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <CardGameResourceThumb resource={shopCurrency} size="sm" name={messages.result.shopCurrency} />
              <CardGameShopStatus short={evaluation.shopShort} required={evaluation.shopRequired} />
            </span>
          ) : null}
        </div>
      }
    >
      <div className="flex flex-col gap-6 pb-2">
        <section aria-label={t.gamesTitle}>
          <h3 className="mb-2.5 text-[0.8125rem] font-semibold text-v2-fg-secondary">{t.gamesTitle}</h3>
          <div className="@container flex flex-col gap-1.5">
            {plan.games.map((game, index) => {
              const after = isAfterFullClear(plan.games, total, index);
              const label = planText.game(index + 1);
              const valueText = after
                ? planText.afterFullClear
                : cardGameProgressLabel(floors, total, game.progress, language);
              const descriptionId = `card-game-settled-${index}`;
              return (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: a game has no identity beyond its place in the plan
                  key={index}
                  className={cn(
                    "grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-2.5 gap-y-2 rounded-lg bg-v2-inset py-1.5 pr-1.5 pl-2.5",
                    language === "en"
                      ? "@[35rem]:grid-cols-[3.25rem_minmax(0,1fr)_9rem_auto_auto_auto]"
                      : "@[35rem]:grid-cols-[3.25rem_minmax(0,1fr)_7.5rem_auto_auto_auto]",
                  )}
                >
                  <span className="col-start-1 row-start-1 text-[0.8125rem] whitespace-nowrap text-v2-fg-secondary">
                    {label}
                  </span>
                  <div className="col-span-3 col-start-1 row-start-2 min-w-0 @[35rem]:col-span-1 @[35rem]:col-start-2 @[35rem]:row-start-1">
                    <CardGameProgressBar
                      floors={floors}
                      progress={game.progress}
                      label={t.barLabel(index + 1)}
                      valueText={valueText}
                      tone={game.done ? "done" : after ? "after" : "default"}
                      onProgressChange={(next) => onPlanChange(setGameProgress(floors, plan, index, next))}
                      onCellPress={(cell) => onPlanChange(pressGameProgressCell(floors, plan, index, cell))}
                    />
                  </div>
                  <span
                    className={cn(
                      "col-start-2 row-start-1 min-w-0 text-[0.8125rem] @[35rem]:col-start-3",
                      language === "en" && "@max-[24rem]:col-span-full @max-[24rem]:col-start-1 @max-[24rem]:row-start-3",
                      after ? "text-xs leading-tight text-v2-fg-tertiary" : "text-balance",
                    )}
                  >
                    {valueText}
                  </span>
                  <span className="col-start-4 row-start-2 inline-flex @[35rem]:col-start-4 @[35rem]:row-start-1">
                    <IconButton
                      icon={MinusIcon}
                      label={t.decrease(index + 1)}
                      disabled={game.progress <= 0}
                      onClick={() => onPlanChange(setGameProgress(floors, plan, index, game.progress - 1))}
                    />
                    <IconButton
                      icon={PlusIcon}
                      label={t.increase(index + 1)}
                      disabled={game.progress >= total}
                      onClick={() => onPlanChange(setGameProgress(floors, plan, index, game.progress + 1))}
                    />
                  </span>
                  <ToggleChip
                    pressed={game.done}
                    onPressedChange={() => onPlanChange(toggleGameDone(plan, index))}
                    className="col-start-3 row-start-1 justify-center gap-1 @[35rem]:col-start-5"
                  >
                    {game.done ? (
                      <CheckIcon className="size-3" aria-hidden="true" />
                    ) : (
                      <span className="size-3 rounded-[3px] border border-current" aria-hidden="true" />
                    )}
                    {planText.settled}
                  </ToggleChip>
                  <span className="col-start-4 row-start-1 @[35rem]:col-start-6">
                    <IconButton
                      icon={XMarkIcon}
                      label={t.removeGame(index + 1)}
                      disabled={plan.games.length <= 1}
                      onClick={() => onPlanChange(removeGame(plan, index))}
                    />
                  </span>
                  {game.done ? (
                    <span
                      id={descriptionId}
                      className="col-span-full text-xs text-v2-fg-tertiary @[35rem]:col-start-2 @[35rem]:row-start-2"
                    >
                      {t.settledDescription}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
          <Button className="mt-2" size="sm" disabled={full} onClick={() => onPlanChange(addGame(floors, plan))}>
            <PlusIcon className="size-3.5" aria-hidden="true" />
            {t.addGame}
          </Button>
        </section>
        <section aria-label={t.afterTitle}>
          <h3 className="mb-2.5 text-[0.8125rem] font-semibold text-v2-fg-secondary">{t.afterTitle}</h3>
          {full ? (
            <div className="flex flex-wrap gap-x-7 gap-y-2.5">
              <div className="flex items-center gap-2.5 text-[0.8125rem] text-v2-fg-secondary">
                <span className="whitespace-nowrap">{t.sweepCount}</span>
                <NumberInput
                  grouped
                  showMin={false}
                  showMax={false}
                  aria-label={t.sweepCount}
                  min={0}
                  value={plan.sweeps}
                  onValueChange={(next) => onPlanChange(setSweeps(plan, next))}
                  className="w-28"
                />
              </div>
              <div className="flex items-center gap-2.5 text-[0.8125rem] text-v2-fg-secondary">
                <span className="whitespace-nowrap">{t.sweepsDone}</span>
                <NumberInput
                  grouped
                  showMin={false}
                  showMax={false}
                  aria-label={t.sweepsDone}
                  min={0}
                  max={plan.sweeps}
                  value={sweepsDoneOf(plan)}
                  onValueChange={(next) => onPlanChange(setSweepsDone(plan, next))}
                  className="w-28"
                />
              </div>
            </div>
          ) : (
            <p className="text-[0.8125rem] text-v2-fg-tertiary">{t.sweepLocked}</p>
          )}
        </section>
      </div>
    </Sheet>
  );
}
