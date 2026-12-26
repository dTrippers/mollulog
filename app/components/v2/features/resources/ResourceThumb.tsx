import { type ReactNode, useId, useRef, useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { gameNameLang } from "~/domain/event-shop/game-name";
import { ResourceTypeEnum } from "~/graphql/graphql";
import { resourceCountLabel } from "~/domain/event-shop/utils";
import type { GameTextLanguage } from "~/lib/game-text";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { messages } from "~/messages/resource-planner/resource-thumb";
import { type ResourceImageType, resourceImageUrl } from "~/models/assets";

// drop (32px) and tile (48px) are the shop calculator's stage drop and item tile sizes. card is a card's leading icon:
// 40px on a phone and 48px from sm. xl (60px) is a tile that carries its own corner mark, such as the relationship
// calculator's gifts.
export type ResourceThumbSize = "sm" | "drop" | "md" | "tile" | "card" | "lg" | "xl";

export type ResourceThumbProps = {
  itemUid: string;
  resourceType?: ResourceTypeEnum;
  name?: string;
  /** Set when the name is not in the language of the page. */
  nameLanguage?: GameTextLanguage;
  size?: ResourceThumbSize;
  imageUrl?: string;
  label?: ReactNode;
  // Listed quantity. Rendered as the chip with K·M abbreviation; the exact count goes into the name tooltip.
  quantity?: number;
  rarity?: number | null;
  bare?: boolean;
  tooltip?: boolean;
  nameTooltip?: boolean;
  // "inset" draws the label inside the image's bottom-right corner, for dense rows of small thumbnails.
  labelPlacement?: "corner" | "inset";
  // A short capsule inside the image's top-left corner that marks the resource, such as a prize.
  tag?: string;
};

const sizeClassName = {
  sm: "size-6",
  drop: "size-8",
  md: "size-10",
  tile: "size-12",
  card: "size-10 sm:size-12",
  lg: "size-12 md:size-14",
  xl: "size-15",
} as const;

// A name tooltip opens rightwards from its thumbnail, so one near the right edge is moved back inside the screen.
function keepInViewport(tooltip: HTMLElement | null) {
  if (!tooltip) return;
  const overflow = tooltip.getBoundingClientRect().right - (document.documentElement.clientWidth - 8);
  if (overflow > 0) tooltip.style.marginLeft = `${-overflow}px`;
}

// Item image thumbnail. Without a known image type or image, a labeled neutral placeholder is shown instead of a guess.
export function ResourceThumb({
  itemUid,
  resourceType = ResourceTypeEnum.Item,
  name,
  nameLanguage,
  size = "md",
  imageUrl,
  label: labelProp,
  quantity,
  rarity,
  bare = false,
  tooltip = false,
  nameTooltip = false,
  labelPlacement = "corner",
  tag,
}: ResourceThumbProps) {
  const language = useSiteLanguage();
  const t = messages[language];
  const nameLang = nameLanguage ?? gameNameLang(name, language);
  const [nameTooltipOpen, setNameTooltipOpen] = useState(false);
  const lastPointerType = useRef<string | null>(null);
  const nameTooltipId = useId();
  const src = resourceThumbImageSrc(itemUid, resourceType, imageUrl);
  const rarityClassName = rarityClass(rarity);
  const label = labelProp ?? (quantity == null ? undefined : resourceCountLabel(quantity));
  const exactQuantity =
    quantity == null ? null : quantity.toLocaleString(NUMBER_LOCALES[language], { maximumFractionDigits: 2 });
  const tooltipText =
    name && exactQuantity && labelProp == null && exactQuantity !== label ? `${name} ×${exactQuantity}` : name;
  const image = src ? (
    <img alt={name ?? ""} lang={nameLang} src={src} loading="lazy" className="size-full object-contain" />
  ) : (
    <span
      role="img"
      aria-label={t.noImageOf({ name: name ?? t.item })}
      className="px-1 text-center text-[8px] leading-tight text-v2-fg-tertiary"
    >
      {t.noImage}
    </span>
  );
  const inset = labelPlacement === "inset";
  const labelBadge =
    label == null ? null : inset ? (
      <span className="absolute right-0 bottom-0 rounded-tl-[5px] rounded-br-md bg-v2-scrim px-[3px] text-[0.625rem] leading-[0.8125rem] font-semibold tabular-nums text-v2-on-media">
        {label}
      </span>
    ) : (
      <span className="absolute -right-1 -bottom-1 flex items-center justify-center rounded border-2 border-v2-surface bg-v2-scrim px-1 text-xs font-medium tabular-nums text-v2-on-media">
        {label}
      </span>
    );

  const tagBadge = tag ? (
    <span className="pointer-events-none absolute top-0.5 left-0.5 rounded-full bg-v2-accent px-1 text-[0.625rem] leading-[0.875rem] font-semibold text-v2-on-accent">
      {tag}
    </span>
  ) : null;

  // Keep existing ResourceThumb callers byte-for-byte equivalent unless an opt-in shop feature is used.
  if (!bare && label == null && rarity == null && !tooltip && !nameTooltip && !tag && imageUrl === undefined) {
    return (
      <span
        className={cn(
          "flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-v2-inset",
          sizeClassName[size],
        )}
      >
        {image}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0",
        inset && "rounded-md",
        label != null && !bare && !inset && (!nameTooltip || !name) && "pr-1 pb-1",
      )}
    >
      {nameTooltip && name ? (
        <button
          type="button"
          // The label hides the quantity chip from assistive technology, so the name carries the exact count.
          aria-label={
            exactQuantity && labelProp == null ? t.showNameWithCount({ name, count: exactQuantity }) : t.showName({ name })
          }
          aria-expanded={nameTooltipOpen}
          aria-describedby={nameTooltipOpen ? nameTooltipId : undefined}
          title={tooltip ? tooltipText : undefined}
          lang={tooltip ? nameLang : undefined}
          onClick={() => {
            lastPointerType.current = null;
            setNameTooltipOpen((open) => !open);
          }}
          onTouchStart={() => {
            lastPointerType.current = "touch";
          }}
          onPointerDown={(event) => {
            lastPointerType.current = event.pointerType;
          }}
          onPointerEnter={(event) => {
            if (event.pointerType !== "touch") setNameTooltipOpen(true);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType !== "touch") setNameTooltipOpen(false);
          }}
          onFocus={() => {
            if (lastPointerType.current !== "touch") setNameTooltipOpen(true);
          }}
          onBlur={() => setNameTooltipOpen(false)}
          className={cn(
            "relative flex shrink-0 items-center justify-center border-0 bg-transparent p-0 text-inherit",
            label != null && !bare && !inset && "pr-1 pb-1",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus",
          )}
        >
          <span
            className={cn(
              "flex shrink-0 items-center justify-center overflow-hidden",
              !bare && "rounded-md",
              !bare && (rarityClassName ?? "bg-v2-inset"),
              sizeClassName[size],
            )}
          >
            {image}
          </span>
          {labelBadge}
          {nameTooltipOpen ? (
            <span
              ref={keepInViewport}
              id={nameTooltipId}
              role="tooltip"
              lang={nameLang}
              className="absolute bottom-full left-0 z-10 mb-2 w-max max-w-[calc(100vw-2rem)] break-words whitespace-normal rounded-md bg-v2-scrim px-2 py-1 text-xs font-normal text-v2-on-media shadow-md backdrop-blur-md"
            >
              {tooltipText}
            </span>
          ) : null}
        </button>
      ) : (
        <span
          title={tooltip ? tooltipText : undefined}
          lang={tooltip ? nameLang : undefined}
          className={cn(
            "flex shrink-0 items-center justify-center overflow-hidden",
            !bare && "rounded-md",
            !bare && (rarityClassName ?? "bg-v2-inset"),
            sizeClassName[size],
          )}
        >
          {image}
        </span>
      )}
      {!nameTooltip || !name ? labelBadge : null}
      {tagBadge}
    </span>
  );
}

// The image a ResourceThumb shows, or null when the resource type has no known image path.
export function resourceThumbImageSrc(
  itemUid: string,
  resourceType: ResourceTypeEnum = ResourceTypeEnum.Item,
  imageUrl?: string | null,
): string | null {
  const imageType = getResourceImageType(resourceType);
  return imageUrl ?? (imageType ? resourceImageUrl(imageType, itemUid) : null);
}

function rarityClass(rarity: number | null | undefined): string | undefined {
  switch (rarity) {
    case 1:
      return "bg-v2-item-rarity-1";
    case 2:
      return "bg-v2-item-rarity-2";
    case 3:
      return "bg-v2-item-rarity-3";
    case 4:
      return "bg-v2-item-rarity-4";
    default:
      return undefined;
  }
}

function getResourceImageType(resourceType: ResourceTypeEnum): ResourceImageType | undefined {
  switch (resourceType) {
    case ResourceTypeEnum.Item:
      return "item";
    case ResourceTypeEnum.Currency:
      return "currency";
    case ResourceTypeEnum.Equipment:
      return "equipment";
    case ResourceTypeEnum.Furniture:
      return "furniture";
    default:
      return undefined;
  }
}
