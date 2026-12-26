import { CheckIcon } from "@heroicons/react/16/solid";
import { forwardRef, type ReactNode } from "react";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { FavoriteLabelState } from "~/domain/futures/futures-view-model";
import type { GameTextLanguage } from "~/lib/game-text";
import { cn } from "~/lib/utils";
import { messages } from "~/messages/students/student-thumb";
import { getV2LinkTransitionProps } from "../../layout/screen-transition";
import { AiRecommendedMark } from "../ai/AiMarks";
import { FavoriteLabel } from "./FavoriteLabel";
import StudentPortrait from "./StudentPortrait";

export type StudentThumbProps = {
  // Null while the student data is still being prepared. The thumbnail then shows the in-game placeholder icon.
  studentUid: string | null;
  name: string;
  variant: string | null;
  // The language of the name and variant, when it is not the language of the page.
  nameLanguage?: GameTextLanguage;
  recruitmentLabel?: string;
  // True for a new (non-rerun) recruitment, which the label marks in the accent color.
  isNew?: boolean;
  favorite?: FavoriteLabelState;
  personalStatePending?: boolean;
  // A control of its own on the thumbnail's top-right edge, in place of the display-only favorite label, such as a
  // favorite toggle. It sits beside the thumbnail's button, not inside it, so both stay separate controls.
  favoriteControl?: ReactNode;
  // Clicking opens the quick panel. Hover and focus styling belong to the button. Without it the thumbnail is not interactive:
  // it has no button role and cannot take focus.
  onOpen?: () => void;
  // What opening shows, as the button's accessible name says it after the student's name. The default is "상세".
  openActionLabel?: string;
  // Selection is opt-in. It turns the thumbnail into a pressed button without changing passive and quick-panel uses.
  onSelect?: () => void;
  selected?: boolean;
  // Replaces the detail action in the accessible name for selection controls.
  selectionActionLabel?: string;
  // Mobile-only alternative for compact grids with another top-edge badge.
  selectedIndicatorPosition?: "top-left" | "mobile-bottom-left";
  // Off when another badge (such as the favorite heart) already shows the selection.
  showSelectedIndicator?: boolean;
  // "small" is a 14px check for dense pickers, such as the shop calculator's bonus students.
  selectedIndicatorSize?: "default" | "small";
  mutedWhenUnselected?: boolean;
  grayscaleWhenUnselected?: boolean;
  // Shows the quick panel as the popover anchor.
  expanded?: boolean;
  compact?: boolean;
  // A portrait beside its name, such as a completion list row (24px wide).
  small?: boolean;
  // The home's portraits: 70px wide (84px tall) on mobile and 88px from the md breakpoint. The default is 56px wide on mobile and 64px from the sm breakpoint.
  large?: boolean;
  // One step above the default on wider screens for a browsing grid: the default 56px on mobile and 80px from the sm breakpoint.
  relaxed?: boolean;
  // False hides the name and variant below the image, for layouts that show the name beside the portrait.
  showCaption?: boolean;
  showRecruitmentLabel?: boolean;
  // The student detail header portrait keeps the 60px width of its approved layout.
  headerPortrait?: boolean;
  // Names the portrait image itself, for a page about the student. Elsewhere the name beside it says it already.
  portraitAlt?: string;
  // Internal route link for a directory card. Links prefetch on intent and use the forward transition.
  linkTo?: string;
  // A directory's sort or display value replaces the recruitment label in the scrim, or in the top-right label with an
  // overlay caption.
  scrimLabel?: ReactNode;
  scrimAriaLabel?: string;
  fluid?: boolean;
  // Crops the frame to 1:1 instead of the default 5:6 portrait ratio, for dense multi-party rows.
  square?: boolean;
  captionPlacement?: "below" | "overlay";
  // Hides an overlay caption below the md breakpoint, for dense mobile grids where portraits stay clean.
  hideOverlayCaptionOnMobile?: boolean;
  // The 미래시 mark of a student the Sensei's recruit recommendation goal recommends, as a caption line under the name.
  aiRecommended?: boolean;
  // Keeps an empty variant line above the mark when the student has no variant, so the mark sits at the same height as
  // a neighbor's under a variant. Lists without any variant leave it out, and the mark follows the name.
  reserveVariantLine?: boolean;
};

// A linked or clickable thumbnail fades on hover, as every 2.0 pressable element does. It never scales. The fade needs a
// fine pointer: a touch leaves :hover on the tapped thumbnail, and in a selection grid a dimmed thumbnail reads as not
// chosen.
const pressableClassName = "[@media(hover:hover)_and_(pointer:fine)]:hover:opacity-80 v2-interaction-transition";

// Student thumbnail: a 5:6 image with a label band at the bottom, a favorite label on the top edge, and the name below.

export const StudentThumb = forwardRef<HTMLButtonElement, StudentThumbProps>(function StudentThumb(
  {
    studentUid,
    name,
    variant,
    nameLanguage,
    recruitmentLabel,
    isNew,
    favorite,
    personalStatePending = false,
    favoriteControl,
    onOpen,
    openActionLabel,
    onSelect,
    selected = false,
    selectionActionLabel,
    selectedIndicatorPosition = "top-left",
    showSelectedIndicator = true,
    selectedIndicatorSize = "default",
    mutedWhenUnselected = false,
    grayscaleWhenUnselected = false,
    expanded = false,
    compact = false,
    small = false,
    large = false,
    relaxed = false,
    showCaption = true,
    showRecruitmentLabel = true,
    headerPortrait = false,
    portraitAlt,
    linkTo,
    scrimLabel,
    scrimAriaLabel,
    fluid = false,
    square = false,
    captionPlacement = "below",
    hideOverlayCaptionOnMobile = false,
    aiRecommended = false,
    reserveVariantLine = false,
  },
  ref,
) {
  const t = messages[useSiteLanguage()];
  // The button's aria-label replaces the names of its children, so the favorite label's count and own state join the
  // button's own name. A hidden label (no count, no own state) adds nothing.
  const actionLabel = onSelect ? (selectionActionLabel ?? t.details) : (openActionLabel ?? t.details);
  const detailName = `${variant ? t.fullName({ name, variant }) : name} ${actionLabel}`;
  const selectionName = onSelect ? (selected ? t.selected : t.notSelected) : null;
  const showAiMark = aiRecommended && showCaption && captionPlacement === "below";
  const accessibleName = [
    detailName,
    scrimAriaLabel,
    favorite?.visible ? favorite.accessibleName : null,
    showAiMark ? t.aiRecommended : null,
    selectionName,
  ]
    .filter(Boolean)
    .join(", ");
  const overlayCaption = captionPlacement === "overlay";
  const longBandLabel =
    !fluid && !large && !relaxed && scrimLabel == null && (recruitmentLabel?.length ?? 0) >= 10;
  const showBand = !overlayCaption && (scrimLabel != null || (showRecruitmentLabel && !!recruitmentLabel));
  const frameClassName = cn(
    "relative block w-full overflow-hidden rounded-md bg-v2-inset",
    square ? "aspect-square" : "aspect-[5/6]",
  );
  const frame = (
    <>
      <StudentPortrait
        uid={studentUid ?? "unlisted"}
        alt={portraitAlt}
        className={cn(
          // The placeholder icon fills the width of the area above the label band (18px tall), centered vertically.
          // The portrait is pinned to the frame's edges rather than sized by percentage alone: inside a table cell,
          // WebKit resolves an image's 100% height to its natural height instead of the frame's aspect-ratio height,
          // and object-cover then shows a magnified top-center crop.
          studentUid === null && showBand
            ? "absolute inset-x-0 top-0 h-[calc(100%-1.125rem)] w-full object-cover"
            : "absolute inset-0 size-full object-cover",
          grayscaleWhenUnselected && onSelect && !selected && "grayscale",
        )}
        haloAboveBand={showBand || overlayCaption}
        haloScale="72%"
      />
      {overlayCaption ? (
        // As the 1.x student cards did: a gradient rising from the bottom-left corner keeps the name readable while
        // leaving the face uncovered, with the variant set small above the name.
        <span
          className={cn(
            "absolute inset-0 flex-col justify-end bg-linear-15 from-v2-scrim from-10% via-transparent via-50% to-transparent px-0.5 pb-px text-left text-v2-on-media text-shadow-sm text-shadow-v2-scrim md:px-1 md:pb-0.5",
            hideOverlayCaptionOnMobile ? "hidden md:flex" : "flex",
          )}
        >
          {variant ? (
            <span lang={nameLanguage} className="block truncate text-[0.5625rem] leading-none font-bold tracking-tighter">{variant}</span>
          ) : null}
          <span lang={nameLanguage} className="block truncate text-[0.6875rem] leading-tight font-bold tracking-tighter">{name}</span>
        </span>
      ) : null}
      {overlayCaption && (scrimLabel != null || (showRecruitmentLabel && recruitmentLabel)) ? (
        <span
          aria-hidden="true"
          className="absolute top-0.5 right-0.5 flex items-center rounded-sm bg-v2-scrim px-1 text-[0.5625rem] leading-4 font-medium text-v2-on-media"
        >
          {scrimLabel ?? recruitmentLabel}
        </span>
      ) : null}
      {showBand ? (
        <span
          aria-hidden="true"
          className={cn(
            "absolute inset-x-0 bottom-0 flex items-center justify-center bg-v2-scrim px-0.5 py-px text-[0.6875rem] leading-4 font-semibold whitespace-nowrap text-v2-on-media",
            // "Recollection" fills the band of a normal thumbnail, so a long label is set smaller. The thumbnail keeps its width.
            longBandLabel && "text-[0.5625rem] tracking-tighter sm:text-[0.625rem] sm:tracking-tight",
          )}
        >
          {scrimLabel ?? <span className={cn(isNew && "text-v2-new")}>{recruitmentLabel}</span>}
        </span>
      ) : null}
      {favorite ? <FavoriteLabel state={favorite} personalStatePending={personalStatePending} /> : null}
      {onSelect && selected && showSelectedIndicator ? (
        <span
          className={cn(
            // A deep blue with a white check and a soft shadow stays visible on both bright and dark portraits.
            "absolute flex items-center justify-center rounded-full bg-v2-selected-on-media text-v2-on-media shadow-sm shadow-v2-scrim",
            selectedIndicatorSize === "small" ? "left-0.5 size-3.5" : "left-1 size-5",
            selectedIndicatorPosition === "mobile-bottom-left"
              ? "bottom-1 md:top-1 md:bottom-auto"
              : selectedIndicatorSize === "small"
                ? "top-0.5"
                : "top-1",
          )}
        >
          <CheckIcon className={selectedIndicatorSize === "small" ? "size-2.5" : "size-3.5"} aria-hidden="true" />
        </span>
      ) : null}
    </>
  );
  const caption =
    showCaption && !overlayCaption ? (
      <>
        <span
          lang={nameLanguage}
          className={cn(
            "block w-full truncate text-center text-xs leading-4 text-v2-fg",
            large ? "mt-0.5 md:mt-1" : "mt-1",
          )}
        >
          {name}
        </span>
        {variant ? (
          <span
            lang={nameLanguage}
            className="block w-full text-center text-[0.6875rem] leading-4 text-v2-fg-tertiary [&:lang(en)]:text-balance [&:lang(en)]:[overflow-wrap:anywhere] [&:not(:lang(en))]:truncate"
          >
            {variant}
          </span>
        ) : showAiMark && reserveVariantLine ? (
          <span aria-hidden="true" className="block h-4" />
        ) : null}
        {showAiMark ? <AiRecommendedMark size="sm" className="mt-0.5" /> : null}
      </>
    ) : null;

  const interactiveFrame = linkTo ? (
    <Link
      to={linkTo}
      prefetch="intent"
      aria-label={accessibleName}
      lang={nameLanguage}
      {...getV2LinkTransitionProps("forward")}
      className={cn(
        "block w-full rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus",
        pressableClassName,
      )}
    >
      <span className={frameClassName}>{frame}</span>
      {caption}
    </Link>
  ) : onOpen || onSelect ? (
    <button
      ref={ref}
      type="button"
      aria-haspopup={onOpen ? "dialog" : undefined}
      aria-expanded={onOpen ? expanded : undefined}
      aria-pressed={onSelect ? selected : undefined}
      aria-label={accessibleName}
      lang={nameLanguage}
      onClick={onSelect ?? onOpen}
      className={cn(
        frameClassName,
        mutedWhenUnselected && onSelect && !selected && "opacity-50",
        "cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus",
        pressableClassName,
      )}
    >
      {frame}
    </button>
  ) : (
    <span className={frameClassName}>{frame}</span>
  );

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col items-center",
        fluid
          ? "w-full"
          : large
            ? "w-[4.375rem] md:w-[5.5rem]"
            : relaxed
              ? "w-14 sm:w-20"
              : small
                ? "w-6"
                : compact
                  ? "w-9"
                  : headerPortrait
                    ? "w-[3.75rem]"
                    : "w-14 sm:w-16",
      )}
    >
      {favoriteControl ? (
        <span className="relative block w-full">
          {interactiveFrame}
          {favoriteControl}
        </span>
      ) : (
        interactiveFrame
      )}
      {!linkTo ? caption : null}
    </div>
  );
});
