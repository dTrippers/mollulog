import { useState } from "react";
import { uploadedImageProps } from "~/models/assets";
import type { EventListItem } from "~/views/events";

export function EventBanner({
  event,
}: {
  event: Pick<EventListItem, "name" | "nameLanguage" | "imageUrl" | "fallbackImageUrl">;
}) {
  // The shown file belongs to the loader's pair of URLs. When a revalidation brings a new pair, such as the Korean logo
  // once the event opens, the banner starts again from its first file.
  const sourceKey = `${event.imageUrl ?? ""}\u0000${event.fallbackImageUrl ?? ""}`;
  const [shown, setShown] = useState({ sourceKey, imageUrl: event.imageUrl });
  const imageUrl = shown.sourceKey === sourceKey ? shown.imageUrl : event.imageUrl;

  if (imageUrl) {
    return (
      <img
        {...uploadedImageProps(imageUrl, "(min-width: 768px) 128px, 112px")}
        alt={event.name}
        lang={event.nameLanguage}
        loading="lazy"
        onError={() => {
          setShown({
            sourceKey,
            imageUrl: event.fallbackImageUrl && imageUrl !== event.fallbackImageUrl ? event.fallbackImageUrl : null,
          });
        }}
        className="aspect-[3/1] w-28 shrink-0 object-contain md:w-32"
      />
    );
  }

  return (
    <div className="flex aspect-[3/1] w-28 shrink-0 items-center justify-center rounded-md bg-v2-inset text-xs font-medium text-v2-fg-tertiary md:w-32">
      EVENT
    </div>
  );
}
