import { HeartIcon } from "@heroicons/react/16/solid";
import { HeartIcon as HeartOutlineIcon } from "@heroicons/react/24/outline";
import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { LikeChangedActionResult } from "~/domain/like";
import { cn } from "~/lib/utils";
import { messages as feedMessages } from "~/messages/feed/feed";
import type { CommunityEngagementFailedActionResult } from "~/models/community-engagement";
import { v2FocusRing } from "../../layout/styles";
import type { FeedPostVariant } from "./FeedAttachments";

// The like toggle of a feed post. It counts at once and the server answer corrects it. When the server could not save
// the like, the count goes back to what it was and `onFailedChange(true)` lets the post say so. The button stays
// enabled while it saves (a press during that time is ignored), so keyboard focus is never lost.
export function FeedLikeButton({
  targetUid,
  action,
  liked: initialLiked,
  likeCount: initialLikeCount,
  signedIn,
  variant = "profile",
  onFailedChange,
}: {
  targetUid: string;
  action: string;
  liked: boolean;
  likeCount: number;
  signedIn: boolean;
  variant?: FeedPostVariant;
  onFailedChange?: (failed: boolean) => void;
}) {
  const { showSignIn } = useSignIn();
  const t = feedMessages[useSiteLanguage()];
  const fetcher = useFetcher<LikeChangedActionResult | CommunityEngagementFailedActionResult>();
  const [liked, setLiked] = useState(initialLiked);
  const [likeCount, setLikeCount] = useState(initialLikeCount);
  // What the server last confirmed: a failed save goes back to it.
  const confirmedRef = useRef({ liked: initialLiked, likeCount: initialLikeCount });
  const saving = fetcher.state !== "idle";
  // The caller's callback may change on every render. The answer below must apply once, not again for each render.
  const onFailedChangeRef = useRef(onFailedChange);
  onFailedChangeRef.current = onFailedChange;

  useEffect(() => {
    confirmedRef.current = { liked: initialLiked, likeCount: initialLikeCount };
    setLiked(initialLiked);
    setLikeCount(initialLikeCount);
  }, [initialLiked, initialLikeCount]);

  useEffect(() => {
    const result = fetcher.data;
    if (!result || result.targetUid !== targetUid) {
      return;
    }
    if (result.kind === "likeChanged") {
      confirmedRef.current = { liked: result.liked, likeCount: result.likeCount };
      setLiked(result.liked);
      setLikeCount(result.likeCount);
      onFailedChangeRef.current?.(false);
    } else if (result.kind === "communityEngagementFailed") {
      setLiked(confirmedRef.current.liked);
      setLikeCount(confirmedRef.current.likeCount);
      onFailedChangeRef.current?.(true);
    }
  }, [fetcher.data, targetUid]);

  const toggle = () => {
    if (!signedIn) {
      showSignIn();
      return;
    }
    if (saving) {
      return;
    }
    const next = !liked;
    onFailedChange?.(false);
    setLiked(next);
    setLikeCount((count) => Math.max(0, count + (next ? 1 : -1)));
    fetcher.submit({ liked: next }, { action, method: "post", encType: "application/json" });
  };

  const feed = variant === "feed";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-disabled={saving || undefined}
      aria-label={t.likeCount({ count: likeCount })}
      aria-pressed={liked}
      className={cn(
        "cursor-pointer tabular-nums v2-interaction-transition",
        feed
          ? "inline-flex h-8 min-w-14 items-center gap-1.5 rounded-full bg-v2-inset pr-3.5 pl-3 text-[0.8125rem] font-semibold text-v2-fg-secondary hover:bg-v2-filled-hover hover:text-v2-fg"
          : cn(
              "-ml-1.5 inline-flex min-h-7 items-center gap-1.5 rounded-md px-1.5 text-[0.8125rem] hover:bg-v2-hover",
              liked ? "text-v2-fg" : "text-v2-fg-tertiary hover:text-v2-fg",
            ),
        saving && "cursor-progress",
        v2FocusRing,
      )}
    >
      {liked ? (
        <HeartIcon className={cn(feed ? "size-[1.0625rem] text-v2-favorite" : "size-4")} aria-hidden="true" />
      ) : (
        <HeartOutlineIcon className={cn(feed ? "size-[1.0625rem]" : "size-4 opacity-60")} aria-hidden="true" />
      )}
      {likeCount}
    </button>
  );
}
