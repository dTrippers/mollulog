import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { formatShare, TIER_BUCKETS, type TierBucketKey, type TierBucketShare } from "~/domain/raid-season-detail";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";

const messages = defineMessages({
  ko: { weapon: "고유무기", myGrowth: "내 학생 성장도", myGrowthMark: "내 학생 성장도" },
  en: { weapon: "Exclusive Weapon", myGrowth: "My Growth", myGrowthMark: "My growth" },
});

// A growth bucket's name: the exclusive weapon icon and its level, or the star tier.
export function TierBucketLabel({ bucket }: { bucket: (typeof TIER_BUCKETS)[number] }) {
  const text = messages[useSiteLanguage()];
  return bucket.weapon !== null ? (
    <span className="inline-flex items-center gap-0.5">
      <img src="/icons/exclusive_weapon.png" alt="" className="size-3 shrink-0" />
      <span className="sr-only">{`${text.weapon} `}</span>
      {bucket.label}
    </span>
  ) : (
    <span>{bucket.label}</span>
  );
}

// The growth buckets as one stacked bar, the Sensei's own bucket outlined, and the three largest buckets named. The
// third name shows only where `thirdNameClassName` lets it; by default from a 60rem container.
export function TierStack({
  shares,
  myBucket = null,
  thirdNameClassName = "hidden @min-[60rem]:inline-flex",
}: {
  shares: TierBucketShare[];
  myBucket?: TierBucketKey | null;
  thirdNameClassName?: string;
}) {
  const text = messages[useSiteLanguage()];
  // Name the buckets with at least 10% of the appearances, up to three; a spread-out student keeps its largest one.
  const ranked = [...shares].filter((item) => item.share > 0).sort((left, right) => right.share - left.share);
  const major = ranked.filter((item) => item.share >= 0.1).slice(0, 3);
  const top = major.length > 0 ? major : ranked.slice(0, 1);
  return (
    <span className="flex min-w-0 flex-col gap-1.5">
      <span className="flex h-2.5 w-full rounded-sm bg-v2-divider" aria-hidden="true">
        {shares
          .filter((item) => item.share > 0)
          .map((item) => (
            <span
              key={item.bucket.key}
              className={cn(
                "h-full first:rounded-l-sm last:rounded-r-sm",
                item.bucket.colorClassName,
                item.bucket.key === myBucket &&
                  "relative z-10 outline-[1.5px] outline-offset-1 outline-v2-fg outline-solid",
              )}
              style={{ width: `${item.share * 100}%` }}
            />
          ))}
      </span>
      {/* One line: a name that does not fit wraps onto the hidden second line, so no name is cut in half. */}
      <span className="flex h-5 flex-wrap items-center gap-x-1.5 overflow-hidden text-[0.6875rem] leading-4 whitespace-nowrap text-v2-fg-tertiary tabular-nums">
        {top.map((item, index) => (
          <span
            key={item.bucket.key}
            className={cn(
              "inline-flex shrink-0 items-center gap-0.5 rounded-sm px-1 py-px",
              index === 2 && thirdNameClassName,
              item.bucket.key === myBucket && "text-v2-fg ring-1 ring-v2-fg ring-inset",
            )}
          >
            <span className={cn("size-1.5 rounded-sm", item.bucket.colorClassName)} aria-hidden="true" />
            <TierBucketLabel bucket={item.bucket} />
            <span className="ml-0.5 text-v2-fg-secondary">{formatShare(item.share)}</span>
            {item.bucket.key === myBucket ? <span className="sr-only">{text.myGrowthMark}</span> : null}
          </span>
        ))}
      </span>
    </span>
  );
}

// The colors of the growth buckets, shown once above the bars that use them. `showOwn` adds the outline that marks the
// Sensei's own bucket.
export function TierLegend({ showOwn = true, className }: { showOwn?: boolean; className?: string }) {
  const text = messages[useSiteLanguage()];
  return (
    <p className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-v2-fg-tertiary", className)}>
      {TIER_BUCKETS.map((bucket) => (
        <span key={bucket.key} className="inline-flex items-center gap-1">
          <span className={cn("size-2 rounded-sm", bucket.colorClassName)} aria-hidden="true" />
          <TierBucketLabel bucket={bucket} />
        </span>
      ))}
      {showOwn ? (
        <span className="inline-flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-sm ring-[1.5px] ring-v2-fg ring-inset" aria-hidden="true" />
          {text.myGrowth}
        </span>
      ) : null}
    </p>
  );
}
