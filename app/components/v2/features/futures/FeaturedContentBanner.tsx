import { ArrowDownIcon, XMarkIcon } from "@heroicons/react/16/solid";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { selectFutureMediaSource } from "~/domain/futures/futures-view-model";
import { cn } from "~/lib/utils";
import { messages as futuresMessages } from "~/messages/futures/futures";
import { v2FocusRing } from "../../layout/styles";
import { ContentMedia } from "./ContentMedia";
import { ContentName } from "./ContentName";
import { getFutureMediaTypeLabel } from "./labels";
import type { FutureViewContent } from "./types";

type FeaturedContentBannerProps = {
  content: FutureViewContent;
  onJump: () => void;
};

function FeaturedContentText({ content }: { content: FutureViewContent }) {
  const t = futuresMessages[useSiteLanguage()];
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm leading-5 font-semibold text-v2-fg">{t.featured}</span>
      <span className="block truncate text-xs leading-4 text-v2-fg-secondary">
        <ContentName name={content.name} segments={content.nameSegments} singleLine />
      </span>
    </span>
  );
}

function FeaturedContentMedia({ content }: { content: FutureViewContent }) {
  const language = useSiteLanguage();
  return (
    <ContentMedia
      source={selectFutureMediaSource({
        hidden: content.isSpoiler,
        isRaid: content.raid !== null,
        boss: content.raid?.boss ?? null,
        eventImage: content.eventImage,
      })}
      contentType={content.contentType}
      typeLabel={getFutureMediaTypeLabel(content, language)}
      size="row"
    />
  );
}

export function ScrollDownCue({ size }: { size: "desktop" | "mobile" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-md bg-v2-accent text-v2-on-accent",
        size === "desktop" ? "-ml-2 size-5" : "size-7",
      )}
    >
      <ArrowDownIcon className={size === "desktop" ? "size-3.5" : "size-4"} />
    </span>
  );
}

export function FeaturedContentAsideBlock({ content, onJump }: FeaturedContentBannerProps) {
  return (
    <div className="rounded-lg bg-v2-accent-subtle p-2">
      <button
        type="button"
        onClick={onJump}
        className={cn(
          "flex min-h-v2-row-min w-full items-center gap-v2-media-gap rounded-md pl-v2-row-x pr-1 py-v2-row-y text-left hover:bg-v2-hover v2-interaction-transition",
          v2FocusRing,
        )}
      >
        <FeaturedContentMedia content={content} />
        <FeaturedContentText content={content} />
        <ScrollDownCue size="desktop" />
      </button>
    </div>
  );
}

export function FeaturedContentFloatingBanner({
  content,
  onJump,
  onDismiss,
}: FeaturedContentBannerProps & { onDismiss: () => void }) {
  const t = futuresMessages[useSiteLanguage()];
  return (
    <div className="flex h-14 w-full min-w-0 items-center gap-0.5 rounded-lg bg-v2-accent-subtle/94 p-1 shadow-lg backdrop-blur-md">
      <button
        type="button"
        onClick={onJump}
        className={cn(
          "flex h-full min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 text-left hover:bg-v2-hover v2-interaction-transition",
          v2FocusRing,
        )}
      >
        <ScrollDownCue size="mobile" />
        <FeaturedContentText content={content} />
      </button>
      <button
        type="button"
        aria-label={t.close}
        onClick={onDismiss}
        className={cn(
          "relative inline-flex size-7 shrink-0 items-center justify-center rounded-md text-v2-fg-tertiary before:absolute before:inset-x-0 before:-inset-y-2 before:content-[''] hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
          v2FocusRing,
        )}
      >
        <XMarkIcon className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ContentHighlightOverlay({ animationKey }: { animationKey: number }) {
  return (
    <span
      key={animationKey}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 rounded-[inherit] bg-v2-highlight opacity-0 v2-panel-highlight"
    />
  );
}
