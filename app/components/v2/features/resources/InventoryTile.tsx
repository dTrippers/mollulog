import { type FocusEvent, forwardRef, type KeyboardEvent, useState } from "react";
import type { ResourceTypeEnum } from "~/graphql/graphql";
import { cn } from "~/lib/utils";
import { NumberInput } from "../../primitives/NumberInput";
import type { NumberInputFlowNavigationInputProps } from "../../primitives/use-number-input-flow-navigation";
import { NeedCompositionBar, type NeedCompositionSegment } from "./NeedCompositionBar";
import { ResourceThumb, resourceThumbImageSrc } from "./ResourceThumb";

/** The largest quantity the inventory stores (PostgreSQL integer). */
export const INVENTORY_QUANTITY_MAX = 2_147_483_647;

export function formatInventoryCount(value: number): string {
  return value.toLocaleString("ko-KR");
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

// One resource of the 재화 플래너: the game icon on its rarity background, how much is short or spare, how the
// requirement is met, the requirement, and the owned quantity to edit. 72px wide in every section.
export const InventoryTile = forwardRef<HTMLDivElement, InventoryTileProps>(function InventoryTile(
  {
    inventoryUid,
    itemUid,
    resourceType,
    name,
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
  const hasImage = resourceThumbImageSrc(itemUid, resourceType) !== null;
  const resultCount = metrics?.result ? formatInventoryCount(metrics.result.amount) : "";
  const resultSuffix = metrics?.result ? `개 ${metrics.result.tone === "shortage" ? "부족" : "여유"}` : "";
  const resultWraps = resultCount.length + resultSuffix.length > RESULT_SINGLE_LINE_MAX;
  return (
    <div
      ref={ref}
      data-inventory-tile={inventoryUid}
      className={cn(
        "relative flex w-18 max-w-full flex-col gap-1.25 rounded-[0.625rem] px-px pt-1.5 pb-1 v2-interaction-transition",
        changed ? "bg-v2-highlight" : highlighted && "bg-v2-hover",
      )}
    >
      <span className="mx-auto mb-0.5 flex justify-center">
        <ResourceThumb
          itemUid={itemUid}
          resourceType={resourceType}
          name={name}
          rarity={rarity}
          size="lg"
          label={badge ?? undefined}
        />
      </span>
      {hasImage ? null : (
        <p className="line-clamp-2 text-center text-[0.6875rem] leading-[1.3] break-keep text-v2-fg-secondary">
          {name}
        </p>
      )}
      {compact ? null : (
        <>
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
          <NeedCompositionBar segments={metrics?.segments ?? null} className="-mt-px mx-0.5 mb-px" />
          <RequiredLine required={metrics?.required ?? null} trigger={needTrigger ?? null} />
        </>
      )}
      <InventoryQuantityInput
        name={name}
        owned={owned}
        describedBy={describedBy}
        inputProps={inputProps}
        onQuantityChange={onQuantityChange}
      />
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
  if (required === null) {
    return <span className="h-4" aria-hidden="true" />;
  }
  const count = formatInventoryCount(required);
  const content = (
    <>
      <span>필요</span>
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
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? formatInventoryCount(owned);
  // Like the prototype, a count that no longer fits beside the label (six characters and up) stacks under it.
  const long = shown.length >= 6;
  return (
    <span className="relative mt-auto block">
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute left-1 text-[0.65625rem] text-v2-fg-tertiary",
          long ? "top-0.5 leading-3" : "inset-y-0 flex items-center",
        )}
      >
        보유
      </span>
      <NumberInput
        {...inputProps}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={`${name} 보유 수량`}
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
        className={cn(
          "pr-1 text-right text-xs",
          long ? "h-auto min-h-7 pt-3 pb-0.5 pl-1" : "pl-7",
          shown.length > 11 ? "text-[0.5rem]" : shown.length > 9 ? "text-[0.5625rem]" : long && "text-[0.6875rem]",
        )}
      />
    </span>
  );
}
