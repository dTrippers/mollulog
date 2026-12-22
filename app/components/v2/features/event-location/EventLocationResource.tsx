import { ResourceThumb, type ResourceThumbSize } from "~/components/v2/features/resources/ResourceThumb";
import { TooltipButton } from "~/components/v2/primitives/TooltipButton";
import type { EventLocationResource } from "~/domain/event-shop/event-location";
import { cn } from "~/lib/utils";

// The count chip of the thumbnail writes a count such as 1,695만 on one line, a little smaller, so it never wraps inside
// the narrow tile of a phone.
const chipClassName = "[&_.absolute]:px-[3px] [&_.absolute]:text-[0.6875rem] [&_.absolute]:whitespace-nowrap";

// A resource of the event location as its game image. `quantity` adds the count chip (`label` overrides its text), and the
// exact count goes into the image's accessible name (`크레딧 포인트 23,400,000`) and into a tooltip that hover and
// keyboard focus open.
export function EventLocationResourceThumb({
  resource,
  quantity,
  label,
  size = "card",
  name,
  tooltip = true,
}: {
  resource: EventLocationResource;
  quantity?: number;
  label?: string;
  size?: ResourceThumbSize;
  // Overrides the resource's own name, for an image that stands for a role such as the event points.
  name?: string;
  // Off for an icon that sits beside its own text.
  tooltip?: boolean;
}) {
  const displayName = name ?? resource.resourceName;
  const withQuantity = quantity != null && tooltip && Boolean(displayName);
  const thumb = (
    <ResourceThumb
      itemUid={resource.resourceUid}
      resourceType={resource.resourceType}
      name={displayName}
      imageUrl={resource.imageUrl ?? undefined}
      size={size}
      rarity={resource.rarity}
      label={label}
      quantity={label == null ? quantity : undefined}
      // The tooltip of a counted image is the button's own, which keyboard focus reaches too.
      tooltip={tooltip && !withQuantity}
    />
  );
  if (!withQuantity) return <span className={cn("inline-flex shrink-0", chipClassName)}>{thumb}</span>;
  const exact = quantity.toLocaleString("ko-KR", { maximumFractionDigits: 2 });
  return (
    <TooltipButton
      label={`${displayName} ${exact}`}
      tooltip={`${displayName} ×${exact}`}
      className={cn(
        "inline-flex shrink-0 rounded-md border-0 bg-transparent p-0 text-inherit focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus",
        chipClassName,
      )}
    >
      {thumb}
    </TooltipButton>
  );
}
