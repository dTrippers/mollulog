import { ResourceThumb, type ResourceThumbSize } from "~/components/v2/features/resources/ResourceThumb";
import { TooltipButton } from "~/components/v2/primitives/TooltipButton";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { CardGameResource } from "~/domain/event-shop/card-game";
import { gameNameLang } from "~/domain/event-shop/game-name";
import { NUMBER_LOCALES } from "~/lib/site-language";

// A resource of the card game as its game image. `quantity` adds the K·M chip, and the exact count goes into the image's
// accessible name (`크레딧 23,400,000`) and into a tooltip that hover and keyboard focus open.
export function CardGameResourceThumb({
  resource,
  quantity,
  size = "md",
  name,
  labelPlacement,
  tooltip = true,
}: {
  resource: CardGameResource;
  quantity?: number;
  size?: ResourceThumbSize;
  // Overrides the resource's own name, for an image that stands for a role such as the shop currency.
  name?: string;
  labelPlacement?: "corner" | "inset";
  // Off for an icon that sits beside its own text.
  tooltip?: boolean;
}) {
  const language = useSiteLanguage();
  const displayName = name ?? resource.resourceName;
  const withQuantity = quantity != null && tooltip && Boolean(displayName);
  const thumb = (
    <ResourceThumb
      itemUid={resource.resourceUid}
      resourceType={resource.resourceType}
      name={displayName}
      imageUrl={resource.imageUrl ?? undefined}
      size={size}
      quantity={quantity}
      // The tooltip of a counted image is the button's own, which keyboard focus reaches too.
      tooltip={tooltip && !withQuantity}
      labelPlacement={labelPlacement}
    />
  );
  if (!withQuantity) return thumb;
  const exact = quantity.toLocaleString(NUMBER_LOCALES[language]);
  return (
    <TooltipButton
      label={`${displayName} ${exact}`}
      tooltip={`${displayName} ×${exact}`}
      tooltipLang={gameNameLang(displayName, language)}
      className="inline-flex shrink-0 rounded-md border-0 bg-transparent p-0 text-inherit focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
    >
      {thumb}
    </TooltipButton>
  );
}
