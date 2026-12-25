import { ArrowTopRightOnSquareIcon } from "@heroicons/react/16/solid";
import type { ElementType, ReactNode } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { isExternalHref, LinkTarget } from "./LinkTarget";
import type { V2TransitionKind } from "./screen-transition";
import { v2FocusRing } from "./styles";
import { useV2Page } from "./V2Page";

export type MobileActionLink = {
  key: string;
  title: string;
  shortTitle?: string;
  Icon: ElementType;
  to?: string;
  onClick?: () => void;
  preventScrollReset?: boolean;
  transition?: V2TransitionKind;
};

// A panel entry opens the PanelSheet with the same panelId. That PanelSheet must render in this page's PageAside.
export type MobileActionPanel = {
  panelId: string;
  title: string;
  shortTitle?: string;
  Icon: ElementType;
  disabled?: boolean;
};

export type MobileActionBarProps = {
  links?: MobileActionLink[];
  panels?: MobileActionPanel[];
  leading?: ReactNode;
};

const messages = defineMessages({
  ko: { newWindow: " (새 창)" },
  en: { newWindow: " (opens in a new window)" },
});

const itemClassName = cn(
  "flex min-h-12 min-w-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md px-3 py-1.5 text-xs font-medium text-v2-fg-secondary hover:bg-v2-hover active:bg-v2-filled-hover disabled:cursor-not-allowed disabled:text-v2-fg-disabled disabled:hover:bg-transparent v2-interaction-transition",
  v2FocusRing,
);

// Fixed bottom action bar for stacked layouts. Hidden on side-by-side by the container query in tailwind.css.
export function MobileActionBar({ links = [], panels = [], leading }: MobileActionBarProps) {
  const t = messages[useSiteLanguage()];
  const { sheetPanelId, openSheet } = useV2Page();
  if (links.length === 0 && panels.length === 0 && !leading) {
    return null;
  }

  const actionItems = (
    <>
      {links.map((link) => {
        const { Icon } = link;
        const external = link.to !== undefined && isExternalHref(link.to);
        return (
          <LinkTarget
            key={link.key}
            to={link.to}
            onClick={link.onClick}
            preventScrollReset={link.preventScrollReset}
            transition={link.transition}
            className={itemClassName}
          >
            <Icon className="size-5 shrink-0" aria-hidden="true" />
            <span className="inline-flex items-center gap-0.5">
              <span>{link.shortTitle ?? link.title}</span>
              {external ? <span className="sr-only">{t.newWindow}</span> : null}
              {external ? <ArrowTopRightOnSquareIcon className="size-3 shrink-0" aria-hidden="true" /> : null}
            </span>
          </LinkTarget>
        );
      })}
      {panels.map((panel) => {
        const { Icon } = panel;
        return (
          <button
            key={panel.panelId}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={!panel.disabled && sheetPanelId === panel.panelId}
            disabled={panel.disabled}
            onClick={() => openSheet(panel.panelId)}
            className={itemClassName}
          >
            <Icon className="size-5 shrink-0" aria-hidden="true" />
            <span>{panel.shortTitle ?? panel.title}</span>
          </button>
        );
      })}
    </>
  );

  if (leading) {
    return (
      <div
        data-page-bottom-bar=""
        className="v2-action-bar fixed right-4 bottom-[var(--mobile-bottom-offset)] left-4 z-30 flex items-stretch gap-2"
      >
        <div className="min-w-0 flex-1">{leading}</div>
        {links.length > 0 || panels.length > 0 ? (
          <div className="flex shrink-0 rounded-lg bg-v2-popover-surface p-1 shadow-lg backdrop-blur-md">{actionItems}</div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="v2-action-bar fixed right-4 bottom-[var(--mobile-bottom-offset)] z-30 flex rounded-lg bg-v2-popover-surface p-1 shadow-lg backdrop-blur-md">
      {actionItems}
    </div>
  );
}
