import { ResourceThumb, type ResourceThumbSize } from "~/components/v2/features/resources/ResourceThumb";
import type { CardGameResource } from "~/domain/event-shop/card-game";

// A resource of the card game as its game image. `quantity` adds the K·M chip and the exact count in the name tooltip.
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
  return (
    <ResourceThumb
      itemUid={resource.resourceUid}
      resourceType={resource.resourceType}
      name={name ?? resource.resourceName}
      imageUrl={resource.imageUrl ?? undefined}
      size={size}
      quantity={quantity}
      tooltip={tooltip}
      labelPlacement={labelPlacement}
    />
  );
}
