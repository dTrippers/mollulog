import { type FocusEvent, forwardRef, type KeyboardEvent, useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { ResourceTypeEnum } from "~/graphql/graphql";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { NumberInput } from "../../primitives/NumberInput";
import type { NumberInputFlowNavigationInputProps } from "../../primitives/use-number-input-flow-navigation";
import { NeedCompositionBar, type NeedCompositionSegment } from "./NeedCompositionBar";
import { ResourceThumb, resourceThumbImageSrc } from "./ResourceThumb";

/** The largest quantity the inventory stores (PostgreSQL integer). */
export const INVENTORY_QUANTITY_MAX = 2_147_483_647;

const messages = defineMessages({
  ko: {
    shortageSuffix: "개 부족",
    surplusSuffix: "개 여유",
    required: "필요",
    owned: "보유",
    quantityLabel: (name: string) => `${name} 보유 수량`,
  },
  en: {
    shortageSuffix: " short",
    surplusSuffix: " spare",
    required: "Need",
    owned: "Owned",
    quantityLabel: (name: string) => `Owned quantity of ${name}`,
  },
});

export function formatInventoryCount(value: number, language: SiteLanguage = "ko"): string {
  return value.toLocaleString(NUMBER_LOCALES[language]);
}

/** Digits typed into a quantity field, clamped to the stored range. Empty is 0, as the field shows after it is left. */
export function parseInventoryQuantity(text: string): { value: number; digits: string } {
  const digits = text.replace(/\D/g, "");
  if (digits === "") {
    return { value: 0, digits };
  }
  const value = Math.min(INVENTORY_QUANTITY_MAX, Number(digits));
  return { value, digits: String(value) };
}

export type InventoryTileResult = { tone: "shortage" | "surplus"; amount: number };

export type InventoryTileMetrics = {
  required: number | null;
  result: InventoryTileResult | null;
  segments: NeedCompositionSegment[] | null;
};

export type InventoryTileProps = {
  inventoryUid: string;
  itemUid: string;
  resourceType: ResourceTypeEnum;
  name: string;
  /** Set when the name is not in the language of the page. */
  nameLanguage?: GameTextLanguage;
  rarity: number;
  /** T{n} on blueprints and blueprint choice boxes, 만능 on universal blueprints. */
  badge?: string | null;
  /**
   * The 필요 line, the 부족·여유 line, and the bar. Null for an item outside the current view inside a 4-grade group or
   * tier row: it keeps its place with its icon, badge, and 보유 input only.
   */
  metrics: InventoryTileMetrics | null;
  /** Leaves out the 필요, 부족·여유, and bar rows, for a group where no drawn tile has any of them. */
  compact?: boolean;
  owned: number;
  changed: boolean;
  /** The 필요 line opens the 필요량 내역. Kept out of the Tab order; the 보유 input opens it with Alt+↓. */
  needTrigger?: { key: string; open: boolean } | null;
  highlighted?: boolean;
  /** The tile detail's id while it shows for this tile. */
  describedBy?: string;
  inputProps: NumberInputFlowNavigationInputProps;
  onQuantityChange: (quantity: number) => void;
};

// Result text shrinks with its length so a count up to 12 characters stays on one line inside the 72px tile. A longer
// one wraps like the prototype: the number keeps one line at a size that fits, and "개 여유" moves to the next line.
const RESULT_SINGLE_LINE_MAX = 12;

function resultSizeClassName(text: string): string {
  if (text.length <= 9) return "text-xs";
  if (text.length <= 10) return "text-[0.6875rem]";
  return "text-[0.625rem]";
}

function wrappedResultSizeClassName(count: string): string {
  // A billion and up (13 characters) fills the 70px line at 10px exactly; 9px keeps a margin for other fonts.
  return count.length <= 11 ? "text-[0.6875rem]" : "text-[0.5625rem]";
}

// One resource of the 재화 플래너: the game icon on its rarity background, the owned quantity to edit, how the
// requirement is met, the requirement, and how much is short or spare. 72px wide in every section.
export const InventoryTile = forwardRef<HTMLDivElement, InventoryTileProps>(function InventoryTile(
  {
    inventoryUid,
    itemUid,
    resourceType,
    name,
    nameLanguage,
    rarity,
    badge,
    metrics,
    compact = false,
    owned,
    changed,
    needTrigger,
    highlighted = false,
    describedBy,
    inputProps,
    onQuantityChange,
  },
  ref,
) {
  const language = useSiteLanguage();
  const t = messages[language];
  const hasImage = resourceThumbImageSrc(itemUid, resourceType) !== null;
  const resultCount = metrics?.result ? formatInventoryCount(metrics.result.amount, language) : "";
  const resultSuffix = metrics?.result ? (metrics.result.tone === "shortage" ? t.shortageSuffix : t.surplusSuffix) : "";
  const resultWraps = resultCount.length + resultSuffix.length > RESULT_SINGLE_LINE_MAX;
  // A tile with nothing to show under the 보유 input ends there. One with any of the rows keeps the bar's place even
  // when it has no bar, so the 필요 lines of the tiles in a row line up; the 필요 and 부족·여유 lines show only with a value.
  const showNeed =
    !compact && metrics !== null && (metrics.required !== null || metrics.result !== null || metrics.segments !== null);
  return (
    <div
      ref={ref}
      data-inventory-tile={inventoryUid}
      className={cn(
        "relative flex w-18 max-w-full flex-col gap-1.25 self-start rounded-[0.625rem] px-px pt-1.5 pb-1 v2-interaction-transition",
        changed ? "bg-v2-highlight" : highlighted && "bg-v2-hover",
      )}
    >
      <span className="mx-auto mb-0.5 flex justify-center">
        <ResourceThumb
          itemUid={itemUid}
          resourceType={resourceType}
          name={name}
          nameLanguage={nameLanguage}
          rarity={rarity}
          size="lg"
          label={badge ?? undefined}
        />
      </span>
      {hasImage ? null : (
        <p
          className="line-clamp-2 text-center text-[0.6875rem] leading-[1.3] break-keep text-v2-fg-secondary"
          lang={nameLanguage}
        >
          {name}
        </p>
      )}
      <InventoryQuantityInput
        name={name}
        owned={owned}
        describedBy={describedBy}
        inputProps={inputProps}
        onQuantityChange={onQuantityChange}
      />
      {showNeed ? (
        <>
          <NeedCompositionBar segments={metrics?.segments ?? null} className="mx-0.5 mt-0.5" />
          <RequiredLine required={metrics?.required ?? null} trigger={needTrigger ?? null} />
          {metrics?.result ? (
            <p
              className={cn(
                "min-h-4.5 text-center font-bold tracking-[-0.02em] tabular-nums",
                resultWraps
                  ? cn("leading-[0.9375rem]", wrappedResultSizeClassName(resultCount))
                  : cn("leading-4.5 whitespace-nowrap", resultSizeClassName(resultCount + resultSuffix)),
                metrics?.result?.tone === "shortage" ? "text-v2-danger" : "font-semibold text-v2-success",
              )}
            >
              {resultWraps ? (
                <>
                  <span className="whitespace-nowrap">{resultCount}</span>
                  <wbr />
                  <span className="whitespace-nowrap">{resultSuffix}</span>
                </>
              ) : (
                `${resultCount}${resultSuffix}`
              )}
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
});

function RequiredLine({
  required,
  trigger,
}: {
  required: number | null;
  trigger: { key: string; open: boolean } | null;
}) {
  const language = useSiteLanguage();
  if (required === null) {
    return null;
  }
  const count = formatInventoryCount(required, language);
  const content = (
    <>
      <span>{messages[language].required}</span>
      <span
        className={cn(
          "font-medium text-v2-fg-secondary tabular-nums",
          // Seven characters (100,000 and up) fit the 72px tile only a size down.
          count.length >= 7 && "text-[0.6875rem]",
          trigger &&
            "underline decoration-v2-fg-tertiary decoration-dotted underline-offset-3 group-hover/need:text-v2-fg group-hover/need:decoration-v2-fg-secondary",
          trigger?.open && "text-v2-fg decoration-v2-fg-secondary",
        )}
      >
        {count}
      </span>
    </>
  );
  const className =
    "flex h-4 items-center justify-between gap-0.5 px-0.5 text-xs whitespace-nowrap text-v2-fg-tertiary";
  if (!trigger) {
    return <p className={className}>{content}</p>;
  }
  return (
    // The 24px hit area reaches above and below the 16px line, so a tap lands on it.
    <button
      type="button"
      tabIndex={-1}
      data-need-trigger={trigger.key}
      aria-expanded={trigger.open}
      className={cn(
        className,
        "group/need relative w-full cursor-pointer rounded-sm text-left before:absolute before:inset-x-0 before:-inset-y-1 before:content-['']",
      )}
    >
      {content}
    </button>
  );
}

// Typing shows bare digits; leaving the field formats them. Each keystroke reports the clamped value at once, so the
// requirement, shortage, and summaries recalculate while typing.
function InventoryQuantityInput({
  name,
  owned,
  describedBy,
  inputProps,
  onQuantityChange,
}: {
  name: string;
  owned: number;
  describedBy?: string;
  inputProps: NumberInputFlowNavigationInputProps;
  onQuantityChange: (quantity: number) => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? formatInventoryCount(owned, language);
  const digitCount = shown.replace(/\D/g, "").length;
  return (
    <span className="block">
      <span aria-hidden="true" className="mb-0.5 block px-0.5 text-xs leading-tight font-medium text-v2-fg-tertiary">
        {t.owned}
      </span>
      <NumberInput
        {...inputProps}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={t.quantityLabel(name)}
        aria-describedby={describedBy}
        value={shown}
        onFocus={(event: FocusEvent<HTMLInputElement>) => {
          setDraft(String(owned));
          inputProps.onFocus(event);
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => inputProps.onKeyDown(event)}
        onChange={(event) => {
          const { value, digits } = parseInventoryQuantity(event.currentTarget.value);
          setDraft(digits);
          if (value !== owned) onQuantityChange(value);
        }}
        // The text area is 59px at its narrowest (a 71px tile at 360px). Seven digits with their commas fit at 12px; longer
        // counts step down to stay on one line with their commas.
        className={cn(
          "px-1",
          digitCount <= 7
            ? "text-xs"
            : digitCount === 8
              ? "text-[0.625rem]"
              : digitCount === 9
                ? "text-[0.5625rem]"
                : "text-[0.5rem]",
        )}
      />
    </span>
  );
}
