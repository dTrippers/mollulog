import type { AllStudentsFavoriteItems } from "~/models/resource";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../../layout/styles";
import { ResourceThumb } from "../resources/ResourceThumb";

const formatNumber = (value: number) => value.toLocaleString("en-US");

const messages = defineMessages({
  ko: {
    label: (name: string, rarity: number) => `${name}, 희귀도 ${rarity}`,
    quantities: (required: number, owned: number) => `, 필요 ${required}, 보유 ${owned}`,
    shortSuffix: ", 부족",
    required: "필요",
    owned: "보유",
    short: "부족",
  },
  en: {
    label: (name: string, rarity: number) => `${name}, rarity ${rarity}`,
    quantities: (required: number, owned: number) => `, need ${required}, own ${owned}`,
    shortSuffix: ", short",
    required: "Need",
    owned: "Own",
    short: "Short",
  },
});

// The gifts to choose from. A signed-in user also sees, under each gift, what every student's plan needs and what they
// own, with 부족 where the plans need more than they own.
export function RelationshipGiftList({
  items,
  activeItemUid,
  requiredQuantities,
  ownedQuantities,
  onSelect,
  className,
}: {
  items: AllStudentsFavoriteItems[];
  activeItemUid: string | null;
  requiredQuantities: Record<string, number>;
  ownedQuantities: Record<string, number> | null;
  onSelect: (itemUid: string) => void;
  className?: string;
}) {
  const t = messages[useSiteLanguage()];
  return (
    <ul className={cn("grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-x-1 gap-y-2", className)}>
      {items.map((item) => {
        const required = requiredQuantities[item.itemUid] ?? 0;
        const owned = ownedQuantities?.[item.itemUid] ?? 0;
        const insufficient = ownedQuantities !== null && owned < required;
        const selected = item.itemUid === activeItemUid;
        return (
          <li key={item.itemUid} className="min-w-0">
            <button
              type="button"
              aria-pressed={selected}
              aria-label={`${t.label(item.itemName, item.itemRarity)}${
                ownedQuantities !== null ? `${t.quantities(required, owned)}${insufficient ? t.shortSuffix : ""}` : ""
              }`}
              title={item.itemName}
              lang={item.itemNameLanguage}
              onClick={() => onSelect(item.itemUid)}
              className={cn(
                "flex w-full min-w-0 cursor-pointer flex-col items-center gap-1 rounded-md px-0.5 py-1.5 text-center v2-interaction-transition",
                selected ? "bg-v2-inset" : "hover:bg-v2-hover",
                v2FocusRing,
              )}
            >
              <ResourceThumb itemUid={item.itemUid} rarity={item.itemRarity} size="lg" />
              {ownedQuantities !== null ? (
                <span className="grid w-full min-w-0 gap-0.5 text-xs leading-tight tabular-nums text-v2-fg-secondary">
                  <span className="flex min-w-0 items-baseline justify-between gap-x-1">
                    <span>{t.required}</span>
                    <span className="min-w-0 text-right [overflow-wrap:anywhere]">{formatNumber(required)}</span>
                  </span>
                  <span className="flex min-w-0 items-baseline justify-between gap-x-1">
                    <span>{t.owned}</span>
                    <span
                      className={cn("min-w-0 text-right [overflow-wrap:anywhere]", insufficient && "text-v2-danger")}
                    >
                      {formatNumber(owned)}
                    </span>
                  </span>
                  {insufficient ? <span className="text-center font-semibold text-v2-danger">{t.short}</span> : null}
                </span>
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
