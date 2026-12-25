import { memo, type ReactNode } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { ResourceTypeEnum } from "~/graphql/graphql";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { type ResourceImageType, resourceImageUrl } from "~/models/assets";
import HoverTooltip from "./HoverTooltip";

const messages = defineMessages({
  ko: {
    imageAlt: "아이템 이미지",
    noImage: "이미지 없음",
    noImageOf: (name: string) => `${name} 이미지 없음`,
    noItemImage: "아이템 이미지 없음",
    favoriteLevel: (level: number) => `호감 레벨 ${level}`,
  },
  en: {
    imageAlt: "Item image",
    noImage: "No image",
    noImageOf: (name: string) => `No image for ${name}`,
    noItemImage: "No image for item",
    favoriteLevel: (level: number) => `Gift reaction level ${level}`,
  },
});

type ResourceCardProps = {
  resourceType?: ResourceTypeEnum;
  rarity?: number;
  favoriteLevel?: number;
  label?: ReactNode;
  labelColor?: "white" | "yellow" | "red";
  labelBgColor?: "black" | "red";
  name?: string;
  /** Set when the name is not in the language of the page. */
  nameLanguage?: GameTextLanguage;
  imageAlt?: string;
  size?: "sm" | "md" | "lg";
  expandImageArea?: boolean;
} & (
  | {
      itemUid: string;
      imageUrl?: string;
    }
  | {
      itemUid?: undefined;
      imageUrl: string;
    }
);

function ResourceCard({
  resourceType,
  rarity = 1,
  favoriteLevel,
  itemUid,
  imageUrl: imageUrlProp,
  label,
  labelColor = "white",
  labelBgColor = "black",
  name,
  nameLanguage,
  imageAlt,
  size = "md",
  expandImageArea = false,
}: ResourceCardProps) {
  const t = messages[useSiteLanguage()];
  const imageUrl =
    imageUrlProp || (itemUid ? resourceImageUrlForCard(resourceType ?? ResourceTypeEnum.Item, itemUid) : undefined);

  let sizeClass = "size-10";
  let imageSizeClass = "size-8";
  if (size === "sm") {
    sizeClass = "size-6";
    imageSizeClass = "size-5";
  } else if (size === "lg") {
    sizeClass = "size-12 md:size-14";
    imageSizeClass = "size-10";
  }
  const imageClassName =
    expandImageArea && imageUrlProp
      ? "w-full h-full object-contain"
      : `${imageUrlProp ? imageSizeClass : "w-full h-full"} scale-110 object-contain`;

  return (
    <HoverTooltip
      as="div"
      className="group shrink-0 pr-1 pb-1"
      content={nameLanguage ? <span lang={nameLanguage}>{name}</span> : name}
      disabled={!name}
    >
      <div className="relative">
        <div
          className={`shrink-0 ${sizeClass} flex items-center justify-center overflow-hidden rounded-lg ${rarityBgClass(rarity)}`}
        >
          {imageUrl ? (
            <img alt={imageAlt ?? t.imageAlt} src={imageUrl} className={imageClassName} loading="lazy" />
          ) : (
            <span
              role="img"
              aria-label={name == null ? t.noItemImage : t.noImageOf(name)}
              className="px-1 text-center text-[8px] leading-tight text-muted-foreground"
            >
              {t.noImage}
            </span>
          )}
        </div>
        {label != null && (
          <div
            className={cn(`
              flex items-center justify-center px-1 absolute -bottom-1 -right-1 ${labelBadgeBgClass(labelBgColor)} rounded
              border-2 border-white dark:border-neutral-800 ${labelTextColorClass(labelColor)} text-xs font-medium tracking-tighter
            `)}
          >
            {label}
          </div>
        )}
        {favoriteLevel && (
          <img
            src={favoriteLevelImageUrl(favoriteLevel)}
            alt={t.favoriteLevel(favoriteLevel)}
            className="absolute -bottom-1 -right-1 w-6 h-6 object-contain"
            loading="lazy"
          />
        )}
      </div>
    </HoverTooltip>
  );
}

export default memo(ResourceCard);

function resourceImageUrlForCard(resourceType: ResourceTypeEnum, uid: string): string | undefined {
  const resourceImageType = getResourceImageType(resourceType);
  return resourceImageType ? resourceImageUrl(resourceImageType, uid) : undefined;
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
    case ResourceTypeEnum.Emblem:
      return undefined;
  }
}

function labelBadgeBgClass(labelBgColor: "black" | "red"): string {
  if (labelBgColor === "red") {
    return "bg-red-600/80 dark:bg-red-500/80";
  }
  return "bg-neutral-900/80";
}

function labelTextColorClass(labelColor: "white" | "yellow" | "red"): string {
  if (labelColor === "red") {
    return "text-red-300 dark:text-red-200";
  }
  if (labelColor === "yellow") {
    return "text-orange-300";
  }
  return "text-white";
}

function rarityBgClass(rarity: number | null | undefined): string {
  switch (rarity) {
    case 4:
      return "bg-purple-200 dark:bg-purple-300";
    case 3:
      return "bg-orange-200 dark:bg-orange-300";
    case 2:
      return "bg-blue-200 dark:bg-blue-300";
    default:
      return "bg-neutral-100 dark:bg-neutral-500";
  }
}

function favoriteLevelImageUrl(favoriteLevel: number): string {
  return `https://assets.mollulog.net/assets/images/ui/gift-reaction-${favoriteLevel}.png`;
}
