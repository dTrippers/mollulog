import { type ReactNode, useId } from "react";
import type { StudentFavoriteGift } from "~/domain/relationship-gifts";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import type { NumberInputFlowNavigationInputProps } from "../../primitives/use-number-input-flow-navigation";
import { ResourceThumb } from "../resources/ResourceThumb";
import { GiftPlanBreakdownTrigger, type GiftPlanBreakdownEntry } from "./GiftPlanBreakdown";
import { RelationshipNumberInput } from "./RelationshipNumberInput";

const formatNumber = (value: number) => value.toLocaleString("en-US");

export function giftReactionImageUrl(favoriteLevel: number): string {
  return `https://assets.mollulog.net/assets/images/ui/gift-reaction-${favoriteLevel}.png`;
}

const messages = defineMessages({
  ko: {
    preferenceLevel: (level: number) => `선호 ${level}단계`,
    target: "목표",
    quantityLabel: (name: string) => `${name} 수량`,
    used: "사용",
    owned: "보유",
    otherStudents: "다른 학생",
    required: "필요",
    short: " 부족",
  },
  en: {
    preferenceLevel: (level: number) => `Gift reaction level ${level}`,
    target: "Plan",
    quantityLabel: (name: string) => `Quantity of ${name}`,
    used: "Used",
    owned: "Own",
    otherStudents: "Others",
    required: "Need",
    short: " (short)",
  },
});

function TileRow({ label, children, dimmed = false }: { label: ReactNode; children: ReactNode; dimmed?: boolean }) {
  return (
    <div className={cn("flex min-w-0 items-baseline justify-between gap-1", dimmed && "opacity-45")}>
      <dt className="shrink-0 text-v2-fg-secondary">{label}</dt>
      <dd className="min-w-0 text-right font-medium tabular-nums text-v2-fg [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

// One gift of the calculator: its image on the rarity color with the reaction level at the corner, the target quantity
// to enter, and what the gift gives, what every student's plan needs, and what the user owns.
export function RelationshipGiftTile({
  gift,
  quantity = 0,
  ownedMode = false,
  excludeOtherStudents = false,
  requiredQuantity = 0,
  ownedQuantity = 0,
  allocatedQuantity = 0,
  breakdown = [],
  showQuantityComparison = true,
  inputProps,
  disabled = false,
  onQuantityChange,
}: {
  gift: StudentFavoriteGift;
  quantity?: number;
  // The gifts the user owns are given as they are, so the quantity is shown as used instead of entered.
  ownedMode?: boolean;
  excludeOtherStudents?: boolean;
  requiredQuantity?: number;
  ownedQuantity?: number;
  allocatedQuantity?: number;
  breakdown?: GiftPlanBreakdownEntry[];
  // Only a signed-in user has plans and an inventory to compare.
  showQuantityComparison?: boolean;
  inputProps?: NumberInputFlowNavigationInputProps;
  disabled?: boolean;
  onQuantityChange?: (quantity: number) => void;
}) {
  const t = messages[useSiteLanguage()];
  const quantityInputId = useId();
  const insufficient = requiredQuantity > ownedQuantity;
  const unneeded = requiredQuantity === 0;

  return (
    <div className="flex min-w-0 flex-col items-center gap-1">
      <span className="relative inline-flex">
        <ResourceThumb
          itemUid={gift.item.uid}
          name={gift.item.name}
          nameLanguage={gift.item.nameLanguage}
          rarity={gift.item.rarity}
          size="xl"
          nameTooltip
        />
        <img
          src={giftReactionImageUrl(gift.favoriteLevel)}
          alt={t.preferenceLevel(gift.favoriteLevel)}
          loading="lazy"
          className="pointer-events-none absolute -right-1.5 -bottom-1 size-6 object-contain"
        />
      </span>
      <div className="mt-1 grid w-full min-w-0 max-w-20 gap-0.5 text-xs">
        {ownedMode ? null : (
          <div className="grid gap-0.5">
            <label htmlFor={quantityInputId} className="text-v2-fg-secondary">
              {t.target}
            </label>
            <RelationshipNumberInput
              {...inputProps}
              id={quantityInputId}
              minValue={0}
              value={quantity}
              disabled={disabled}
              aria-label={t.quantityLabel(gift.item.name)}
              onChange={(next) => onQuantityChange?.(next ?? 0)}
            />
          </div>
        )}
        <dl className="grid gap-0.5">
          <TileRow label="EXP">{formatNumber(gift.exp)}</TileRow>
          {ownedMode ? (
            <>
              <TileRow label={t.used}>{formatNumber(quantity)}</TileRow>
              {excludeOtherStudents ? (
                <>
                  <TileRow label={t.owned}>{formatNumber(ownedQuantity)}</TileRow>
                  <TileRow label={t.otherStudents}>{formatNumber(allocatedQuantity)}</TileRow>
                </>
              ) : null}
            </>
          ) : showQuantityComparison ? (
            <>
              <TileRow
                dimmed={unneeded}
                label={<GiftPlanBreakdownTrigger breakdown={breakdown}>{t.required}</GiftPlanBreakdownTrigger>}
              >
                {formatNumber(requiredQuantity)}
              </TileRow>
              <TileRow dimmed={unneeded} label={t.owned}>
                <span className={cn(insufficient && "text-v2-danger")}>
                  {formatNumber(ownedQuantity)}
                  {insufficient ? <span className="sr-only">{t.short}</span> : null}
                </span>
              </TileRow>
            </>
          ) : null}
        </dl>
      </div>
    </div>
  );
}
