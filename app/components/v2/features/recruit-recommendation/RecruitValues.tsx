import { HeartIcon as OutlineHeartIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";
import { HeartIcon as SolidHeartIcon } from "@heroicons/react/24/solid";
import { formatFavoriteCount, formatThousands } from "~/domain/futures/futures-view-model";
import type { RecruitGoal } from "~/domain/recruit-recommendation";
import { communityLevelLabels, type RecruitVerdict, recruitVerdictLabel } from "~/domain/recruit-recommendation";
import { cn } from "~/lib/utils";
import { bossImageUrl } from "~/models/assets";
import type { RecruitGrowthTier } from "~/models/recruit-recommendation-contract";
import { v2FocusRing } from "../../layout/styles";
import { Skeleton } from "../../primitives/Skeleton";
import { useImageFailure } from "../../primitives/use-image-failure";
import type { RecruitPickupFavorite } from "./types";

/** The growth tier on the 1–9 scale of `TierFace`: stars up to 5, then the exclusive weapon levels. */
export function growthTierValue({ tier, weaponTier }: RecruitGrowthTier): number {
  return weaponTier === null ? tier : 5 + weaponTier;
}

export function formatShare(share: number): string {
  return `${Math.round(share * 100)}%`;
}

const bossIconSizeClassName = { sm: "size-5", md: "size-[1.375rem]", lg: "size-7" } as const;

// A boss's round image. A boss without an image, or one that fails to load, shows the raid icon instead.
export function BossIcon({ bossUid, bossName, size }: { bossUid: string; bossName: string; size: "sm" | "md" | "lg" }) {
  const image = useImageFailure(bossImageUrl(bossUid));
  const frameClassName = cn(
    "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-v2-inset text-v2-fg-tertiary",
    bossIconSizeClassName[size],
  );
  if (image.failed) {
    return (
      <span role="img" aria-label={bossName} title={bossName} className={frameClassName}>
        <ShieldCheckIcon className="size-[62%]" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className={frameClassName} title={bossName}>
      <img
        ref={image.ref}
        src={bossImageUrl(bossUid)}
        alt={bossName}
        loading="lazy"
        decoding="async"
        onError={image.onError}
        onLoad={image.onLoad}
        className={cn("size-full object-cover object-[50%_30%]", !image.loaded && "opacity-0")}
      />
    </span>
  );
}

const verdictToneClassName: Record<"top" | "special" | "optional" | "niche", string> = {
  top: "bg-v2-accent-solid font-semibold text-v2-on-accent-solid",
  special: "bg-v2-accent-subtle font-semibold text-v2-accent",
  optional: "bg-v2-inset font-medium text-v2-fg-secondary",
  niche: "bg-v2-inset font-medium text-v2-fg-tertiary",
};

function verdictTone(verdict: RecruitVerdict): keyof typeof verdictToneClassName {
  if (verdict.kind === "general") return verdict.level === 2 ? "top" : "optional";
  return verdict.level === 2 ? "special" : "niche";
}

const chipClassName =
  "inline-flex h-[1.375rem] shrink-0 items-center rounded px-[0.4375rem] text-xs leading-none whitespace-nowrap";

// The verdict's name in a chip: 최우선 and 우선 stand out, 특정 보스 특화 a step below, 여유 시 and 특정 보스 기용 stay
// neutral.
export function VerdictPill({ goal, verdict }: { goal: RecruitGoal; verdict: RecruitVerdict }) {
  const label = recruitVerdictLabel(goal, verdict);
  if (label === null) return null;
  return <span className={cn(chipClassName, verdictToneClassName[verdictTone(verdict)])}>{label}</span>;
}

// The newbie goal's rank before the name: the first three stand out, the rest a step below.
export function NewbieRankPill({ rank }: { rank: number }) {
  return (
    <span
      className={cn(
        chipClassName,
        "justify-center tabular-nums",
        rank <= 3
          ? "bg-v2-accent-solid font-bold text-v2-on-accent-solid"
          : "bg-v2-accent-subtle font-semibold text-v2-accent",
      )}
    >
      {rank}위
    </span>
  );
}

// The community rating as three neutral dots and its name. Null is a student fewer than two community sources rate.
export function CommunityLevel({ level, dotClassName = "w-4" }: { level: 0 | 1 | 2 | null; dotClassName?: string }) {
  if (level === null) {
    return <span className="text-xs text-v2-fg-tertiary">평가 부족</span>;
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className="flex gap-0.5">
        {[0, 1, 2].map((step) => (
          <i
            key={step}
            className={cn("h-1.5 rounded-full", dotClassName, step <= level ? "bg-v2-fg-secondary" : "bg-v2-inset")}
          />
        ))}
      </span>
      <span className="text-[0.8125rem] font-semibold whitespace-nowrap text-v2-fg">{communityLevelLabels[level]}</span>
    </span>
  );
}

// The favorite toggle of a row: a heart with the public count. The own state is unknown while it loads or
// after it failed, so the heart stays empty and the button is off. A guest's press opens the sign-in prompt.
export function FavoriteToggle({
  favorite,
  studentLabel,
  size = "md",
  className,
}: {
  favorite: RecruitPickupFavorite;
  studentLabel: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const known = favorite.ownState === "ready";
  const favorited = known && favorite.favorited;
  const disabled = favorite.ownState === "pending" || favorite.ownState === "unavailable";
  const countText = favorite.count !== null && favorite.count > 0 ? formatFavoriteCount(favorite.count) : null;
  const countName = favorite.count === null ? "" : `, ${formatThousands(favorite.count)}명 등록`;
  const Heart = favorited ? SolidHeartIcon : OutlineHeartIcon;
  return (
    <button
      type="button"
      aria-pressed={known ? favorited : undefined}
      aria-label={`${studentLabel} ${favorited ? "관심 학생에서 해제" : "관심 학생에 등록"}${countName}`}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        favorite.onToggle(!favorited);
      }}
      className={cn(
        "relative z-10 inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md font-semibold whitespace-nowrap tabular-nums disabled:cursor-not-allowed disabled:opacity-50 v2-interaction-transition",
        size === "md" ? "h-7 px-2 text-xs" : "h-6 px-1.5 text-[0.6875rem]",
        favorited ? "bg-v2-danger-subtle text-v2-fg" : "bg-v2-inset text-v2-fg-secondary hover:bg-v2-filled-hover",
        v2FocusRing,
        className,
      )}
    >
      {favorite.ownState === "pending" ? (
        <Skeleton className={cn("rounded-full bg-v2-divider", size === "md" ? "size-3" : "size-2.5")} />
      ) : (
        <Heart
          className={cn(size === "md" ? "size-4" : "size-3.5", "shrink-0", favorited && "text-v2-favorite")}
          strokeWidth={favorited ? undefined : 2}
          aria-hidden="true"
        />
      )}
      {countText ? <span aria-hidden="true">{countText}</span> : null}
    </button>
  );
}

// The favorite toggle on a thumbnail's top-right edge, in the shape of the thumbnail's favorite label: a heart with the
// public count on a dark badge, red once it is the viewer's favorite. It works as the row's toggle does.
export function ThumbFavoriteToggle({
  favorite,
  studentLabel,
}: {
  favorite: RecruitPickupFavorite;
  studentLabel: string;
}) {
  const known = favorite.ownState === "ready";
  const favorited = known && favorite.favorited;
  const disabled = favorite.ownState === "pending" || favorite.ownState === "unavailable";
  const countText = favorite.count !== null && favorite.count > 0 ? formatFavoriteCount(favorite.count) : null;
  const countName = favorite.count === null ? "" : `, ${formatThousands(favorite.count)}명 등록`;
  const Heart = favorited ? SolidHeartIcon : OutlineHeartIcon;
  return (
    <button
      type="button"
      aria-pressed={known ? favorited : undefined}
      aria-label={`${studentLabel} ${favorited ? "관심 학생에서 해제" : "관심 학생에 등록"}${countName}`}
      disabled={disabled}
      onClick={() => favorite.onToggle(!favorited)}
      className={cn(
        // The badge is small, so an invisible margin around it widens the area a press reaches.
        "absolute top-0.5 right-0.5 z-10 flex max-w-[calc(100%-0.25rem)] cursor-pointer items-center gap-px rounded-full px-[3px] text-[0.6875rem] leading-4 font-bold text-v2-on-media tabular-nums before:absolute before:-inset-1 before:content-[''] [@media(hover:hover)_and_(pointer:fine)]:hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60 v2-interaction-transition",
        favorited ? "bg-v2-favorite-badge" : "bg-v2-favorite-neutral-badge",
        v2FocusRing,
      )}
    >
      {favorite.ownState === "pending" ? (
        <Skeleton className="size-2.5 rounded-full bg-v2-hover" />
      ) : (
        <Heart className="size-3 shrink-0" strokeWidth={favorited ? undefined : 2} aria-hidden="true" />
      )}
      {countText ? <span aria-hidden="true">{countText}</span> : null}
    </button>
  );
}
