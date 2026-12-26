import {
  ArrowPathIcon,
  CheckIcon,
  ExclamationCircleIcon,
  UserMinusIcon,
  UserPlusIcon,
} from "@heroicons/react/16/solid";
import { useRef, useState } from "react";
import { useFetcher } from "react-router";
import { Button } from "~/components/v2/primitives/Button";
import { Popover } from "~/components/v2/primitives/Popover";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { cn } from "~/lib/utils";
import { messages as userLayoutMessages } from "~/messages/profile/user-layout";
import type { ActionData } from "../api.followerships";

// The visitor's primary header action. The action contract is `/api/followerships`: POST follows, DELETE unfollows,
// and the layout loader revalidates afterwards, so `following` always comes from the server.
export function UserFollowButton({
  username,
  following,
  signedIn,
}: {
  username: string;
  following: boolean;
  signedIn: boolean;
}) {
  const fetcher = useFetcher<ActionData>();
  const { showSignIn } = useSignIn();
  const language = useSiteLanguage();
  const t = userLayoutMessages[language];
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [signInPromptOpen, setSignInPromptOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const pending = fetcher.state !== "idle";
  // The server answers a failure with an error body, whose text is not meant for people. The layout says what failed.
  const failed = !pending && Boolean(fetcher.data?.error);

  const submit = (method: "post" | "delete") => fetcher.submit({ username }, { method, action: "/api/followerships" });

  const onClick = () => {
    if (pending) return;
    if (!signedIn) {
      setSignInPromptOpen((open) => !open);
      return;
    }
    submit(following ? "delete" : "post");
  };

  let content = (
    <>
      <UserPlusIcon className="size-4" aria-hidden="true" />
      {t.follow}
    </>
  );
  if (pending) {
    content = (
      <>
        <ArrowPathIcon className="size-4 motion-safe:animate-spin" aria-hidden="true" />
        {following ? t.unfollow : t.follow}
      </>
    );
  } else if (following) {
    // Both labels share one grid cell, so the button keeps the wider label's width and hover never resizes it.
    content = (
      <span className="grid">
        <span className={cn("col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5", hovered && "invisible")}>
          <CheckIcon className="size-4" aria-hidden="true" />
          {t.followingNow}
        </span>
        <span className={cn("col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5", !hovered && "invisible")}>
          <UserMinusIcon className="size-4" aria-hidden="true" />
          {t.unfollow}
        </span>
      </span>
    );
  }

  return (
    <div className="relative flex flex-col items-end">
      <Button
        ref={buttonRef}
        variant={pending ? "secondary" : following ? (hovered ? "danger-subtle" : "secondary") : "primary"}
        onClick={onClick}
        disabled={pending}
        // The visible "팔로우 중" says the state; the name also says that pressing it unfollows.
        aria-label={following && !pending ? t.followingButtonLabel : undefined}
        aria-haspopup={signedIn ? undefined : "dialog"}
        aria-expanded={signedIn ? undefined : signInPromptOpen}
        onPointerEnter={(event) => setHovered(event.pointerType === "mouse")}
        onPointerLeave={() => setHovered(false)}
        onFocus={() => setHovered(false)}
      >
        {content}
      </Button>
      {failed ? (
        <p
          role="alert"
          // Overlays the space below the header, so a failure never pushes the content down.
          className="absolute top-full right-0 z-20 mt-1 flex w-max max-w-56 items-start gap-1 rounded-md bg-v2-danger-subtle px-2 py-1 text-xs text-v2-danger"
        >
          <ExclamationCircleIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          {/* A failed request leaves `following` unchanged, so it still says which action failed. */}
          {following ? t.unfollowFailed : t.followFailed}
        </p>
      ) : null}
      <Popover
        open={!signedIn && signInPromptOpen}
        label={t.signInRequired}
        lang={language}
        onClose={() => setSignInPromptOpen(false)}
        returnFocusRef={buttonRef}
      >
        <p className="text-sm font-semibold text-v2-fg">{t.signInRequired}</p>
        <Button
          variant="primary"
          size="sm"
          className="mt-3"
          onClick={() => {
            setSignInPromptOpen(false);
            showSignIn();
          }}
        >
          {t.signIn}
        </Button>
      </Popover>
    </div>
  );
}
