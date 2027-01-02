import { ArrowRightIcon, ChevronDownIcon, ChevronUpIcon } from "@heroicons/react/16/solid";
import { type ReactNode, useId, useMemo, useState } from "react";
import { Link } from "react-router";
import { ResourceThumb } from "~/components/v2/features/resources/ResourceThumb";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { Button } from "~/components/v2/primitives/Button";
import { NumberInput } from "~/components/v2/primitives/NumberInput";
import { SectionTabs } from "~/components/v2/primitives/SectionTabs";
import { Select } from "~/components/v2/primitives/Select";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  CARD_FLIP_STRATEGIES,
  type MinigameConfig,
  type MinigamePaymentQuantityMode,
  type RewardItem,
} from "~/domain/event-shop";
import { type BoxGachaBox, groupBoxGachaBoxes } from "~/domain/event-shop/box-gacha";
import { cardGameRemaining, cardGameResourceKey, cardGameRunCounts } from "~/domain/event-shop/card-game";
import { deriveEventLocationModel, eventLocationOparts, eventLocationResourceKey } from "~/domain/event-shop/event-location";
import { gameNameLang } from "~/domain/event-shop/game-name";
import { getJankenResourceRoles } from "~/domain/event-shop/janken";
import { calculateTreasureHuntRoundEstimates } from "~/domain/event-shop/treasure-hunt";
import { calculateMinigameRewards, hasVariableMinigamePayment, resourceCountLabel } from "~/domain/event-shop/utils";
import { getRoadPuzzleRoundRows, getRoadPuzzleTotalCost } from "~/domain/road-puzzle/calculator";
import type { EventShopPlanContext } from "~/lib/event-shop/plan-context";
import type { SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import {
  boxGachaMessages,
  cardGameMessages,
  formatJankenScore,
  formatJankenTier,
  localizedMinigameDescription,
} from "~/locales/event-shop-messages";
import { messages as cardFlipMessages } from "~/messages/event-minigames/card-flip";
import { messages as eventLocationMessages } from "~/messages/event-minigames/event-location";
import { messages as jankenMessages } from "~/messages/event-minigames/janken";
import { messages as roadPuzzleMessages } from "~/messages/event-minigames/road-puzzle";
import { messages as treasureHuntMessages } from "~/messages/event-minigames/treasure-hunt";
import { messages } from "~/messages/event-shop/shop-minigame-section";
import { minigameTitle } from "./shop-model";
import { CurrencyIcon, formatCount, LabeledRow, Pill, Segmented, ShopSection, ShopSectionHeader } from "./shop-ui";

const costModeOptions = (language: SiteLanguage) =>
  (["min", "expected", "max"] as const satisfies readonly MinigamePaymentQuantityMode[]).map((value) => ({
    value,
    label: messages[language].costModes[value],
  }));

// The minigame played alongside the shop: only the values the shop plan needs, with a link to the full tab.
export function ShopMinigameSection({ plan }: { plan: EventShopPlanContext }) {
  const language = useSiteLanguage();
  const t = messages[language];
  const config = plan.minigameConfig;
  if (!config) return null;
  const type = config.minigameType;
  const tabLink =
    type === "janken"
      ? { label: t.janken, to: `/events/${plan.eventUid}/shop/janken` }
      : type === "card_game"
        ? { label: cardGameMessages[language].shopCell.detailLink, to: `/events/${plan.eventUid}/shop/card-game` }
        : type === "card_flip"
          ? { label: t.cardFlip, to: `/events/${plan.eventUid}/shop/card-flip` }
          : type === "treasure_hunt"
            ? { label: t.treasureHunt, to: `/events/${plan.eventUid}/treasure-hunt` }
            : type === "road_puzzle"
              ? { label: t.roadPuzzle, to: roadPuzzleViewerLink(plan, plan.state.minigamePlayCount) }
              : null;

  return (
    <ShopSection id="shop-minigame-title" region="minigame">
      <ShopSectionHeader
        id="shop-minigame-title"
        title={minigameTitle(type, language)}
        actions={
          tabLink ? (
            <Link
              to={tabLink.to}
              className="inline-flex items-center gap-1 text-xs font-medium text-v2-link underline decoration-transparent hover:decoration-current v2-interaction-transition"
            >
              {tabLink.label}
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </Link>
          ) : null
        }
      />
      {type === "janken" ? (
        <JankenCard plan={plan} config={config} />
      ) : type === "card_game" ? (
        <CardGameCard plan={plan} config={config} />
      ) : type === "event_location" ? (
        <EventLocationCard plan={plan} config={config} />
      ) : type === "card_flip" ? (
        <CardFlipCard plan={plan} config={config} />
      ) : type === "treasure_hunt" ? (
        <TreasureHuntCard plan={plan} config={config} />
      ) : type === "road_puzzle" ? (
        <RoadPuzzleCard plan={plan} config={config} />
      ) : type === "box_gacha" ? (
        <BoxGachaCard plan={plan} config={config} />
      ) : (
        <GenericMinigameCard plan={plan} config={config} />
      )}
    </ShopSection>
  );
}

function MinigameCard({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-3 rounded-lg bg-v2-surface p-3">{children}</div>;
}

function Stepper({
  id,
  value,
  min = 0,
  max,
  onChange,
}: {
  id: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
}) {
  return (
    <NumberInput
      id={id}
      grouped
      showMin={false}
      showMax={false}
      className="w-[7.5rem]"
      min={min}
      max={max}
      value={value}
      onValueChange={onChange}
    />
  );
}

function CostModeRow({ plan, caption }: { plan: EventShopPlanContext; caption: string }) {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    <LabeledRow label={t.costBasis}>
      <Segmented
        label={t.costBasis}
        value={plan.state.minigamePaymentQuantityMode}
        options={costModeOptions(language)}
        onChange={plan.actions.setMinigamePaymentQuantityMode}
      />
      <span className="text-xs text-v2-fg-tertiary">{caption}</span>
    </LabeledRow>
  );
}

// Completed and target rounds. The plan stores the first round to count, so "completed" is one less.
function RoundRows({ plan, idPrefix }: { plan: EventShopPlanContext; idPrefix: string }) {
  const target = plan.state.minigamePlayCount;
  const completed = Math.max(0, plan.state.minigameStartRound - 1);
  const t = messages[useSiteLanguage()];
  return (
    <>
      <LabeledRow label={t.completedRounds} htmlFor={`${idPrefix}-completed`}>
        <Stepper
          id={`${idPrefix}-completed`}
          value={completed}
          max={Math.max(0, target - 1)}
          onChange={(round) => plan.actions.setMinigameStartRound(round + 1)}
        />
      </LabeledRow>
      <LabeledRow label={t.targetRound} htmlFor={`${idPrefix}-target`}>
        <Stepper
          id={`${idPrefix}-target`}
          value={target}
          onChange={(round) => {
            plan.actions.setMinigamePlayCount(round);
            if (round === 0 || plan.state.minigameStartRound > round) {
              plan.actions.setMinigameStartRound(Math.max(1, round));
            }
          }}
        />
      </LabeledRow>
    </>
  );
}

function AmountRow({
  label,
  uid,
  type,
  imageUrl,
  name,
  amount,
  total = false,
}: {
  label: ReactNode;
  uid: string;
  type?: RewardItem["resourceType"];
  imageUrl?: string | null;
  name?: string | null;
  amount: ReactNode;
  total?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-h-[1.625rem] items-center justify-between gap-3 text-[0.8125rem]",
        total && "mt-0.5 border-t border-v2-divider pt-1.5",
      )}
    >
      <span className="flex min-w-0 items-center gap-2">{label}</span>
      <span
        className={cn(
          "flex shrink-0 items-center gap-1 tabular-nums",
          total ? "font-bold text-v2-fg" : "text-v2-fg-secondary",
        )}
      >
        <CurrencyIcon uid={uid} type={type} imageUrl={imageUrl} name={name ?? undefined} />
        {amount}
      </span>
    </div>
  );
}

function RewardThumb({ reward, large = false }: { reward: RewardItem; large?: boolean }) {
  const language = useSiteLanguage();
  return (
    <ResourceThumb
      itemUid={reward.resourceUid}
      resourceType={reward.resourceType}
      name={reward.resourceName ?? cardFlipMessages[language].resourceNameUnavailable}
      imageUrl={reward.imageUrl ?? undefined}
      rarity={reward.rarity}
      size={large ? "md" : "drop"}
      labelPlacement={large ? "corner" : "inset"}
      quantity={reward.quantity}
      tooltip
    />
  );
}

function ExpectedRewards({
  caption,
  rewards,
  limit,
  large = false,
}: {
  caption: string;
  rewards: RewardItem[];
  limit?: number;
  // Large thumbs with corner counts, on the page color, for long reward lists.
  large?: boolean;
}) {
  const language = useSiteLanguage();
  if (rewards.length === 0) return null;
  const shown = limit ? rewards.slice(0, limit) : rewards;
  const hidden = rewards.length - shown.length;
  return (
    <div>
      <p className="mb-1.5 text-xs text-v2-fg-tertiary">{caption}</p>
      <div className={cn("flex flex-wrap items-center", large ? "gap-2 rounded-md bg-v2-canvas p-2" : "gap-1")}>
        {shown.map((reward) => (
          <RewardThumb
            key={`${reward.resourceType}:${reward.resourceUid}:${reward.rarity ?? ""}`}
            reward={reward}
            large={large}
          />
        ))}
        {hidden > 0 ? (
          <span className="ml-1 text-xs text-v2-fg-tertiary">{messages[language].moreRewards({ count: hidden })}</span>
        ) : null}
      </div>
    </div>
  );
}

function JankenCard({ plan, config }: { plan: EventShopPlanContext; config: MinigameConfig }) {
  const language = useSiteLanguage();
  const t = messages[language];
  const jankenText = jankenMessages[language];
  const janken = config.janken ?? { status: "unavailable" as const };
  const goals = plan.jankenEntry.goals;
  const planned = plan.jankenPlan;
  if (planned.status === "score-input-required") {
    return <StatusNotice tone="warning">{jankenText.shopAverageMissingWarning}</StatusNotice>;
  }
  if (janken.status !== "available" || planned.status !== "available") {
    const invalid = janken.status === "invalid" || planned.status === "invalid";
    return (
      <StatusNotice tone={invalid ? "danger" : "neutral"}>
        {invalid ? jankenText.invalid : jankenText.unavailable}
      </StatusNotice>
    );
  }

  const roles = getJankenResourceRoles(
    janken,
    plan.shopResources.map(({ paymentResource }) => paymentResource.uid),
    plan.jankenStudentGrowthUid ?? null,
  );
  const rewardItems = [
    ...janken.stages.flatMap((stage) => stage.rewards),
    ...janken.scoreRewards.flatMap((tier) => tier.rewards),
  ];
  const rewardByUid = new Map<string, RewardItem>();
  for (const reward of rewardItems)
    if (!rewardByUid.has(reward.resourceUid)) rewardByUid.set(reward.resourceUid, reward);
  const nameOf = (uid: string | null, fallback: string) =>
    (uid ? rewardByUid.get(uid)?.resourceName?.replace(/\s+/g, " ").trim() : undefined) || fallback;
  const iconOf = (uid: string | null, name: string) => {
    const reward = uid ? rewardByUid.get(uid) : undefined;
    return uid ? (
      <CurrencyIcon uid={uid} type={reward?.resourceType} imageUrl={reward?.imageUrl} name={name} size="lg" />
    ) : null;
  };
  const shopName = nameOf(roles.shopUid, jankenText.shopCurrency);
  const studentName = nameOf(roles.studentUid, jankenText.studentGrowth);
  const goalPills: { key: string; title: string; icon: ReactNode; label: string }[] = [
    ...(goals.shopCurrencyMode === "linked"
      ? [
          {
            key: "shop",
            title: jankenText.shopCurrencyTarget({ shopCurrency: shopName }),
            icon: iconOf(roles.shopUid, shopName),
            label: t.shortfall,
          },
        ]
      : goals.manualShopCurrency > 0
        ? [
            {
              key: "shop",
              title: jankenText.shopCurrencyTargetAmount({ shopCurrency: shopName, amount: goals.manualShopCurrency }),
              icon: iconOf(roles.shopUid, shopName),
              label: t.amount({ count: goals.manualShopCurrency }),
            },
          ]
        : []),
    ...(goals.targetTier == null
      ? []
      : [
          {
            key: "student",
            title: jankenText.studentGoalTarget({ resource: studentName, tier: formatJankenTier(goals.targetTier, language) }),
            icon: iconOf(roles.studentUid, studentName),
            label: formatJankenTier(goals.targetTier, language),
          },
        ]),
    ...(goals.targetScore == null
      ? []
      : [
          {
            key: "score",
            title: jankenText.scoreGoalTarget({ score: formatJankenScore(goals.targetScore, language) }),
            icon: null,
            label: jankenText.scoreGoalTarget({ score: formatJankenScore(goals.targetScore, language) }),
          },
        ]),
    ...(goals.targetEquipmentTier == null
      ? []
      : [
          {
            key: "equipment",
            title: jankenText.equipmentGoalTarget({ tier: goals.targetEquipmentTier }),
            icon: iconOf(roles.equipmentUid, jankenText.equipmentGoal),
            label: `T${goals.targetEquipmentTier}`,
          },
        ]),
  ];
  const stageLabel = (stage: (typeof janken.stages)[number]) =>
    stage.stageType === "story"
      ? jankenText.storyStage({ number: stage.stageNumber })
      : stage.stageType === "normal"
        ? jankenText.normalStage({ number: stage.stageNumber })
        : jankenText.challengeStage;
  const playedStages = janken.stages.filter((stage) => (planned.stagePlays[stage.uid] ?? 0) > 0);
  const entryName = (stage: (typeof janken.stages)[number]) =>
    stage.entryCost.resourceName?.replace(/\s+/g, " ").trim() || jankenText.entryCurrency;
  const roleOrder = [roles.studentUid, roles.shopUid, roles.equipmentUid].filter((uid): uid is string => uid !== null);
  const rewards = Object.entries(planned.rewards)
    .filter(([, quantity]) => quantity > 0)
    .sort(([left], [right]) => {
      const leftRole = roleOrder.indexOf(left);
      const rightRole = roleOrder.indexOf(right);
      if (leftRole >= 0 || rightRole >= 0)
        return (leftRole < 0 ? Infinity : leftRole) - (rightRole < 0 ? Infinity : rightRole);
      return (
        rewardItems.findIndex(({ resourceUid }) => resourceUid === left) -
        rewardItems.findIndex(({ resourceUid }) => resourceUid === right)
      );
    })
    .flatMap(([uid, quantity]) => {
      const reward = rewardByUid.get(uid);
      return reward ? [{ ...reward, quantity }] : [];
    });
  const entryStage = playedStages[0] ?? janken.stages[0];

  return (
    <MinigameCard>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-0.5 text-xs text-v2-fg-tertiary">{jankenText.goal}</span>
        {goalPills.length > 0 ? (
          goalPills.map((goal) => (
            <span
              key={goal.key}
              title={goal.title}
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-full bg-v2-inset pr-2 text-xs font-semibold whitespace-nowrap text-v2-fg-secondary",
                goal.icon ? "pl-[3px]" : "pl-2",
              )}
            >
              {goal.icon}
              {goal.label}
            </span>
          ))
        ) : (
          <span className="text-xs text-v2-fg-secondary">{jankenText.shopCurrencyTarget({ shopCurrency: shopName })}</span>
        )}
      </div>
      <div className="flex flex-col gap-1">
        {playedStages.map((stage) => {
          const plays = planned.stagePlays[stage.uid] ?? 0;
          return (
            <AmountRow
              key={stage.uid}
              label={
                <>
                  <Pill tone="neutral">{stageLabel(stage)}</Pill>
                  <span className="font-semibold tabular-nums text-v2-fg">{jankenText.playCountBadge({ count: plays })}</span>
                </>
              }
              uid={stage.entryCost.resourceUid}
              name={entryName(stage)}
              amount={formatCount(stage.entryCost.quantity * plays)}
            />
          );
        })}
        {planned.entryResourceUid ? (
          <AmountRow
            total
            label={<span className="font-semibold text-v2-fg">{jankenText.entryCurrencyRequired}</span>}
            uid={planned.entryResourceUid}
            name={entryStage ? entryName(entryStage) : jankenText.entryCurrency}
            amount={formatCount(planned.entryCost)}
          />
        ) : null}
      </div>
      <ExpectedRewards caption={t.jankenRewards} rewards={rewards} large />
    </MinigameCard>
  );
}

// The card game's cell: how many settlements and sweeps the saved plan has, what the runs not yet marked settled cost,
// and the shop currency they pay. The plan itself is edited on the card game tab.
function CardGameCard({ plan, config }: { plan: EventShopPlanContext; config: MinigameConfig }) {
  const cardGameText = cardGameMessages[useSiteLanguage()];
  const t = cardGameText.shopCell;
  const cardGame = config.cardGame ?? { status: "unavailable" as const };
  const cardGameConfig = cardGame.status === "available" ? cardGame.config : null;
  const calculationPlan = plan.cardGameCalculationPlan;
  const summary = useMemo(
    () =>
      cardGameConfig && calculationPlan
        ? {
            counts: cardGameRunCounts(cardGameConfig, calculationPlan),
            remaining: cardGameRemaining(cardGameConfig, calculationPlan),
          }
        : null,
    [calculationPlan, cardGameConfig],
  );
  if (cardGame.status !== "available") {
    return (
      <StatusNotice tone={cardGame.status === "invalid" ? "danger" : "neutral"}>
        {cardGame.status === "invalid" ? cardGameText.invalid : cardGameText.unavailable}
      </StatusNotice>
    );
  }
  if (!summary) {
    return (
      <MinigameCard>
        <span className="text-xs text-v2-fg-secondary">{t.noPlan}</span>
      </MinigameCard>
    );
  }
  const { counts, remaining } = summary;
  const shopCurrency = plan.cardGameShop?.currency ?? null;
  const shopSupply = shopCurrency
    ? (remaining.rewards.find((reward) => cardGameResourceKey(reward) === cardGameResourceKey(shopCurrency))
        ?.quantity ?? 0)
    : 0;
  const { resource: entry } = remaining.entry;
  return (
    <MinigameCard>
      <div className="flex flex-col gap-0.5">
        <span className="text-[0.8125rem] font-semibold tabular-nums text-v2-fg">
          {t.summary(counts.settlements, counts.sweeps)}
        </span>
        {counts.settlementsDone + counts.sweepsDone > 0 ? (
          <span className="text-xs text-v2-fg-tertiary">{t.doneNote(counts.settlementsDone, counts.sweepsDone)}</span>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <AmountRow
          label={<span className="min-w-0 truncate text-v2-fg-secondary">{t.entryRequired}</span>}
          uid={entry.resourceUid}
          type={entry.resourceType}
          imageUrl={entry.imageUrl}
          name={entry.resourceName}
          amount={formatCount(remaining.entry.quantity)}
        />
        {shopCurrency ? (
          <AmountRow
            label={<span className="min-w-0 truncate text-v2-fg-secondary">{t.shopSupply}</span>}
            uid={shopCurrency.resourceUid}
            type={shopCurrency.resourceType}
            imageUrl={shopCurrency.imageUrl}
            name={shopCurrency.resourceName}
            amount={formatCount(shopSupply)}
          />
        ) : null}
      </div>
    </MinigameCard>
  );
}

// The event location: the run count, the event points it costs and what it gives. The shop result and the AP planner count
// the expected rewards every place pays; the oparts, the missions and the rewards for points are shown here only.
function EventLocationCard({ plan, config }: { plan: EventShopPlanContext; config: MinigameConfig }) {
  const id = useId();
  const language = useSiteLanguage();
  const t = eventLocationMessages[language];
  // The cost and the rewards stand under the same two headings as in the box gacha's card.
  const boxText = boxGachaMessages[language];
  const eventLocation = config.eventLocation ?? { status: "unavailable" as const };
  const runs = plan.state.minigamePlayCount;
  const model = useMemo(
    () => (eventLocation.status === "available" ? deriveEventLocationModel(eventLocation.config) : null),
    [eventLocation],
  );
  const oparts = useMemo(() => (model ? eventLocationOparts(model, runs) : null), [model, runs]);
  const rewards = useMemo(() => calculateMinigameRewards(config, runs), [config, runs]);
  if (eventLocation.status === "unavailable") return <StatusNotice tone="neutral">{t.unavailable}</StatusNotice>;
  if (!oparts) return <StatusNotice tone="danger">{t.invalid}</StatusNotice>;
  const cost = plan.minigamePaymentCosts?.[0];
  return (
    <MinigameCard>
      <LabeledRow label={messages[language].playCount} htmlFor={`${id}-count`}>
        <Stepper id={`${id}-count`} value={runs} onChange={plan.actions.setMinigamePlayCount} />
      </LabeledRow>
      {runs > 0 ? (
        <>
          {cost ? (
            <section>
              <h3 className="text-sm font-semibold text-v2-fg">{boxText.costLabel}</h3>
              <div className="mt-2 flex items-center gap-2">
                <ResourceThumb
                  itemUid={cost.resourceUid}
                  resourceType={cost.resourceType}
                  name={cost.resourceName ?? undefined}
                  imageUrl={cost.imageUrl ?? undefined}
                  size="drop"
                  tooltip
                />
                <span className="text-sm font-semibold tabular-nums text-v2-fg">{formatCount(cost.quantity)}</span>
              </div>
            </section>
          ) : null}
          <section>
            <h3 className="text-sm font-semibold text-v2-fg">{boxText.rewardLabel}</h3>
            <div className="mt-2">
              <ExpectedRewards caption={t.expectedRewards} rewards={rewards} />
              {oparts.length > 0 ? (
                <>
                  <p className="mt-2 mb-1.5 text-xs text-v2-fg-tertiary">{t.oparts}</p>
                  <ul className="flex flex-col gap-1">
                    {oparts.map(({ rarity, resources, quantity }) => (
                      <li key={rarity} className="flex flex-wrap items-center gap-1">
                        {resources.map((resource) => (
                          <ResourceThumb
                            key={eventLocationResourceKey(resource)}
                            itemUid={resource.resourceUid}
                            resourceType={resource.resourceType}
                            name={resource.resourceName ?? undefined}
                            imageUrl={resource.imageUrl ?? undefined}
                            rarity={resource.rarity}
                            size="drop"
                            tooltip
                          />
                        ))}
                        <span className="ml-1 text-sm font-semibold tabular-nums text-v2-fg">
                          {t.opartsTotal({ count: resourceCountLabel(quantity) })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </div>
          </section>
        </>
      ) : null}
    </MinigameCard>
  );
}

function CardFlipCard({ plan, config }: { plan: EventShopPlanContext; config: MinigameConfig }) {
  const id = useId();
  const language = useSiteLanguage();
  const t = messages[language];
  const cardFlipText = cardFlipMessages[language];
  const rewards = plan.minigameRewards ?? calculateMinigameRewards(config, plan.state.minigamePlayCount);
  const cost = plan.minigamePaymentCosts?.[0];
  return (
    <MinigameCard>
      <div className="flex flex-col gap-2">
        <LabeledRow label={t.cards} htmlFor={`${id}-count`}>
          <Stepper
            id={`${id}-count`}
            value={plan.state.minigamePlayCount}
            onChange={plan.actions.setMinigamePlayCount}
          />
        </LabeledRow>
        <LabeledRow label={t.strategy}>
          <Select
            label={cardFlipText.strategyControlLabel}
            value={plan.state.cardFlipStrategy}
            options={CARD_FLIP_STRATEGIES.map((strategy) => ({
              value: strategy,
              label: cardFlipText.strategies[strategy].shortLabel,
            }))}
            onChange={plan.actions.setCardFlipStrategy}
          />
        </LabeledRow>
      </div>
      {cost ? (
        <AmountRow
          total
          label={
            <span className="min-w-0 truncate">
              <span className="font-semibold text-v2-fg">{t.spent}</span>{" "}
              <span className="text-v2-fg-secondary" lang={gameNameLang(cost.resourceName, language)}>
                {cost.resourceName}
              </span>
            </span>
          }
          uid={cost.resourceUid}
          type={cost.resourceType}
          imageUrl={cost.imageUrl}
          name={cost.resourceName}
          amount={formatCount(cost.quantity)}
        />
      ) : null}
      {plan.state.minigamePlayCount > 0 ? (
        <ExpectedRewards caption={t.expectedRewards({ count: rewards.length })} rewards={rewards} limit={8} />
      ) : null}
    </MinigameCard>
  );
}

function TreasureHuntCard({ plan, config }: { plan: EventShopPlanContext; config: MinigameConfig }) {
  const id = useId();
  const language = useSiteLanguage();
  const t = messages[language];
  const treasureHunt = treasureHuntMessages[language];
  const calculation = plan.treasureHuntCalculation;
  const mode = plan.state.minigamePaymentQuantityMode;
  const estimates = calculateTreasureHuntRoundEstimates(calculation.rows, calculation.statsBySignature, mode);
  // Rounds with the same board and treasures cost the same per play, so consecutive ones share a row.
  const groups: { from: number; to: number; isLoop: boolean; plays: number; estimate: (typeof estimates)[number] }[] =
    [];
  for (const [index, estimate] of estimates.entries()) {
    const previous = groups.at(-1);
    const row = calculation.rows[index];
    const previousRow = index > 0 ? calculation.rows[index - 1] : undefined;
    if (previous && !estimate.isLoop && !previous.isLoop && row && previousRow?.signature === row.signature) {
      previous.to = estimate.round;
      previous.plays += estimate.multiplicity;
    } else {
      groups.push({
        from: estimate.round,
        to: estimate.round,
        isLoop: estimate.isLoop,
        plays: estimate.multiplicity,
        estimate,
      });
    }
  }
  const payment = calculation.estimate?.payment;
  const status = calculation.status;
  const cellCost = calculation.rows[0]?.config.cellCost ?? config.payment;

  return (
    <MinigameCard>
      <div className="flex flex-col gap-2">
        <RoundRows plan={plan} idPrefix={id} />
        <CostModeRow plan={plan} caption={t.treasureModes} />
      </div>
      {status === "no-data" ? (
        <StatusNotice tone="neutral">{treasureHunt.noData}</StatusNotice>
      ) : status === "incompatible" ? (
        <StatusNotice tone="warning">{treasureHunt.incompatible}</StatusNotice>
      ) : status === "round-limit" ? (
        <StatusNotice tone="warning">{treasureHunt.targetRoundLimit}</StatusNotice>
      ) : status === "failed" ? (
        <StatusNotice
          tone="danger"
          action={
            <Button size="sm" onClick={calculation.retry}>
              {treasureHunt.retry}
            </Button>
          }
        >
          {treasureHunt.failed}
        </StatusNotice>
      ) : null}
      {groups.length > 0 ? (
        <div className="flex flex-col gap-1">
          {groups.map((group) => {
            const label = group.isLoop
              ? treasureHunt.roundAfter({ round: group.from })
              : group.from === group.to
                ? t.round({ round: group.from })
                : t.rounds({ from: group.from, to: group.to });
            const perPlay = group.estimate.payment;
            return (
              <AmountRow
                key={`${group.from}:${group.isLoop}`}
                label={
                  <>
                    <Pill tone="neutral">{label}</Pill>
                    <span className="font-semibold tabular-nums text-v2-fg">{t.plays({ count: group.plays })}</span>
                  </>
                }
                uid={cellCost.resourceUid}
                type={cellCost.resourceType}
                imageUrl={cellCost.imageUrl}
                name={cellCost.resourceName}
                amount={
                  perPlay ? (
                    <>
                      <span className="text-xs text-v2-fg-tertiary">{t.perPlay}</span> {formatCount(perPlay.quantity)}
                    </>
                  ) : group.estimate.failed ? (
                    "—"
                  ) : (
                    <span className="text-xs text-v2-fg-tertiary">
                      {calculation.progress === null
                        ? treasureHunt.calculatingShort
                        : treasureHunt.progress({ percentage: calculation.progress })}
                    </span>
                  )
                }
              />
            );
          })}
          <AmountRow
            total
            label={
              <span className="min-w-0 truncate">
                <span className="font-semibold text-v2-fg">{t.needed}</span>{" "}
                <span className="text-v2-fg-secondary" lang={gameNameLang(cellCost.resourceName, language)}>
                  {cellCost.resourceName}
                </span>
              </span>
            }
            uid={cellCost.resourceUid}
            type={cellCost.resourceType}
            imageUrl={cellCost.imageUrl}
            name={cellCost.resourceName}
            amount={payment ? formatCount(payment.quantity) : "—"}
          />
        </div>
      ) : null}
    </MinigameCard>
  );
}

function RoadPuzzleCard({ plan, config }: { plan: EventShopPlanContext; config: MinigameConfig }) {
  const id = useId();
  const language = useSiteLanguage();
  const t = messages[language];
  const roadText = roadPuzzleMessages[language];
  const calculation = plan.roadPuzzleCalculation;
  const roadPuzzle = config.roadPuzzle;
  const target = plan.state.minigamePlayCount;
  const start = Math.max(1, plan.state.minigameStartRound);
  const mode = plan.state.minigamePaymentQuantityMode;
  if (!roadPuzzle) {
    return (
      <MinigameCard>
        <StatusNotice tone="neutral">{roadText.noData}</StatusNotice>
      </MinigameCard>
    );
  }
  const rows = getRoadPuzzleRoundRows(
    roadPuzzle,
    calculation.resultsByUid,
    start,
    target,
    config.payment.quantity,
  ).filter(({ selected }) => selected);
  const total =
    target >= start && target > 0 && calculation.status === "ready"
      ? getRoadPuzzleTotalCost(roadPuzzle, calculation.resultsByUid, start, target, mode, config.payment.quantity)
      : null;
  const failed = calculation.status === "failed" || (calculation.status === "ready" && total === null && target > 0);
  const payment = config.payment;
  const pending = <span className="text-xs text-v2-fg-tertiary">{roadText.calculating}</span>;

  return (
    <MinigameCard>
      <div className="flex flex-col gap-2">
        <RoundRows plan={plan} idPrefix={id} />
        <CostModeRow plan={plan} caption={t.roadModes} />
      </div>
      {failed ? (
        <StatusNotice
          tone="danger"
          action={
            <Button size="sm" onClick={calculation.retry}>
              {roadText.retry}
            </Button>
          }
        >
          {roadText.calculationFailed}
        </StatusNotice>
      ) : null}
      {rows.length > 0 ? (
        <div className="flex flex-col gap-1">
          {rows.map((row) => {
            const plays = row.isLoop ? row.loopCount : 1;
            const perPlay = row.estimate
              ? mode === "min"
                ? row.estimate.minimum
                : mode === "max"
                  ? row.estimate.maximum
                  : row.estimate.expected
              : null;
            return (
              <AmountRow
                key={row.round}
                label={
                  <>
                    <Pill tone="neutral">
                      {row.isLoop ? treasureHuntMessages[language].roundAfter({ round: row.round }) : t.round({ round: row.round })}
                    </Pill>
                    {row.isLoop ? (
                      <span className="font-semibold tabular-nums text-v2-fg">{t.plays({ count: plays })}</span>
                    ) : null}
                  </>
                }
                uid={payment.resourceUid}
                type={payment.resourceType}
                imageUrl={payment.imageUrl}
                name={payment.resourceName}
                amount={failed ? "—" : perPlay === null ? pending : formatCount(Math.round(perPlay * plays))}
              />
            );
          })}
          <AmountRow
            total
            label={
              <span className="min-w-0 truncate">
                <span className="font-semibold text-v2-fg">{t.needed}</span>{" "}
                <span className="text-v2-fg-secondary" lang={gameNameLang(payment.resourceName, language)}>
                  {payment.resourceName}
                </span>
              </span>
            }
            uid={payment.resourceUid}
            type={payment.resourceType}
            imageUrl={payment.imageUrl}
            name={payment.resourceName}
            amount={failed ? "—" : total === null ? pending : formatCount(Math.round(total))}
          />
        </div>
      ) : null}
      {roadPuzzle.rounds.every((round) => round.rewards.length === 0) ? (
        <StatusNotice tone="neutral">{roadText.rewardDataMissing}</StatusNotice>
      ) : (
        <p className="text-xs text-v2-fg-tertiary">{t.roadRewardNote}</p>
      )}
    </MinigameCard>
  );
}

function BoxGachaCard({ plan, config }: { plan: EventShopPlanContext; config: MinigameConfig }) {
  const id = useId();
  const language = useSiteLanguage();
  const boxText = boxGachaMessages[language];
  const boxGacha = config.boxGacha ?? { status: "unavailable" as const };
  const playCount = plan.state.minigamePlayCount;
  const costs = plan.minigamePaymentCosts ?? [];
  // The shop ledger adds box gacha rewards from the same calculation, so this row matches the shop result.
  const startRound = plan.state.minigameStartRound;
  const rewards = useMemo(
    () => calculateMinigameRewards(config, playCount, startRound),
    [config, playCount, startRound],
  );
  const description = localizedMinigameDescription(config.minigameType, language);
  const boxes = useMemo(() => (boxGacha.status === "available" ? groupBoxGachaBoxes(boxGacha) : null), [boxGacha]);
  return (
    <MinigameCard>
      <LabeledRow label={messages[language].playCount} htmlFor={`${id}-count`}>
        <Stepper id={`${id}-count`} value={playCount} onChange={plan.actions.setMinigamePlayCount} />
      </LabeledRow>
      {description ? <p className="text-xs text-v2-fg-tertiary">{description}</p> : null}
      {playCount > 0 && costs.length > 0 ? <BoxGachaRewardRow title={boxText.costLabel} rewards={costs} /> : null}
      {playCount > 0 && rewards.length > 0 ? <BoxGachaRewardRow title={boxText.rewardLabel} rewards={rewards} /> : null}
      {boxGacha.status === "unavailable" ? null : <BoxGachaComposition boxes={boxes} />}
    </MinigameCard>
  );
}

function BoxGachaRewardRow({ title, rewards }: { title: string; rewards: RewardItem[] }) {
  const language = useSiteLanguage();
  return (
    <div>
      <h3 className="text-sm font-semibold text-v2-fg">{title}</h3>
      <div className="mt-2 flex flex-wrap gap-1">
        {rewards.map((reward) => (
          <ResourceThumb
            key={`${reward.resourceType}:${reward.resourceUid}`}
            itemUid={reward.resourceUid}
            resourceType={reward.resourceType}
            name={reward.resourceName ?? cardFlipMessages[language].resourceNameUnavailable}
            imageUrl={reward.imageUrl ?? undefined}
            rarity={reward.rarity}
            size="tile"
            quantity={reward.quantity}
            tooltip
          />
        ))}
      </div>
    </div>
  );
}

function boxTabLabel(box: BoxGachaBox, language: SiteLanguage): string {
  const t = boxGachaMessages[language];
  return box.repeatsFrom === null ? t.roundsLabel(box.rounds) : t.repeatsFromLabel(box.repeatsFrom);
}

// One box's composition per distinct box. Collapsed by default; `boxes` is null when the source data is invalid.
function BoxGachaComposition({ boxes }: { boxes: BoxGachaBox[] | null }) {
  const bodyId = useId();
  const language = useSiteLanguage();
  const boxText = boxGachaMessages[language];
  const [expanded, setExpanded] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const tabs = useMemo(
    () => (boxes ?? []).map((box, index) => ({ id: String(index), label: boxTabLabel(box, language) })),
    [boxes, language],
  );
  const box = boxes?.[selectedIndex] ?? boxes?.[0] ?? null;
  const ChevronIcon = expanded ? ChevronUpIcon : ChevronDownIcon;
  return (
    <section>
      <h3 className="m-0 flex">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={() => setExpanded((value) => !value)}
          className={cn(
            "-mx-v2-row-x flex min-h-v2-row-min min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-md px-v2-row-x text-left hover:bg-v2-hover v2-interaction-transition",
            v2FocusRing,
          )}
        >
          <span className="text-sm font-semibold text-v2-fg">{boxText.compositionTitle}</span>
          <ChevronIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
        </button>
      </h3>
      {expanded ? (
        <div id={bodyId} className="mt-1 flex flex-col gap-3">
          {box ? (
            <>
              {tabs.length > 1 ? (
                <SectionTabs
                  label={boxText.roundTabsLabel}
                  items={tabs}
                  selectedId={String(boxes?.indexOf(box) ?? 0)}
                  onChange={(tabId) => setSelectedIndex(Number(tabId))}
                />
              ) : null}
              <dl className="flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem]">
                <div className="flex gap-1.5">
                  <dt className="text-v2-fg-secondary">{boxText.drawCostLabel}</dt>
                  <dd className="font-semibold tabular-nums text-v2-fg">{formatCount(box.drawCost.quantity)}</dd>
                </div>
                <div className="flex gap-1.5">
                  <dt className="text-v2-fg-secondary">{boxText.drawCountLabel}</dt>
                  <dd className="font-semibold tabular-nums text-v2-fg">{boxText.drawCountValue(box.drawCount)}</dd>
                </div>
                <div className="flex gap-1.5">
                  <dt className="text-v2-fg-secondary">{boxText.boxCostLabel}</dt>
                  <dd className="font-semibold tabular-nums text-v2-fg">
                    {formatCount(box.drawCost.quantity * box.drawCount)}
                  </dd>
                </div>
              </dl>
              <div className="flex flex-wrap gap-1">
                {box.rewards.map((reward) => (
                  <ResourceThumb
                    key={`${reward.resourceType}:${reward.resourceUid}:${reward.isPrize ? "prize" : "regular"}`}
                    itemUid={reward.resourceUid}
                    resourceType={reward.resourceType}
                    name={reward.resourceName ?? cardFlipMessages[language].resourceNameUnavailable}
                    imageUrl={reward.imageUrl ?? undefined}
                    rarity={reward.rarity}
                    size="tile"
                    quantity={reward.quantity}
                    tag={reward.isPrize ? boxText.prizeTag : undefined}
                    tooltip
                  />
                ))}
              </div>
            </>
          ) : (
            <StatusNotice tone="danger">{boxText.compositionInvalid}</StatusNotice>
          )}
        </div>
      ) : null}
    </section>
  );
}

function GenericMinigameCard({ plan, config }: { plan: EventShopPlanContext; config: MinigameConfig }) {
  const id = useId();
  const language = useSiteLanguage();
  const t = messages[language];
  const variable = hasVariableMinigamePayment(config);
  const costs = plan.minigamePaymentCosts ?? [];
  const description = localizedMinigameDescription(config.minigameType, language);
  return (
    <MinigameCard>
      <div className="flex flex-col gap-2">
        <LabeledRow label={config.minigameType === "dice" ? t.diceCount : t.playCount} htmlFor={`${id}-count`}>
          <Stepper
            id={`${id}-count`}
            value={plan.state.minigamePlayCount}
            onChange={(count) => {
              plan.actions.setMinigamePlayCount(count);
              if (config.minigameType === "clue_search" && (count === 0 || plan.state.minigameStartRound > count)) {
                plan.actions.setMinigameStartRound(Math.max(1, count));
              }
            }}
          />
        </LabeledRow>
        {config.minigameType === "clue_search" ? (
          <LabeledRow label={t.startRound} htmlFor={`${id}-start`}>
            <Stepper
              id={`${id}-start`}
              value={plan.state.minigameStartRound}
              min={1}
              max={plan.state.minigamePlayCount || undefined}
              onChange={plan.actions.setMinigameStartRound}
            />
          </LabeledRow>
        ) : null}
        {variable ? (
          <LabeledRow label={t.paymentBasis}>
            <Segmented
              label={t.paymentBasis}
              value={plan.state.minigamePaymentQuantityMode}
              options={costModeOptions(language)}
              onChange={plan.actions.setMinigamePaymentQuantityMode}
            />
          </LabeledRow>
        ) : null}
      </div>
      {description ? <p className="text-xs text-v2-fg-tertiary">{description}</p> : null}
      {plan.state.minigamePlayCount > 0 && costs.length > 0 ? (
        <div className="flex flex-col">
          {costs.map((cost, index) => (
            <AmountRow
              key={`${cost.resourceType}:${cost.resourceUid}`}
              total={index === 0}
              label={
                <span className="min-w-0 truncate">
                  <span className="font-semibold text-v2-fg">{t.needed}</span>{" "}
                  <span className="text-v2-fg-secondary" lang={gameNameLang(cost.resourceName, language)}>
                    {cost.resourceName}
                  </span>
                </span>
              }
              uid={cost.resourceUid}
              type={cost.resourceType}
              imageUrl={cost.imageUrl}
              name={cost.resourceName}
              amount={formatCount(cost.quantity)}
            />
          ))}
        </div>
      ) : null}
    </MinigameCard>
  );
}

function roadPuzzleViewerLink(plan: EventShopPlanContext, round: number) {
  return `/events/${plan.eventUid}/road-puzzle?round=${Math.min(7, Math.max(1, round))}&map=1`;
}
