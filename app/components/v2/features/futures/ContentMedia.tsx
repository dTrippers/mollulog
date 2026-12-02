import {
  BookOpenIcon,
  CalendarDaysIcon,
  MegaphoneIcon,
  ShieldCheckIcon,
  SparklesIcon,
  SpeakerWaveIcon,
  TvIcon,
  ViewfinderCircleIcon,
} from "@heroicons/react/24/outline";
import { useEffect, useState } from "react";
import type { FutureMediaSource } from "~/domain/futures/futures-view-model";
import { cn } from "~/lib/utils";
import { bossImageUrl, eventIconImageUrl } from "~/models/assets";
import type { EventType, RaidType } from "~/models/content.d";
import { useImageFailure } from "../../primitives/use-image-failure";

export type ContentMediaSize = "timeline" | "feed" | "rail" | "row" | "table" | "header" | "mark";

const sizeClassName: Record<ContentMediaSize, string> = {
  timeline: "size-10 md:size-11 lg:size-12",
  // A fixed 40px for a feed whose left column does not grow with the viewport, such as 모집 추천.
  feed: "size-10",
  // A fixed 44px for the left column of such a feed once it is wide enough to have one.
  rail: "size-11",
  row: "size-8",
  table: "size-7 lg:size-9",
  // Fills the `PageHeader` media slot beside a page title.
  header: "size-[3.75rem]",
  // The compact event mark in a feed attachment.
  mark: "size-7",
};

const iconSizeClassName: Record<ContentMediaSize, string> = {
  timeline: "size-5 md:size-[1.375rem]",
  feed: "size-5",
  rail: "size-5",
  row: "size-4 lg:size-3.5",
  table: "size-3.5",
  header: "size-7",
  mark: "size-3.5",
};

const typeIcon: Record<string, typeof CalendarDaysIcon> = {
  live: TvIcon,
  main_story: BookOpenIcon,
  mini_story: BookOpenIcon,
  ko_voice: SpeakerWaveIcon,
  campaign: MegaphoneIcon,
  joint_firing_drill: ViewfinderCircleIcon,
  pickup: SparklesIcon,
  fes: SparklesIcon,
  collab: SparklesIcon,
  raid: ShieldCheckIcon,
  total_assault: ShieldCheckIcon,
  elimination: ShieldCheckIcon,
  unlimit: ShieldCheckIcon,
  allied: ShieldCheckIcon,
};

export function getContentTypeIcon(contentType: EventType | RaidType) {
  return typeIcon[contentType] ?? CalendarDaysIcon;
}

// Square media. A logo tries its files in order (`EventImage.locales`), then falls back to the type icon. A boss image crops to a fixed focus. A hidden
// spoiler shows an empty neutral placeholder, never a blurred image. Every failure, including one that happened before
// hydration, resolves to the next source, so a broken image is never left on the page. The type icon fills the frame
// while an image loads, then disappears when the image is ready; a transparent logo never sits on a filled square.
// The image stays invisible until it loads, so a failing source never flashes the browser's broken-image mark.
export function ContentMedia({
  source,
  contentType,
  typeLabel,
  size,
}: {
  source: FutureMediaSource;
  contentType: EventType | RaidType;
  typeLabel: string;
  size: ContentMediaSize;
}) {
  // The fallback state belongs to one image. A new source, such as another event picked while the frame stays mounted,
  // starts again from its first file instead of inheriting the previous image's position or failure.
  const sourceKey =
    source.kind === "logo"
      ? `logo:${source.image.eventUid}:${source.image.locales.join(",")}`
      : source.kind === "boss"
        ? `boss:${source.boss}`
        : source.kind;
  const [fallback, setFallback] = useState({ sourceKey, logoLocaleIndex: 0, exhausted: false });
  const { logoLocaleIndex, exhausted } =
    fallback.sourceKey === sourceKey ? fallback : { logoLocaleIndex: 0, exhausted: false };
  const logoLocale = source.kind === "logo" ? source.image.locales[logoLocaleIndex] : undefined;
  const src =
    source.kind === "boss"
      ? bossImageUrl(source.boss)
      : source.kind === "logo" && logoLocale
        ? eventIconImageUrl(source.image.eventUid, logoLocale)
        : null;
  const image = useImageFailure(src);
  const frameClassName = cn("relative block shrink-0 overflow-hidden rounded-md", sizeClassName[size]);
  const boxClassName = cn(frameClassName, "bg-v2-inset");
  const Icon = getContentTypeIcon(contentType);

  const hasNextLogo = source.kind === "logo" && logoLocaleIndex + 1 < source.image.locales.length;
  useEffect(() => {
    if (!image.failed) return;
    setFallback(
      hasNextLogo
        ? { sourceKey, logoLocaleIndex: logoLocaleIndex + 1, exhausted: false }
        : { sourceKey, logoLocaleIndex, exhausted: true },
    );
  }, [image.failed, hasNextLogo, sourceKey, logoLocaleIndex]);

  if (source.kind === "placeholder") {
    return <span aria-hidden="true" className={boxClassName} />;
  }

  if (source.kind === "type" || exhausted || src === null) {
    return (
      <span role="img" aria-label={typeLabel} className={cn(boxClassName, "flex items-center justify-center")}>
        <Icon className={cn(iconSizeClassName[size], "text-v2-fg-tertiary")} aria-hidden="true" />
      </span>
    );
  }

  return (
    <span className={image.loaded ? frameClassName : boxClassName}>
      {!image.loaded ? (
        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
          <Icon className={cn(iconSizeClassName[size], "text-v2-fg-tertiary")} />
        </span>
      ) : null}
      <img
        ref={image.ref}
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        onError={image.onError}
        onLoad={image.onLoad}
        className={cn(
          "size-full object-cover",
          source.kind === "boss" && "object-[50%_30%]",
          !image.loaded && "opacity-0",
        )}
      />
    </span>
  );
}
