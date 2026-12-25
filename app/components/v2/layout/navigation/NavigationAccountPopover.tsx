import { ChevronUpDownIcon, UserCircleIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router";
import { SenseiAvatar } from "~/components/v2/features/comments/SenseiAvatar";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../styles";
import { NavigationPopoverSurface } from "./NavigationPopoverSurface";
import type { NavigationItem } from "./navigation-menu";
import { useNavigationPopover } from "./use-navigation-popover";

const messages = defineMessages({
  ko: {
    signIn: "로그인",
    account: "계정",
    accountOf: (username: string) => `계정 ${username}`,
    accountMenu: "계정 메뉴",
  },
  en: {
    signIn: "Sign in",
    account: "Account",
    accountOf: (username: string) => `Account: ${username}`,
    accountMenu: "Account menu",
  },
});

type NavigationAccountPopoverProps = {
  variant: "expanded" | "rail";
  username: string | null;
  profileStudentId: string | null;
  isActive: boolean;
  actions: NavigationItem[];
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onShowSignIn: () => void;
};

// The account button of the expanded sidebar has a surface at rest, like the search box, so it reads as a button.
const EXPANDED_ACCOUNT_BUTTON_CLASS =
  "flex h-9 min-w-0 items-center gap-2 rounded-lg bg-v2-surface pr-2 pl-1.5 text-left text-[13px] font-semibold text-v2-fg hover:bg-v2-nav-active v2-interaction-transition";

export function NavigationAccountPopover({
  variant,
  username,
  profileStudentId,
  isActive,
  isOpen,
  onOpenChange,
  actions,
  onShowSignIn,
}: NavigationAccountPopoverProps) {
  const t = messages[useSiteLanguage()];
  const { rootRef, triggerRef, popoverRef, position, idPrefix } = useNavigationPopover({
    placement: variant,
    isOpen,
    onOpenChange,
  });
  const popoverId = `navigation-account-${idPrefix}`;
  const profileAction = actions.find((action) => action.group === "account" && action.to.startsWith("/@"));
  const settingsActions = actions.filter((action) => action.group === "settings");
  const signOutAction = actions.find((action) => action.group === "account" && action.to === "/signout");

  if (!username) {
    return variant === "rail" ? (
      <button
        type="button"
        className={cn(
          "flex min-h-11 w-[60px] flex-col items-center justify-center gap-0.5 rounded-md text-v2-fg-secondary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
          v2FocusRing,
        )}
        onClick={onShowSignIn}
        aria-label={t.signIn}
      >
        <UserCircleIcon className="size-5" aria-hidden="true" />
        <span className="text-[11px] leading-4">{t.signIn}</span>
      </button>
    ) : (
      <button
        type="button"
        className={cn(EXPANDED_ACCOUNT_BUTTON_CLASS, "w-full", v2FocusRing)}
        onClick={onShowSignIn}
      >
        <span className="flex size-6 shrink-0 items-center justify-center">
          <UserCircleIcon className="size-5" aria-hidden="true" />
        </span>
        <span className="truncate">{t.signIn}</span>
      </button>
    );
  }

  return (
    <div ref={rootRef} data-account-variant={variant} className="relative w-full">
      <button
        ref={triggerRef}
        type="button"
        className={cn(
          "relative w-full",
          variant === "expanded"
            ? EXPANDED_ACCOUNT_BUTTON_CLASS
            : "flex min-h-10 flex-col items-center justify-center gap-0.5 rounded-md px-1 text-v2-fg-secondary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
          (isActive || isOpen) && "bg-v2-nav-active text-v2-fg",
          v2FocusRing,
        )}
        aria-label={t.accountOf(username)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-controls={isOpen ? popoverId : undefined}
        onClick={() => onOpenChange(!isOpen)}
      >
        {profileStudentId ? (
          <SenseiAvatar profileStudentId={profileStudentId} size={variant === "expanded" ? "compact" : "default"} />
        ) : variant === "expanded" ? (
          <span className="flex size-6 shrink-0 items-center justify-center">
            <UserCircleIcon className="size-5" aria-hidden="true" />
          </span>
        ) : (
          <UserCircleIcon className="size-6" aria-hidden="true" />
        )}
        {variant === "expanded" ? (
          <>
            <span className="min-w-0 flex-1 truncate">{username}</span>
            <ChevronUpDownIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
          </>
        ) : (
          <span className="max-w-full truncate text-[11px] leading-4">{t.account}</span>
        )}
      </button>

      {isOpen ? (
        <NavigationPopoverSurface ref={popoverRef} id={popoverId} label={t.accountMenu} position={position}>
          {profileAction ? (
            <Link
              to={profileAction.to}
              aria-current={profileAction.isActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-md px-2 py-2 text-v2-fg hover:bg-v2-hover v2-interaction-transition",
                v2FocusRing,
              )}
            >
              <SenseiAvatar profileStudentId={profileStudentId} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-semibold">@{username}</span>
                <span className="text-xs text-v2-fg-tertiary">{profileAction.name}</span>
              </span>
            </Link>
          ) : null}
          {settingsActions.map((action) => {
            const Icon = action.OutlineIcon;
            return (
              <Link
                key={action.to}
                to={action.to}
                aria-current={action.isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-10 items-center gap-3 rounded-md px-2 py-2 text-sm font-normal text-v2-fg hover:bg-v2-hover v2-interaction-transition",
                  v2FocusRing,
                )}
              >
                <Icon className="size-4 text-v2-fg-tertiary" aria-hidden="true" />
                {action.name}
              </Link>
            );
          })}
          {signOutAction ? (
            <Link
              to={signOutAction.to}
              className={cn(
                "flex min-h-10 items-center rounded-md px-2 py-2 text-sm font-normal text-v2-danger hover:bg-v2-hover v2-interaction-transition",
                v2FocusRing,
              )}
            >
              {signOutAction.name}
            </Link>
          ) : null}
        </NavigationPopoverSurface>
      ) : null}
    </div>
  );
}
