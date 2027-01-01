import type { ReactNode } from "react";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";

export function parseScoreParam(value: string | null): number | undefined {
  if (value === null || value === "") return undefined;
  const score = Number(value);
  return Number.isFinite(score) && score >= 0 ? score : undefined;
}

// Cards one a row, and two a row once the list is 60rem wide, so every card stays wide enough (460px) to keep its
// numbers in the panel on the right of the parties.
export function RaidPartyCardGrid({ children }: { children: ReactNode }) {
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-v2-block-gap @min-[60rem]:grid-cols-2">{children}</div>
    </div>
  );
}

// A score with its clear time under it; a score the clear time cannot be told for shows alone.
export function ScoreWithTime({ score, time }: { score: number; time?: string }) {
  const locale = useSiteLanguage() === "en" ? "en-US" : undefined;
  return (
    <span className="flex flex-col">
      <span>{score.toLocaleString(locale)}</span>
      {time === undefined ? null : <span className="text-xs font-normal text-v2-fg-secondary">{time}</span>}
    </span>
  );
}

export function RaidPartyListSkeleton() {
  return (
    <div className="flex flex-col gap-v2-block-gap" aria-busy="true">
      <Skeleton className="h-36 w-full rounded-lg" />
      <Skeleton className="h-36 w-full rounded-lg" />
      <Skeleton className="h-36 w-full rounded-lg" />
    </div>
  );
}
