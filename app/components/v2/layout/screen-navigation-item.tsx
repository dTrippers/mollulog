import type { ElementType } from "react";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { withObjectParticle } from "~/lib/korean";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { HintChip } from "../primitives/HintChip";
import { getV2LinkTransitionProps, runV2StateTransition } from "./screen-transition";
import { v2FocusRing } from "./styles";

const messages = defineMessages({
  ko: { unavailable: (title: string) => `${withObjectParticle(title)} 쓸 수 없어요` },
  en: { unavailable: (title: string) => `${title} is unavailable` },
});

export type ScreenTabItem = {
  key: string;
  text: string;
  label?: string;
  Icon: ElementType;
  active?: boolean;
  disabled?: boolean;
  disabledReason?: string;
  // Link mode navigates with aria-current. Onclick mode is state only, with aria-pressed.
  link?: string;
  linkState?: unknown;
  onClick?: () => void;
  hiddenStacked?: boolean;
  // Shown only on the stacked layout, such as a link that the side-by-side layout offers in the Aside instead.
  stackedOnly?: boolean;
  // Colors the icon with the accent, for a link tab to another screen beside the tabs of this screen's views.
  accentIcon?: boolean;
};

type ScreenNavigationItemRendererProps = {
  item: ScreenTabItem;
  orientation: "horizontal" | "vertical";
  responsiveNavigation?: boolean;
  // Horizontal only: drops the icon and tightens the side padding, for a screen whose tabs must all fit a phone width.
  compact?: boolean;
};

export function ScreenNavigationItemRenderer({
  item,
  orientation,
  responsiveNavigation = false,
  compact = false,
}: ScreenNavigationItemRendererProps) {
  const t = messages[useSiteLanguage()];
  const { Icon } = item;
  const className =
    orientation === "horizontal"
      ? cn(
          "relative flex min-h-v2-row-min shrink-0 cursor-pointer items-center gap-1.5 rounded-md text-sm whitespace-nowrap hover:bg-v2-hover v2-interaction-transition",
          compact ? "px-2" : "px-3",
          item.active ? "v2-tab-active font-semibold text-v2-fg" : "font-medium text-v2-fg-secondary",
          item.hiddenStacked && "v2-hidden-stacked",
          item.stackedOnly && "v2-stacked-only",
          item.disabled && "cursor-not-allowed text-v2-fg-disabled hover:bg-transparent",
          v2FocusRing,
        )
      : cn(
          "relative flex min-h-v2-row-min items-center gap-v2-media-gap rounded-md px-v2-row-x py-v2-row-y text-left text-sm v2-interaction-transition",
          item.active ? "bg-v2-inset font-semibold text-v2-fg" : "font-medium text-v2-fg-secondary",
          item.hiddenStacked && "v2-hidden-stacked",
          item.stackedOnly && "v2-stacked-only",
          item.disabled
            ? "cursor-not-allowed text-v2-fg-disabled"
            : item.active
              ? "cursor-pointer hover:bg-v2-inset hover:text-v2-fg"
              : "cursor-pointer hover:bg-v2-hover hover:text-v2-fg",
          v2FocusRing,
        );
  const content = (
    <>
      {compact && orientation === "horizontal" ? null : (
        <Icon
          className={cn(
            "size-4 shrink-0",
            item.accentIcon ? "text-v2-accent" : item.active ? "text-v2-fg" : "text-v2-fg-tertiary",
          )}
          aria-hidden="true"
        />
      )}
      <span className={orientation === "vertical" ? "line-clamp-2 min-w-0 flex-1" : undefined}>{item.text}</span>
      {item.label ? <span className="text-xs tabular-nums text-v2-fg-tertiary">{item.label}</span> : null}
    </>
  );

  // A disabled tab with a reason keeps the tab dimmed and puts the reason behind an ⓘ button, so the row stays short.
  if (item.disabled && item.disabledReason) {
    return (
      <span
        aria-disabled="true"
        className={cn(className, "cursor-default")}
        data-v2-screen-navigation-item={responsiveNavigation ? item.key : undefined}
      >
        {content}
        <HintChip variant="info" label={t.unavailable(item.text)} description={item.disabledReason} />
      </span>
    );
  }

  if (item.disabled) {
    return (
      <button
        type="button"
        disabled
        title={item.disabledReason}
        className={className}
        data-v2-screen-navigation-item={responsiveNavigation ? item.key : undefined}
      >
        {content}
      </button>
    );
  }

  if (item.link) {
    return (
      <Link
        to={item.link}
        state={item.linkState}
        aria-current={item.active ? "page" : undefined}
        data-active={item.active ? "true" : undefined}
        className={className}
        data-v2-screen-navigation-item={responsiveNavigation ? item.key : undefined}
        {...getV2LinkTransitionProps("crossfade")}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={item.active ?? false}
      data-active={item.active ? "true" : undefined}
      disabled={!item.onClick}
      onClick={() => {
        if (item.onClick) {
          runV2StateTransition("crossfade", item.onClick);
        }
      }}
      className={className}
      data-v2-screen-navigation-item={responsiveNavigation ? item.key : undefined}
    >
      {content}
    </button>
  );
}
